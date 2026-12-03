/**
 * Working with whatever text field has focus: plain inputs, textareas and
 * contenteditable editors (Gmail, Outlook, Lexical, Draft.js, ProseMirror…).
 */

export type EditableElement = HTMLInputElement | HTMLTextAreaElement | HTMLElement

const TEXT_INPUT_TYPES = new Set(["", "text", "search", "email", "url", "tel"])

/** Follow focus into shadow roots and same-origin iframes. */
export function deepActiveElement(root: Document | ShadowRoot = document): Element | null {
  let active = root.activeElement
  while (active) {
    if (active.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement
      continue
    }
    break
  }
  return active
}

export function isTextInput(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement {
  if (element instanceof HTMLTextAreaElement) return !element.readOnly && !element.disabled
  if (element instanceof HTMLInputElement) {
    return TEXT_INPUT_TYPES.has(element.type) && !element.readOnly && !element.disabled
  }
  return false
}

/** The editable element for a node, or null. For contenteditable, the editing host. */
export function getEditable(node: Element | null): EditableElement | null {
  if (!node) return null
  if (isTextInput(node)) return node
  const element = node as HTMLElement
  if (element.isContentEditable) {
    let host: HTMLElement = element
    while (host.parentElement?.isContentEditable) host = host.parentElement
    return host
  }
  return null
}

export function isContentEditable(element: EditableElement): boolean {
  return !(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)
}

/* ------------------------------------------------------------------ */
/*  Caret                                                              */
/* ------------------------------------------------------------------ */

function getSelectionFor(element: EditableElement): Selection | null {
  const root = element.getRootNode() as Document | ShadowRoot
  const shadowSelection = (root as ShadowRoot & { getSelection?: () => Selection | null }).getSelection
  return shadowSelection ? shadowSelection.call(root) : element.ownerDocument.getSelection()
}

/** Up to `max` characters before the caret (empty when text is selected). */
export function textBeforeCaret(element: EditableElement, max = 64): string {
  if (!isContentEditable(element)) {
    const input = element as HTMLInputElement
    const start = input.selectionStart ?? 0
    if (start !== (input.selectionEnd ?? 0)) return ""
    return input.value.slice(Math.max(0, start - max), start)
  }
  const selection = getSelectionFor(element)
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return ""
  const caret = selection.getRangeAt(0)
  if (!element.contains(caret.startContainer)) return ""
  const range = element.ownerDocument.createRange()
  range.selectNodeContents(element)
  range.setEnd(caret.startContainer, caret.startOffset)
  const text = range.toString().replace(/ /g, " ")
  return text.slice(-max)
}

export interface SavedCaret {
  element: EditableElement
  range?: Range
  start?: number
  end?: number
}

export function saveCaret(element: EditableElement): SavedCaret {
  if (!isContentEditable(element)) {
    const input = element as HTMLInputElement
    return { element, start: input.selectionStart ?? input.value.length, end: input.selectionEnd ?? input.value.length }
  }
  const selection = getSelectionFor(element)
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : undefined
  return { element, range: range && element.contains(range.startContainer) ? range : undefined }
}

export function restoreCaret(saved: SavedCaret) {
  const { element } = saved
  element.focus({ preventScroll: true })
  if (!isContentEditable(element)) {
    const input = element as HTMLInputElement
    if (saved.start !== undefined) input.setSelectionRange(saved.start, saved.end ?? saved.start)
    return
  }
  if (saved.range) {
    const selection = getSelectionFor(element)
    selection?.removeAllRanges()
    selection?.addRange(saved.range)
  }
}

/* ------------------------------------------------------------------ */
/*  Editing                                                            */
/* ------------------------------------------------------------------ */

function dispatchInput(element: EditableElement, data: string | null, inputType = "insertText") {
  element.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, data, inputType }))
}

/** Set an input's value in a way React/Vue/Angular notice. */
function setNativeValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set
  if (setter) setter.call(input, value)
  else input.value = value
}

