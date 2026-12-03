import type { InsertionPlan, PageContext, Person } from "@workspace/core"

import { isContentEditable, type EditableElement, type InsertMode } from "../editable"

export interface ActionResult {
  /** Things that could not be done, shown as a hint to the user. */
  warnings: string[]
}

export interface SiteAdapter {
  id: string
  label: string
  matches(url: URL): boolean
  /** How to insert into this field. */
  insertMode(target: EditableElement): InsertMode
  /** Recipients, sender and subject for template variables. */
  getContext(target: EditableElement | null): PageContext
  /** Subject, recipients, alias and attachments. */
  applyActions?(target: EditableElement, plan: InsertionPlan, loadFiles: () => Promise<File[]>): Promise<ActionResult>
}

export function basePageContext(): PageContext {
  return { url: location.href, title: document.title }
}

export function defaultInsertMode(target: EditableElement): InsertMode {
  return isContentEditable(target) ? "html" : "text"
}

export function personFromElement(element: Element): Person {
  const email =
    element.getAttribute("email") ??
    element.getAttribute("data-hovercard-id") ??
    element.getAttribute("data-email") ??
    (element.getAttribute("title")?.match(/[^\s<>()]+@[^\s<>()]+/)?.[0] ?? "")
  const name =
    element.getAttribute("data-name") ??
    element.getAttribute("name") ??
    (element.textContent ?? "").replace(email, "").replace(/[<>()]/g, "").trim()
  return { name: name && name !== email ? name : "", email: email.includes("@") ? email : "" }
}

export function uniquePeople(people: Person[]): Person[] {
  const seen = new Set<string>()
  return people.filter((person) => {
    const key = (person.email || person.name || "").toLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Walk up from `start` until `predicate` matches (max `depth` levels). */
export function closestMatching(start: Element | null, predicate: (element: Element) => boolean, depth = 30) {
  let current: Element | null = start
  for (let i = 0; current && i < depth; i++) {
    if (predicate(current)) return current
    current = current.parentElement
  }
  return null
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Attach files by setting a file input, or by dropping them onto the target. */
export function attachFiles(files: File[], fileInput: HTMLInputElement | null, dropTarget: HTMLElement): boolean {
  if (!files.length) return true
  const transfer = new DataTransfer()
  for (const file of files) transfer.items.add(file)
  if (fileInput) {
    fileInput.files = transfer.files
    fileInput.dispatchEvent(new Event("change", { bubbles: true }))
    return true
  }
  for (const type of ["dragenter", "dragover", "drop"]) {
    dropTarget.dispatchEvent(
      new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true, composed: true })
    )
  }
  return true
}
