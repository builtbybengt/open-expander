import type { Person } from "@workspace/core"

import { gmailAdapter } from "./gmail"
import { outlookAdapter } from "./outlook"
import { basePageContext, defaultInsertMode, type SiteAdapter } from "./types"

function headingName(scope: Element | null, selectors: string[]): Person[] {
  if (!scope) return []
  for (const selector of selectors) {
    const name = scope.querySelector(selector)?.textContent?.trim()
    if (name) return [{ name }]
  }
  return []
}

/** LinkedIn messaging and comments. Its editor handles pasted text best. */
const linkedinAdapter: SiteAdapter = {
  id: "linkedin",
  label: "LinkedIn",
  matches: (url) => /(^|\.)linkedin\.com$/.test(url.hostname),
  insertMode: (target) => (target.isContentEditable ? "paste" : "text"),
  getContext(target) {
    const conversation =
      target?.closest(".msg-overlay-conversation-bubble, .msg-convo-wrapper, .msg-thread, [class*='msg-']") ?? null
    const to = headingName(conversation, [
      ".msg-overlay-bubble-header__title",
      ".msg-entity-lockup__entity-title",
      "h2",
    ])
    const me = document.querySelector<HTMLImageElement>(".global-nav__me-photo")?.alt?.trim()
    return { ...basePageContext(), to, from: me ? { name: me } : undefined }
  },
}

/** Facebook and Messenger (Lexical editor): plain text via insertText. */
const facebookAdapter: SiteAdapter = {
  id: "facebook",
  label: "Facebook",
  matches: (url) => /(^|\.)(facebook|messenger)\.com$/.test(url.hostname),
  insertMode: () => "text",
  getContext(target) {
    const scope = target?.closest("[role='dialog'], [role='main']") ?? document.querySelector("[role='main']")
    return { ...basePageContext(), to: headingName(scope, ["h2 span", "[role='heading'] span", "h1"]) }
  },
}

const genericAdapter: SiteAdapter = {
  id: "generic",
  label: "Website",
  matches: () => true,
  insertMode: defaultInsertMode,
  getContext: () => basePageContext(),
}

const ADAPTERS = [gmailAdapter, outlookAdapter, linkedinAdapter, facebookAdapter, genericAdapter]

export function adapterFor(url: string = location.href): SiteAdapter {
  const parsed = new URL(url)
  return ADAPTERS.find((adapter) => adapter.matches(parsed)) ?? genericAdapter
}

export type { SiteAdapter }
