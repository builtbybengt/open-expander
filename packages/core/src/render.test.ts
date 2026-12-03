import { describe, expect, it } from "vitest"

import { formatDate, shiftDate } from "./date"
import { htmlToText } from "./html"
import { analyzeTemplate, planInsertion } from "./model"
import { normalizePerson } from "./person"
import { renderTemplate } from "./render"
import { findShortcutMatch, searchTemplates } from "./shortcuts"
import { isHostBlocked, matchesUrlPattern } from "./urls"

const now = new Date(2026, 11, 3, 9, 5) // Thu 3 Dec 2026, 09:05

const page = {
  to: [{ name: "Anna Schmidt", email: "anna@firma.de" }, { email: "ben.meyer@firma.de" }],
  cc: [{ name: "Carla Weber <carla@firma.de>" }],
  from: { name: "Max Mustermann", email: "max@example.com" },
  subject: "Angebot Q1",
}

const text = (source: string, ctx = {}) =>
  renderTemplate(source, { now, page, locale: "de-DE", ...ctx }, { mode: "text" }).text

describe("variables", () => {
  it("renders recipient, sender, cc and subject", () => {
    expect(text("Hallo {{to.firstName}} {{to.lastName}}")).toBe("Hallo Anna Schmidt")
    expect(text("{{from.name}} <{{from.email}}>")).toBe("Max Mustermann <max@example.com>")
    expect(text("{{cc.firstName}} / {{cc.email}}")).toBe("Carla / carla@firma.de")
    expect(text("Re: {{subject}}")).toBe("Re: Angebot Q1")
    expect(text("{{to.firstNames}}")).toBe("Anna und Ben")
  })

  it("supports fallbacks", () => {
    expect(text('Hallo {{bcc.firstName or "zusammen"}}')).toBe("Hallo zusammen")
    expect(text('Hallo {{bcc.firstName | default "Team"}}')).toBe("Hallo Team")
    expect(text('Hallo {{to.firstName or "zusammen"}}')).toBe("Hallo Anna")
  })

  it("reads account data", () => {
    expect(text("{{account.firstName}}", { account: { name: "Eva Klein", email: "eva@x.de" } })).toBe("Eva")
  })

  it("escapes html in html mode", () => {
    const result = renderTemplate("<p>{{subject}}</p>", { page: { subject: "<b>x</b>" } })
    expect(result.html).toBe("<p>&lt;b&gt;x&lt;/b&gt;</p>")
  })

  it("keeps escaped braces literal", () => {
    expect(text("\\{{to.firstName\\}}")).toBe("{{to.firstName}}")
  })
})

describe("helpers", () => {
  it("formats dates", () => {
    expect(text('{{date "DD.MM.YYYY"}}')).toBe("03.12.2026")
    expect(text('{{time "HH:mm"}}')).toBe("09:05")
    expect(text('{{date "dddd, D. MMMM YYYY"}}')).toBe("Donnerstag, 3. Dezember 2026")
    expect(text('{{date "DD.MM." add="+1w"}}')).toBe("10.12.")
    expect(text('{{date "DD.MM." add="+2bd"}}')).toBe("07.12.")
    expect(text('{{date "[KW] W"}}')).toBe("KW 49")
  })

  it("evaluates if / else if / else with and/or", () => {
    const tpl = '{{#if form.x == "a"}}A{{else if form.x == "b" or form.y}}B{{else}}C{{/if}}'
    expect(text(tpl, { form: { x: "a" } })).toBe("A")
    expect(text(tpl, { form: { x: "b" } })).toBe("B")
    expect(text(tpl, { form: { x: "z", y: true } })).toBe("B")
    expect(text(tpl, { form: { x: "z" } })).toBe("C")
    expect(text('{{#if to.email contains "firma" and not cc.email}}x{{else}}y{{/if}}')).toBe("y")
    expect(text("{{#unless bcc.email}}keine BCC{{/unless}}")).toBe("keine BCC")
  })

  it("reads values from other tabs", () => {
    const tpl = '{{tab url="*crm*" selector=".name"}}'
    const first = renderTemplate(tpl, {}, { mode: "text" })
    expect(first.tabQueries).toEqual([{ url: "*crm*", selector: ".name", attr: undefined, match: undefined }])
    const key = JSON.stringify(["*crm*", ".name", "", ""])
    expect(renderTemplate(tpl, { tabs: { [key]: "ACME" } }, { mode: "text" }).text).toBe("ACME")
  })
})

