import DOMPurify from "dompurify"

import {
  analyzeTemplate,
  findShortcutMatch,
  isHostBlocked,
  planInsertion,
  type FormField,
  type FormValue,
  type RenderContext,
  type SyncedTemplate,
} from "@workspace/core"

import { adapterFor, type SiteAdapter } from "@/lib/adapters"
import {
  deepActiveElement,
  deleteBeforeCaret,
  getEditable,
  insertAtCaret,
  restoreCaret,
  saveCaret,
  textBeforeCaret,
  type EditableElement,
  type SavedCaret,
} from "@/lib/editable"
import type { CachedData } from "@/lib/messages"
import { EMPTY_DATA, onCacheChange, readCache, sendMessage } from "@/lib/storage"

/* ------------------------------------------------------------------ */
/*  State shared with the React overlay                                */
/* ------------------------------------------------------------------ */

export interface FormRequest {
  template: SyncedTemplate
  fields: FormField[]
  context: RenderContext
  saved: SavedCaret
  adapter: SiteAdapter
}

export interface Toast {
  id: number
  message: string
  tone: "info" | "error"
}

export interface OverlayState {
  data: CachedData
  /** The editable that currently has focus (for the bubble). */
  focused: EditableElement | null
  search: { saved: SavedCaret | null } | null
  form: FormRequest | null
  sidebarOpen: boolean
  toasts: Toast[]
}

let state: OverlayState = {
  data: EMPTY_DATA,
  focused: null,
  search: null,
  form: null,
  sidebarOpen: false,
  toasts: [],
}

const listeners = new Set<() => void>()