/** Delete `count` characters before the caret (the typed shortcut). */
export function deleteBeforeCaret(element: EditableElement, count: number) {
  if (count <= 0) return
  if (!isContentEditable(element)) {
    const input = element as HTMLInputElement
    const end = input.selectionStart ?? input.value.length
    const start = Math.max(0, end - count)
    input.setSelectionRange(start, end)
    if (!element.ownerDocument.execCommand("delete")) {
      setNativeValue(input, input.value.slice(0, start) + input.value.slice(end))
      input.setSelectionRange(start, start)
      dispatchInput(input, null, "deleteContentBackward")
    }
    return
  }
  const selection = getSelectionFor(element)
  if (!selection) return
  for (let i = 0; i < count; i++) selection.modify("extend", "backward", "character")
  if (!element.ownerDocument.execCommand("delete")) {
    selection.getRangeAt(0).deleteContents()
    dispatchInput(element, null, "deleteContentBackward")
  }
}

export type InsertMode = "html" | "text" | "paste"

/** Insert at the caret. Uses execCommand so undo and editor frameworks keep working. */
export function insertAtCaret(element: EditableElement, html: string, text: string, mode: InsertMode) {
  const doc = element.ownerDocument

  if (!isContentEditable(element)) {
    const input = element as HTMLInputElement
    const value = input instanceof HTMLInputElement ? text.replace(/\n+/g, " ") : text
    if (!doc.execCommand("insertText", false, value)) {
      const start = input.selectionStart ?? input.value.length
      const end = input.selectionEnd ?? start
      setNativeValue(input, input.value.slice(0, start) + value + input.value.slice(end))
      input.setSelectionRange(start + value.length, start + value.length)
      dispatchInput(input, value)
    }
    return
  }

  if (mode === "paste") {
    const transfer = new DataTransfer()
    transfer.setData("text/plain", text)
    if (html) transfer.setData("text/html", html)
    const event = new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true, cancelable: true, composed: true })
    element.dispatchEvent(event)
    if (event.defaultPrevented) return
    // Editor ignored the synthetic paste: fall back to plain text.
    if (doc.execCommand("insertText", false, text)) return
  }

  if (mode === "html" && doc.execCommand("insertHTML", false, html)) return
  if (mode === "text" && insertTextWithLineBreaks(doc, text)) return

  // Last resort: manual range insertion.
  const selection = getSelectionFor(element)
  if (!selection || selection.rangeCount === 0) {
    element.insertAdjacentHTML("beforeend", mode === "html" ? html : escapeText(text))
  } else {
    const range = selection.getRangeAt(0)
    range.deleteContents()
    const fragment = range.createContextualFragment(mode === "html" ? html : escapeText(text))
    const last = fragment.lastChild
    range.insertNode(fragment)
    if (last) {
      range.setStartAfter(last)
      range.collapse(true)
      selection.removeAllRanges()
      selection.addRange(range)
    }
  }
  dispatchInput(element, text)
}

function insertTextWithLineBreaks(doc: Document, text: string): boolean {
  const lines = text.split("\n")
  let ok = true
  lines.forEach((line, index) => {
    if (index > 0) ok = doc.execCommand("insertLineBreak") || doc.execCommand("insertParagraph") || ok
    if (line) ok = doc.execCommand("insertText", false, line) && ok
  })
  return ok
}

function escapeText(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>")
}

/** Type into an input as if the user did (for recipient fields). */
export function typeInto(input: HTMLElement, value: string) {
  input.focus()
  if (isTextInput(input)) {
    const doc = input.ownerDocument
    if (!doc.execCommand("insertText", false, value)) {
      setNativeValue(input, input.value + value)
      dispatchInput(input, value)
    }
    return
  }
  input.ownerDocument.execCommand("insertText", false, value)
}

export function pressKey(element: HTMLElement, key: string, code = key) {
  const init = { key, code, bubbles: true, cancelable: true, composed: true, keyCode: key === "Enter" ? 13 : key === "," ? 188 : 0 }
  element.dispatchEvent(new KeyboardEvent("keydown", init))
  element.dispatchEvent(new KeyboardEvent("keypress", init))
  element.dispatchEvent(new KeyboardEvent("keyup", init))
}

export function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  input.focus()
  input.select()
  if (!input.ownerDocument.execCommand("insertText", false, value)) {
    setNativeValue(input, value)
    dispatchInput(input, value)
  }
  input.dispatchEvent(new Event("change", { bubbles: true }))
}

export function isVisible(element: Element | null): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false
  if (element.offsetParent === null && getComputedStyle(element).position !== "fixed") return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}
