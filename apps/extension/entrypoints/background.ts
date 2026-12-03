import { createClerkClient } from "@clerk/chrome-extension/client"
import { ConvexHttpClient } from "convex/browser"

import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { matchesUrlPattern, tabQueryKey, type TabQuery } from "@workspace/core"

import { CLERK_PUBLISHABLE_KEY, CONVEX_URL, WEB_APP_URL } from "@/lib/env"
import type { AttachmentPayload, CachedData, ContentMessage, Message } from "@/lib/messages"
import { EMPTY_DATA, readCache, writeCache } from "@/lib/storage"

const SYNC_ALARM = "oe-sync"
const MENU_ROOT = "oe-root"
const MENU_SEARCH = "oe-search"
const MENU_RECENT_PREFIX = "oe-recent:"
const RECENT_IN_MENU = 6

export default defineBackground(() => {
  const convex = new ConvexHttpClient(CONVEX_URL)
  // Clerk recommends creating the client per use in a service worker; it
  // re-reads the synced session each time.
  const getClerk = () =>
    createClerkClient({
      publishableKey: CLERK_PUBLISHABLE_KEY,
      syncHost: WEB_APP_URL,
      background: true,
    })

  /** Fresh Convex token from the Clerk session (null when signed out). */
  async function getToken(): Promise<string | null> {
    try {
      const clerk = await getClerk()
      if (!clerk.session) return null
      return (await clerk.session.getToken({ template: "convex" })) ?? null
    } catch (error) {
      console.warn("[Open Expander] Clerk token failed", error)
      return null
    }
  }

  async function authed() {
    const token = await getToken()
    if (!token) return null
    convex.setAuth(token)
    return convex
  }

  /* ---------------------------------------------------------------- */
  /*  Sync                                                             */
  /* ---------------------------------------------------------------- */

  let syncing: Promise<CachedData> | null = null

  async function sync(): Promise<CachedData> {
    syncing ??= (async () => {
      const previous = await readCache()
      try {
        const client = await authed()
        if (!client) {
          const signedOut = { ...EMPTY_DATA, settings: previous.settings }
          await writeCache(signedOut)
          return signedOut
        }
        await client.mutation(api.users.store, {})
        const result = await client.query(api.templates.sync, {})
        if (!result) throw new Error("Nicht angemeldet")
        const data: CachedData = {
          signedIn: true,
          account: result.account,
          settings: result.settings,
          templates: result.templates,
          syncedAt: result.syncedAt,
        }
        await writeCache(data)
        return data
      } catch (error) {
        const data = { ...previous, error: error instanceof Error ? error.message : String(error) }
        await writeCache(data)
        return data
      }
    })().finally(() => {
      syncing = null
    })
    const data = await syncing
    await rebuildContextMenu(data)
    return data
  }

  /* ---------------------------------------------------------------- */
  /*  Context menu: recently used templates                           */
  /* ---------------------------------------------------------------- */

  type MenuItem = Parameters<typeof browser.contextMenus.create>[0]

  function menuItems(data: CachedData): MenuItem[] {
    if (!data.signedIn || !data.settings.contextMenuEnabled) return []
    const items: MenuItem[] = [
      { id: MENU_ROOT, title: "Open Expander", contexts: ["editable"] },
      { id: MENU_SEARCH, parentId: MENU_ROOT, title: "Vorlage suchen…", contexts: ["editable"] },
    ]
    const recent = [...data.templates]
      .filter((template) => template.lastUsedAt)
      .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
      .slice(0, RECENT_IN_MENU)
    if (recent.length) {
      items.push({ id: "oe-sep", parentId: MENU_ROOT, type: "separator", contexts: ["editable"] })
      for (const template of recent) {
        items.push({
          id: `${MENU_RECENT_PREFIX}${template.id}`,
          parentId: MENU_ROOT,
          title: template.shortcut ? `${template.title}  (${template.shortcut})` : template.title,
          contexts: ["editable"],
        })
      }
    }
    return items
  }

  function createMenuItem(item: MenuItem) {
    return new Promise<void>((resolve) => {
      browser.contextMenus.create(item, () => {
        // Reading lastError marks it as handled (e.g. a duplicate id after a race).
        void browser.runtime.lastError
        resolve()
      })
    })
  }

  // Syncs can overlap (alarm, popup, tab focus). Rebuild one at a time and
  // skip when nothing changed, so removeAll/create never interleave.
  let menuQueue: Promise<void> = Promise.resolve()
  let menuSignature = ""

  function rebuildContextMenu(data: CachedData) {
    menuQueue = menuQueue
      .then(async () => {
        const items = menuItems(data)
        const signature = JSON.stringify(items)
        if (signature === menuSignature) return
        await browser.contextMenus.removeAll()
        for (const item of items) await createMenuItem(item)
        menuSignature = signature
      })
      .catch(() => {
        menuSignature = ""
      })
    return menuQueue
  }

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (!tab?.id) return
    const id = String(info.menuItemId)
    const message: ContentMessage | null =
      id === MENU_SEARCH
        ? { type: "openSearch" }
        : id.startsWith(MENU_RECENT_PREFIX)
          ? { type: "insertTemplate", templateId: id.slice(MENU_RECENT_PREFIX.length) }
          : null
    if (message) void browser.tabs.sendMessage(tab.id, message, { frameId: info.frameId ?? 0 })
  })

  /* ---------------------------------------------------------------- */
  /*  Reading data from other tabs                                    */
  /* ---------------------------------------------------------------- */

  async function readTabs(queries: TabQuery[], senderTabId?: number) {
    const tabs = await browser.tabs.query({})
    const result: Record<string, string> = {}
    for (const query of queries) {
      const tab = tabs.find((candidate) => candidate.id !== senderTabId && candidate.url && matchesUrlPattern(candidate.url, query.url))
      if (!tab?.id) continue
      try {
        const [injection] = await browser.scripting.executeScript({
          target: { tabId: tab.id },
          args: [query.selector ?? "", query.attr ?? "", query.match ?? ""],
          func: (selector: string, attr: string, match: string) => {
            const element = selector ? document.querySelector(selector) : document.body
            if (!element) return ""
            let value = attr
              ? (element.getAttribute(attr) ?? "")
              : element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
                ? element.value
                : ((element as HTMLElement).innerText ?? element.textContent ?? "")
            if (match) {
              const found = new RegExp(match).exec(value)
              value = found ? (found[1] ?? found[0]) : ""
            }
            return value.trim()
          },
        })
        result[tabQueryKey(query)] = String(injection?.result ?? "")
      } catch (error) {
        console.warn("[Open Expander] could not read tab", tab.url, error)
      }
    }
    return result
  }

  async function fetchAttachments(urls: { url: string; name: string; type: string }[]): Promise<AttachmentPayload[]> {
    return Promise.all(
      urls.map(async ({ url, name, type }) => {
        const response = await fetch(url)
        const buffer = new Uint8Array(await response.arrayBuffer())
        let binary = ""
        for (let i = 0; i < buffer.length; i += 0x8000) {
          binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000))
        }
        return { name, type: type || response.headers.get("content-type") || "application/octet-stream", data: btoa(binary) }
      })
    )
  }

  /* ---------------------------------------------------------------- */
  /*  Messages                                                         */
  /* ---------------------------------------------------------------- */

  browser.runtime.onMessage.addListener((raw, sender) => {
    const message = raw as Message
    switch (message.type) {
      case "sync":
        return sync()
      case "recordUse":
        return (async () => {
          const client = await authed()
          if (!client) return
          await client.mutation(api.templates.recordUse, { id: message.templateId as Id<"templates"> })
          // Update the local recent list right away.
          const data = await readCache()
          const templates = data.templates.map((template) =>
            template.id === message.templateId ? { ...template, lastUsedAt: Date.now() } : template
          )
          await writeCache({ ...data, templates })
          await rebuildContextMenu({ ...data, templates })
        })()
      case "readTabs":
        return readTabs(message.queries, sender.tab?.id)
      case "fetchAttachments":
        return fetchAttachments(message.urls)
      case "toggleSite":
        return (async () => {
          const client = await authed()
          if (!client) return
          await client.mutation(api.users.toggleBlockedSite, { host: message.host, blocked: message.blocked })
          return sync()
        })()
      case "openDashboard":
        return browser.tabs.create({ url: `${WEB_APP_URL}${message.path ?? "/dashboard"}` })
      default:
        return undefined
    }
  })

  browser.alarms.create(SYNC_ALARM, { periodInMinutes: 5 })
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SYNC_ALARM) void sync()
  })
  browser.runtime.onStartup.addListener(() => void sync())
  browser.runtime.onInstalled.addListener(() => void sync())

  // Re-sync when the user signs in or out in the web app.
  browser.cookies?.onChanged.addListener((change) => {
    if (change.cookie.name.startsWith("__session") || change.cookie.name.startsWith("__client")) {
      void sync()
    }
  })

  void sync()
})