describe("forms", () => {
  it("collects fields and renders values", () => {
    const tpl =
      '{{input name="kunde" label="Kunde" placeholder="Firma" required}} – {{input name="menge" type="number" min=1 max=10 step=1 value=2}} – {{form.kunde | upper}}'
    const result = renderTemplate(tpl, { form: { kunde: "Acme" } }, { mode: "text" })
    expect(result.text).toBe("Acme – 2 – ACME")
    expect(result.fields.map((f) => [f.name, f.type, f.required])).toEqual([
      ["kunde", "text", true],
      ["menge", "number", false],
    ])
    expect(result.fields[1]).toMatchObject({ min: 1, max: 10, step: 1, defaultValue: 2 })
  })

  it("reuses fields by id and via bare names", () => {
    const result = renderTemplate('{{input name="k"}} / {{k}} / {{input name="k"}}', { form: { k: "x" } }, { mode: "text" })
    expect(result.text).toBe("x / x / x")
    expect(result.fields).toHaveLength(1)
  })

  it("formats date inputs", () => {
    expect(text('{{input name="d" type="date" format="D. MMMM"}}', { form: { d: "2026-12-24" } })).toBe("24. Dezember")
  })

  it("supports select with options in both forms", () => {
    const inline = renderTemplate('{{select name="p" options="Basic, Pro=Pro-Paket"}}', {}, { mode: "text" })
    expect(inline.text).toBe("Basic")
    expect(inline.fields[0]!.options).toEqual([
      { value: "Basic", label: "Basic" },
      { value: "Pro", label: "Pro-Paket" },
    ])
    const block = renderTemplate(
      '{{#select name="a"}}{{option "Herr"}}{{option "Frau" selected}}{{/select}}',
      {},
      { mode: "text" }
    )
    expect(block.text).toBe("Frau")
  })

  it("inserts checkbox content only when checked", () => {
    const tpl = 'A{{#checkbox name="r" label="Rabatt"}} + Rabatt{{/checkbox}}'
    expect(text(tpl)).toBe("A")
    expect(text(tpl, { form: { r: true } })).toBe("A + Rabatt")
    expect(text('{{#checkbox name="r" checked}}x{{/checkbox}}')).toBe("x")
  })

  it("hides blocks but keeps their fields", () => {
    const result = renderTemplate(
      '{{#hidden}}{{input name="betrag" type="number"}}{{/hidden}}Summe: {{form.betrag | number 2}}',
      { form: { betrag: 1234.5 }, locale: "de-DE" },
      { mode: "text" }
    )
    expect(result.text).toBe("Summe: 1.234,50")
    expect(result.fields.map((f) => f.name)).toEqual(["betrag"])
  })

  it("renders textarea newlines as <br> in html", () => {
    const result = renderTemplate('<p>{{textarea name="n"}}</p>', { form: { n: "a\nb" } })
    expect(result.html).toBe("<p>a<br>b</p>")
  })
})

