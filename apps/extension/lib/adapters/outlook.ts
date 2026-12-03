import type { Person } from "@workspace/core"

import { isVisible, setInputValue, typeInto } from "../editable"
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

/* Outlook.com / Outlook on the web. Labels exist in English and German. */

type RecipientField = "to" | "cc" | "bcc"

const LABELS: Record<RecipientField, string[]> = {
  to: ["To", "An"],
  cc: ["Cc"],
  bcc: ["Bcc"],
}

const SUBJECT_SELECTOR = [
  "input[aria-label='Add a subject']",
  "input[aria-label='Betreff hinzufügen']",
  "input[placeholder*='subject' i]",
  "input[placeholder*='Betreff']",
].join(",")

function composeRoot(target: Element | null): HTMLElement {
  return (
    (closestMatching(target, (element) => element.querySelector(SUBJECT_SELECTOR) !== null) as HTMLElement | null) ??
    document.body
  )
}

function recipientWell(root: HTMLElement, field: RecipientField): HTMLElement | null {
  for (const label of LABELS[field]) {
    const well = root.querySelector<HTMLElement>(
      `[aria-label='${label}'][role='textbox'], div[aria-label='${label}'], [aria-label^='${label}'][contenteditable='true']`
    )
    if (well) return well
  }
  return null
}

function recipientsIn(well: HTMLElement | null): Person[] {
  if (!well) return []
  const container = well.closest("[role='group'], div") ?? well
  return uniquePeople(
    [...container.querySelectorAll("[title*='@'], span[aria-label*='@'], [data-email]")].map(personFromElement)
  )
}

function readingPaneSender(): Person | null {
  const sender = document.querySelector("[role='main'] [aria-label^='From'], [role='main'] [aria-label^='Von'], span[title*='@']")
  return sender ? personFromElement(sender) : null
}

async function addRecipients(root: HTMLElement, field: RecipientField, addresses: string[]) {
  if (!addresses.length) return true
  let well = recipientWell(root, field)
  if (!well && field !== "to") {
    const toggle = [...root.querySelectorAll<HTMLElement>("button")].find((button) =>
      LABELS[field].includes((button.textContent ?? "").trim())
    )
    toggle?.click()
    await sleep(150)
    well = recipientWell(root, field)
  }
  if (!well) return false
  for (const address of addresses) {
    typeInto(well, `${address};`)
    await sleep(80)
  }
  return true
}

export const outlookAdapter: SiteAdapter = {
  id: "outlook",
  label: "Outlook",
  matches: (url) => /(^|\.)outlook\.(live|office|office365)\.com$/.test(url.hostname) || url.hostname === "outlook.cloud.microsoft",
  insertMode: defaultInsertMode,

  getContext(target) {
    const root = composeRoot(target)
    const subject = root.querySelector<HTMLInputElement>(SUBJECT_SELECTOR)?.value
    let to = recipientsIn(recipientWell(root, "to"))
    if (!to.length) {
      const sender = readingPaneSender()
      if (sender) to = [sender]
    }
    return {
      ...basePageContext(),
      to,
      cc: recipientsIn(recipientWell(root, "cc")),
      bcc: recipientsIn(recipientWell(root, "bcc")),
      subject: subject || document.querySelector("[role='main'] [role='heading']")?.textContent?.trim() || "",
    }
  },

  async applyActions(target, plan, loadFiles) {
    const warnings: string[] = []
    const root = composeRoot(target)
    if (plan.subject) {
      const subject = root.querySelector<HTMLInputElement>(SUBJECT_SELECTOR)
      if (isVisible(subject)) setInputValue(subject as HTMLInputElement, plan.subject)
    }
    for (const field of ["to", "cc", "bcc"] as const) {
      if (!(await addRecipients(root, field, plan[field]))) warnings.push(`${field.toUpperCase()}-Feld nicht gefunden.`)
    }
    if (plan.fromAlias) {
      warnings.push("Absender-Alias bitte in Outlook über „Von“ wählen.")
    }
    if (plan.attachments.length) {
      const files = await loadFiles()
      attachFiles(files, root.querySelector<HTMLInputElement>("input[type='file']"), target)
    }
    target.focus()
    return { warnings }
  },
}
