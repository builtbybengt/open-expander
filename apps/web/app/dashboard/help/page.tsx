import type { Metadata } from "next"

import { PageLayout } from "@/components/page-layout"
import { CATALOG, FILTERS } from "@workspace/core"
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Kbd } from "@workspace/ui/components/kbd"

export const metadata: Metadata = { title: "Template language" }

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs break-all">{children}</code>
}

const BASICS: { title: string; code: string; text: string }[] = [
  { title: "Placeholders", code: "{{to.firstName}}", text: "Replaced with the value when the template is inserted." },
  {
    title: "Fallback",
    code: '{{to.firstName or "there"}}',
    text: 'If the first value is empty, the second one is used. Equivalent: {{to.firstName | default "there"}}.',
  },
  { title: "Filters", code: "{{subject | upper}}", text: "Format a value. Filters can be chained." },
  {
    title: "Conditions",
    code: '{{#if form.type == "Quote" and to.email}}…{{else if form.urgent}}…{{else}}…{{/if}}',
    text: "With and, or, not, ==, !=, >, <, contains, startsWith, endsWith. Also {{#unless …}}.",
  },
  {
    title: "Form fields",
    code: '{{input name="customer" label="Customer" placeholder="Company" required}}',
    text: "A form with a live preview opens before inserting. Enter inserts, Esc cancels, Ctrl/Cmd + Enter in multi-line fields.",
  },
  {
    title: "Field IDs",
    code: "{{form.customer}} or {{customer}}",
    text: "A field with the same name is asked only once and can be reused anywhere, including the subject and To/CC/BCC.",
  },
  {
    title: "Hidden blocks",
    code: '{{#hidden}}{{input name="amount" type="number"}}{{/hidden}}{{form.amount | currency "USD"}}',
    text: "Ask for values without printing them in place, e.g. to output them formatted later.",
  },
  {
    title: "Escaping",
    code: "\\{{ becomes {{",
    text: "A backslash before curly braces prints them literally. Same for \\}}.",
  },
  { title: "Comments", code: "{{! just for me }}", text: "Not inserted." },
]

export default function HelpPage() {
  return (
    <PageLayout>
      <PageLayout.Header
        title="Template language"
        description="Everything between {{ and }} is evaluated when you insert a template."
      />
      <PageLayout.Content className="space-y-8">
        <section className="grid gap-3 md:grid-cols-2">
          {BASICS.map((item) => (
            <Card key={item.title} size="sm">
              <CardHeader>
                <CardTitle>{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <Code>{item.code}</Code>
                <p>{item.text}</p>
              </CardContent>
            </Card>
          ))}
        </section>

        {CATALOG.map((group) => (
          <section key={group.id} className="space-y-3">
            <h2 className="text-lg font-semibold">{group.label}</h2>
            <dl className="divide-y rounded-lg border">
              {group.items.map((item) => (
                <div key={item.snippet} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
                  <dt className="text-sm">{item.label}</dt>
                  <dd className="space-y-1">
                    <Code>{item.snippet}</Code>
                    {item.description ? <p className="text-xs text-muted-foreground">{item.description}</p> : null}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Filters</h2>
          <dl className="grid gap-x-6 gap-y-2 rounded-lg border p-4 sm:grid-cols-2">
            {FILTERS.map((filter) => (
              <div key={filter.label} className="flex items-baseline gap-2">
                <dt>
                  <Code>{filter.snippet}</Code>
                </dt>
                <dd className="text-sm text-muted-foreground">{filter.description}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Date formats</h2>
          <p className="text-sm text-muted-foreground">
            <Code>YYYY</Code> year · <Code>MM</Code>/<Code>M</Code> month · <Code>MMMM</Code> month name ·{" "}
            <Code>DD</Code>/<Code>D</Code> day · <Code>dddd</Code> weekday · <Code>HH:mm</Code> time ·{" "}
            <Code>W</Code> week number · <Code>[text]</Code> literal. Shift with <Code>add=&quot;+3d&quot;</Code>{" "}
            (units: y, M, w, d, bd = business days, h, m). Dates use US English by default.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Extension keyboard shortcuts</h2>
          <ul className="space-y-2 text-sm">
            <li>
              <Kbd className="font-mono">/shortcut</Kbd> + <Kbd>Tab</Kbd>: insert a template
            </li>
            <li>
              <Kbd>Ctrl</Kbd> + <Kbd>Space</Kbd>: open search
            </li>
            <li>
              <Kbd>Enter</Kbd> insert · <Kbd>Esc</Kbd> cancel · <Kbd>Ctrl/Cmd</Kbd> + <Kbd>Enter</Kbd> in multi-line
              fields
            </li>
          </ul>
        </section>
      </PageLayout.Content>
    </PageLayout>
  )
}