export function getState() {
  return state
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

let raiseOverlay: () => void = () => undefined

/** Called whenever a dialog opens, so the overlay can move to the front. */
export function onOverlayOpen(callback: () => void) {
  raiseOverlay = callback
}

function setState(patch: Partial<OverlayState>) {
  const opening =
    (patch.search && !state.search) || (patch.form && !state.form) || (patch.sidebarOpen && !state.sidebarOpen)
  state = { ...state, ...patch }
  if (opening) raiseOverlay()
  for (const listener of listeners) listener()
}

let toastId = 0
export function toast(message: string, tone: Toast["tone"] = "info") {
  const id = ++toastId
  setState({ toasts: [...state.toasts, { id, message, tone }] })
  setTimeout(() => setState({ toasts: state.toasts.filter((item) => item.id !== id) }), 4000)
}

/* ------------------------------------------------------------------ */
/*  Focus tracking                                                     */
/* ------------------------------------------------------------------ */

let uiHost: HTMLElement | null = null
/** Last editable the user worked in, with its caret (for search & sidebar). */
let lastSaved: SavedCaret | null = null

function isFromOverlay(event: Event) {
  return uiHost !== null && event.composedPath().includes(uiHost)
}

export function isBlocked() {
  return !state.data.signedIn || isHostBlocked(location.hostname, state.data.settings.blocklist)
}

function currentEditable(): EditableElement | null {
  return getEditable(deepActiveElement())
}

function rememberCaret() {
  const editable = currentEditable()
  if (editable) lastSaved = saveCaret(editable)
}

/* ------------------------------------------------------------------ */
/*  Insertion                                                          */
/* ------------------------------------------------------------------ */

const HTML_PURIFY = { USE_PROFILES: { html: true }, ADD_ATTR: ["target"] }

function hasActions(plan: ReturnType<typeof planInsertion>) {
  return Boolean(plan.subject || plan.to.length || plan.cc.length || plan.bcc.length || plan.fromAlias || plan.attachments.length)
}

async function loadFiles(template: SyncedTemplate): Promise<File[]> {
  const payloads = await sendMessage({
    type: "fetchAttachments",
    urls: template.attachments.map(({ url, name, type }) => ({ url, name, type })),
  })
  return payloads.map((payload) => {
    const bytes = Uint8Array.from(atob(payload.data), (char) => char.charCodeAt(0))
    return new File([bytes], payload.name, { type: payload.type })
  })
}

export async function startInsertion(template: SyncedTemplate, saved: SavedCaret) {
  const adapter = adapterFor()
  const base: RenderContext = {
    page: adapter.getContext(saved.element),
    account: state.data.account ?? undefined,
  }
  const analysis = analyzeTemplate(template, base)
  let tabs: Record<string, string> = {}
  if (analysis.tabQueries.length) {
    try {
      tabs = await sendMessage({ type: "readTabs", queries: analysis.tabQueries })
    } catch {
      toast("Daten aus anderen Tabs konnten nicht gelesen werden.", "error")
    }
  }
  const context: RenderContext = { ...base, tabs }

  if (analysis.needsForm) {
    setState({ form: { template, fields: analysis.fields, context, saved, adapter }, search: null })
    return
  }
  await finishInsertion(template, context, {}, saved, adapter)
}

export async function finishInsertion(
  template: SyncedTemplate,
  context: RenderContext,
  form: Record<string, FormValue>,
  saved: SavedCaret,
  adapter: SiteAdapter
) {
  setState({ form: null, search: null })
  const plan = planInsertion(template, { ...context, form })
  restoreCaret(saved)
  const html = String(DOMPurify.sanitize(plan.html, HTML_PURIFY))
  insertAtCaret(saved.element, html, plan.text, adapter.insertMode(saved.element))
  lastSaved = saveCaret(saved.element)

  if (hasActions(plan)) {
    if (adapter.applyActions) {
      try {
        const { warnings } = await adapter.applyActions(saved.element, plan, () => loadFiles(template))
        for (const warning of warnings) toast(warning)
      } catch (error) {
        toast(`Aktion fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`, "error")
      }
    } else if (plan.subject || plan.to.length || plan.attachments.length) {
      toast(`Betreff, Empfänger und Anhänge werden nur in Gmail und Outlook gesetzt.`)
    }
  }
  void sendMessage({ type: "recordUse", templateId: template.id }).catch(() => undefined)
}

export function cancelForm() {
  const form = state.form
  setState({ form: null })
  if (form) restoreCaret(form.saved)
}

/* ------------------------------------------------------------------ */
/*  Search                                                             */
/* ------------------------------------------------------------------ */

export function openSearch() {
  if (!state.data.signedIn) {
    toast("Bitte in der Open-Expander-Extension anmelden.")
    return
  }
  rememberCaret()
  setState({ search: { saved: lastSaved }, form: null })
}

export function closeSearch(restore = true) {
  const search = state.search
  setState({ search: null })
  if (restore && search?.saved) restoreCaret(search.saved)
}

export function chooseTemplate(template: SyncedTemplate, saved: SavedCaret | null = state.search?.saved ?? lastSaved) {
  setState({ search: null })
  if (!saved || !saved.element.isConnected) {
    toast("Klicke zuerst in ein Textfeld.")
    return
  }
  void startInsertion(template, saved)
}

export function insertById(templateId: string) {
  const template = state.data.templates.find((item) => item.id === templateId)
  if (!template) return
  rememberCaret()
  chooseTemplate(template, lastSaved)
}

export function toggleSidebar(open = !state.sidebarOpen) {
  setState({ sidebarOpen: open })
}

/* ------------------------------------------------------------------ */
/*  Keyboard                                                           */
/* ------------------------------------------------------------------ */

function isSearchHotkey(event: KeyboardEvent) {
  return event.ctrlKey && !event.metaKey && !event.altKey && (event.code === "Space" || event.key === " ")
}

function isExpandKey(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing) return false
  switch (state.data.settings.expandKey) {
    case "space":
      return event.key === " "
    case "enter":
      return event.key === "Enter"
    default:
      return event.key === "Tab"
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (isFromOverlay(event) || isBlocked()) return

  if (isSearchHotkey(event)) {
    const editable = currentEditable()
    if (!editable) return
    event.preventDefault()
    event.stopPropagation()
    openSearch()
    return
  }

  if (!isExpandKey(event)) return
  const editable = currentEditable()
  if (!editable) return
  const before = textBeforeCaret(editable)
  if (!before) return
  const match = findShortcutMatch(before, state.data.templates.filter((template) => template.shortcut))
  if (!match) return

  event.preventDefault()
  event.stopImmediatePropagation()
  deleteBeforeCaret(editable, match.shortcut.length)
  void startInsertion(match, saveCaret(editable))
}

function onFocusIn(event: FocusEvent) {
  if (isFromOverlay(event)) return
  const editable = getEditable(event.composedPath()[0] as Element)
  if (editable) lastSaved = saveCaret(editable)
  setState({ focused: editable })
}

function onFocusOut(event: FocusEvent) {
  if (isFromOverlay(event)) return
  rememberCaret()
  // Keep the bubble while focus moves into our overlay.
  const next = event.relatedTarget as Node | null
  if (next && uiHost?.contains(next)) return
  setTimeout(() => {
    if (!currentEditable()) setState({ focused: null })
  }, 150)
}

function onSelectionChange() {
  const editable = currentEditable()
  if (editable) lastSaved = saveCaret(editable)
}

/* ------------------------------------------------------------------ */
/*  Setup                                                              */
/* ------------------------------------------------------------------ */

export async function initController(host: HTMLElement) {
  uiHost = host
  setState({ data: await readCache() })
  onCacheChange((data) => setState({ data }))

  window.addEventListener("keydown", onKeyDown, true)
  document.addEventListener("focusin", onFocusIn, true)
  document.addEventListener("focusout", onFocusOut, true)
  document.addEventListener("selectionchange", onSelectionChange)

  // When mounted lazily, a field may already have focus.
  const editable = currentEditable()
  if (editable) {
    lastSaved = saveCaret(editable)
    setState({ focused: editable })
  }

  // Refresh when the tab comes back into view and data is older than a minute.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - (state.data.syncedAt ?? 0) > 60_000) {
      void sendMessage({ type: "sync" }).catch(() => undefined)
    }
  })
}
