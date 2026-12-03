import type { SyncedTemplate, TabQuery, UserSettings } from "@workspace/core"

/** Cached in `browser.storage.local` under STORAGE_KEY. */
export interface CachedData {
  signedIn: boolean
  account: { name: string; email: string } | null
  settings: UserSettings
  templates: SyncedTemplate[]
  syncedAt: number | null
  error?: string
}

export const STORAGE_KEY = "oe:data"

export interface AttachmentPayload {
  name: string
  type: string
  /** base64 without data: prefix */
  data: string
}

export type Message =
  | { type: "sync" }
  | { type: "recordUse"; templateId: string }
  | { type: "readTabs"; queries: TabQuery[] }
  | { type: "fetchAttachments"; urls: { url: string; name: string; type: string }[] }
  | { type: "toggleSite"; host: string; blocked: boolean }
  | { type: "openDashboard"; path?: string }

/** Background → content script. */
export type ContentMessage =
  | { type: "insertTemplate"; templateId: string }
  | { type: "openSearch" }

export type MessageResponse<T extends Message["type"]> = T extends "readTabs"
  ? Record<string, string>
  : T extends "fetchAttachments"
    ? AttachmentPayload[]
    : T extends "sync"
      ? CachedData
      : unknown
