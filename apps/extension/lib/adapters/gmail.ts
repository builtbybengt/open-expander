import type { InsertionPlan, Person } from "@workspace/core"

import { isVisible, setInputValue, typeInto, type EditableElement } from "../editable"
import {
  attachFiles,
  basePageContext,
  closestMatching,
  defaultInsertMode,
  personFromElement,
  sleep,
  uniquePeople,
  type SiteAdapter,
} from "./types"

/*
 * Gmail's DOM is obfuscated and changes over time. Every lookup below has a
 * semantic fallback (name/aria attributes) before any class name.
 */

type RecipientField = "to" | "cc" | "bcc"

const FIELD_LABELS: Record<RecipientField, RegExp> = {
  to: /^(to|an|à|para|a)\b/i,
  cc: /^cc\b/i,
  bcc: /^bcc\b/i,
}

/** The compose window (popup, inline reply or full screen) around `target`. */
export function gmailComposeRoot(target: Element | null): HTMLElement | null {
  return closestMatching(
    target,
    (element) => element.querySelector('input[name="subjectbox"]') !== null
  ) as HTMLElement | null
}

function recipientRow(root: HTMLElement, field: RecipientField): HTMLElement | null {
  const named = root.querySelector<HTMLElement>(`[name="${field}"]`)
  if (named) return (named.closest("tr, .aoD, [role='group']") as HTMLElement | null) ?? named.parentElement
  for (const candidate of root.querySelectorAll<HTMLElement>("[aria-label]")) {
    const label = candidate.getAttribute("aria-label") ?? ""
    if (FIELD_LABELS[field].test(label) && candidate.querySelector("input, textarea")) return candidate
  }
  return null
}

function recipientsIn(row: HTMLElement | null): Person[] {
  if (!row) return []
  return uniquePeople(
    [...row.querySelectorAll("[email], [data-hovercard-id*='@']")].map(personFromElement)
  )
}

function threadSubject(): string {
  return document.querySelector("h2.hP, h2[data-thread-perm-id]")?.textContent?.trim() ?? ""
}

function accountPerson(): Person {
  const match = document.title.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)
  const accountButton = document.querySelector("a[aria-label*='@'][role='button'], a[aria-label*='@']")
  const label = accountButton?.getAttribute("aria-label") ?? ""
  const nameMatch = label.match(/:\s*([^()]+?)\s*\(/)
  return { name: nameMatch?.[1]?.trim() ?? "", email: match?.[0] ?? "" }
}

function lastThreadSender(): Person | null {
  const senders = document.querySelectorAll("span.gD[email], h3 span[email]")
  const last = senders[senders.length - 1]
  return last ? personFromElement(last) : null
}

async function revealField(root: HTMLElement, field: "cc" | "bcc") {
  if (recipientRow(root, field) && isVisible(recipientRow(root, field)?.querySelector("input, textarea") ?? null)) return
  const toggle = [...root.querySelectorAll<HTMLElement>("span[role='link'], [role='button'], span.aB")].find(
    (element) => FIELD_LABELS[field].test((element.getAttribute("aria-label") ?? element.textContent ?? "").trim())
  )
  toggle?.click()
  await sleep(120)
}

async function addRecipients(root: HTMLElement, field: RecipientField, addresses: string[]): Promise<boolean> {
  if (!addresses.length) return true
  if (field !== "to") await revealField(root, field)
  const row = recipientRow(root, field)
  const input = row?.querySelector<HTMLElement>("input[role='combobox'], input[type='text'], textarea, input:not([type])")
  if (!input) return false
  const existing = new Set(recipientsIn(row).map((person) => person.email?.toLowerCase()))
  for (const address of addresses) {
    if (existing.has(address.toLowerCase())) continue
    // Typing a comma turns the address into a recipient chip.
    typeInto(input, `${address},`)
    await sleep(60)
  }
  input.blur()
  return true
}

async function switchAlias(root: HTMLElement, alias: string): Promise<boolean> {
  const fromInput = root.querySelector<HTMLInputElement>("input[name='from']")
  if (fromInput?.value.toLowerCase().includes(alias.toLowerCase())) return true
  const trigger = [...root.querySelectorAll<HTMLElement>("[aria-haspopup='listbox'], [role='listbox'], [role='button']")].find(
    (element) => /@/.test(element.textContent ?? "") && element.closest("table, .aoD") !== null
  )
  if (!trigger) return false
  trigger.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
  trigger.click()
  await sleep(150)
  const option = [...document.querySelectorAll<HTMLElement>("[role='option'], [role='menuitem']")].find((element) =>
    (element.textContent ?? "").toLowerCase().includes(alias.toLowerCase())
  )
  if (!option) {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    return false
  }
  option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
  option.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }))
  option.click()
  return true
}

export const gmailAdapter: SiteAdapter = {
  id: "gmail",
  label: "Gmail",
  matches: (url) => url.hostname === "mail.google.com",
  insertMode: defaultInsertMode,

  getContext(target) {
    const root = gmailComposeRoot(target)
    const context = basePageContext()
    const account = accountPerson()
    if (!root) {
      return { ...context, subject: threadSubject(), from: account }
    }
    const subjectBox = root.querySelector<HTMLInputElement>("input[name='subjectbox']")
    const fromValue = root.querySelector<HTMLInputElement>("input[name='from']")?.value
    let to = recipientsIn(recipientRow(root, "to"))
    if (!to.length) {
      // Inline reply with collapsed recipients: fall back to the thread's sender.
      const sender = lastThreadSender()
      if (sender && sender.email !== account.email) to = [sender]
    }
    return {
      ...context,
      to,
      cc: recipientsIn(recipientRow(root, "cc")),
      bcc: recipientsIn(recipientRow(root, "bcc")),
      from: fromValue ? { name: account.name, email: fromValue } : account,
      subject: subjectBox?.value || threadSubject(),
    }
  },

  async applyActions(target: EditableElement, plan: InsertionPlan, loadFiles) {
    const warnings: string[] = []
    const root = gmailComposeRoot(target)
    if (!root) {
      if (plan.subject || plan.to.length || plan.cc.length || plan.bcc.length || plan.attachments.length) {
        warnings.push("Kein Gmail-Entwurf gefunden – Aktionen übersprungen.")
      }
      return { warnings }
    }

    if (plan.subject) {
      const subjectBox = root.querySelector<HTMLInputElement>("input[name='subjectbox']")
      // In replies Gmail hides the subject field; only set it when visible.
      if (isVisible(subjectBox)) setInputValue(subjectBox as HTMLInputElement, plan.subject)
    }
    for (const field of ["to", "cc", "bcc"] as const) {
      if (!(await addRecipients(root, field, plan[field]))) {
        warnings.push(`${field.toUpperCase()}-Feld nicht gefunden.`)
      }
    }
    if (plan.fromAlias && !(await switchAlias(root, plan.fromAlias))) {
      warnings.push(`Absender „${plan.fromAlias}“ nicht gefunden.`)
    }
    if (plan.attachments.length) {
      const files = await loadFiles()
      const fileInput =
        root.querySelector<HTMLInputElement>("input[type='file']") ??
        document.querySelector<HTMLInputElement>("input[type='file'][name='Filedata']")
      attachFiles(files, fileInput, target)
    }
    target.focus()
    return { warnings }
  },
}