describe("rich text", () => {
  it("unwraps block tags on their own paragraph", () => {
    const html = "<p>{{#if form.x}}</p><p>Ja</p><p>{{else}}</p><p>Nein</p><p>{{/if}}</p>"
    expect(renderTemplate(html, { form: { x: true } }).html).toBe("<p>Ja</p>")
  })

  it("handles quotes and tags split by the editor", () => {
    const html = '<p>{{to.<strong>firstName</strong> or &quot;Team&quot;}}</p>'
    expect(renderTemplate(html, {}).html).toBe("<p>Team</p>")
  })

  it("converts html to text", () => {
    expect(htmlToText("<p>Hallo</p><p>Welt &amp; mehr<br>Zeile</p><ul><li>a</li><li>b</li></ul>")).toBe(
      "Hallo\nWelt & mehr\nZeile\n\n• a\n• b"
    )
  })

  it("reports syntax errors without crashing", () => {
    const result = renderTemplate("A {{#if}} B {{/each}}", {}, { mode: "text" })
    expect(result.errors.length).toBeGreaterThan(0)
  })
})

describe("insertion plan", () => {
  it("renders subject and recipients with form values", () => {
    const template = {
      body: '<p>Hallo {{input name="name"}}</p>',
      subject: "Angebot für {{form.name}}",
      to: "{{form.mail}}, chef@firma.de",
      cc: "",
      bcc: "archiv@firma.de",
      attachments: [],
    }
    expect(analyzeTemplate(template).fields.map((f) => f.name)).toEqual(["name"])
    const plan = planInsertion(template, { form: { name: "Acme", mail: "a@acme.de" } })
    expect(plan.subject).toBe("Angebot für Acme")
    expect(plan.to).toEqual(["a@acme.de", "chef@firma.de"])
    expect(plan.cc).toEqual([])
    expect(plan.bcc).toEqual(["archiv@firma.de"])
    expect(plan.text).toBe("Hallo Acme")
  })
})

describe("utilities", () => {
  it("normalizes people", () => {
    expect(normalizePerson({ email: "max.mustermann@x.de" })).toMatchObject({ firstName: "Max", lastName: "Mustermann" })
    expect(normalizePerson({ name: "Mustermann, Max" })).toMatchObject({ firstName: "Max", name: "Max Mustermann" })
  })

  it("matches shortcuts at word boundaries, longest first", () => {
    const items = [
      { id: "1", shortcut: "/sig" },
      { id: "2", shortcut: "/sig2" },
      { id: "3", shortcut: "mfg" },
    ]
    expect(findShortcutMatch("Danke /sig2", items)?.id).toBe("2")
    expect(findShortcutMatch("Danke/sig", items)?.id).toBe("1")
    expect(findShortcutMatch("xmfg", items)).toBeNull()
    expect(findShortcutMatch("mfg", items)?.id).toBe("3")
  })

  it("searches templates", () => {
    const items = [
      { title: "Angebotsanfrage", shortcut: "/ang" },
      { title: "Absage", shortcut: "/abs" },
    ]
    expect(searchTemplates(items, "abs")[0]!.title).toBe("Absage")
    expect(searchTemplates(items, "anfr")[0]!.title).toBe("Angebotsanfrage")
  })

  it("matches urls and blocklists", () => {
    expect(matchesUrlPattern("https://crm.example.com/c/1", "*crm.example.com*")).toBe(true)
    expect(isHostBlocked("mail.bank.de", ["bank.de"])).toBe(true)
    expect(isHostBlocked("notbank.de", ["bank.de"])).toBe(false)
    expect(isHostBlocked("app.foo.io", ["*.foo.io"])).toBe(true)
  })

  it("formats and shifts dates", () => {
    expect(formatDate(shiftDate(now, "-1M"), "YYYY-MM-DD")).toBe("2026-11-03")
  })
})

describe("locale", () => {
  it("defaults to English", () => {
    const result = renderTemplate(
      '{{to.firstNames}} · {{date "dddd, MMMM D"}} · {{form.amount | currency}}',
      { now, page, form: { amount: 12.5 } },
      { mode: "text" }
    )
    expect(result.text).toBe("Anna and Ben · Thursday, December 3 · $12.50")
  })
})
