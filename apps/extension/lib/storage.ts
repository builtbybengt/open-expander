import { DEFAULT_SETTINGS } from "@workspace/core"

import { STORAGE_KEY, type CachedData, type Message, type MessageResponse } from "./messages"

export const EMPTY_DATA: CachedData = {
  signedIn: false,
  account: null,
  settings: DEFAULT_SETTINGS,
  templates: [],
  syncedAt: null,
}

export async function readCache(): Promise<CachedData> {
  const stored = await browser.storage.local.get(STORAGE_KEY)
  const data = stored[STORAGE_KEY] as CachedData | undefined
  return data ? { ...EMPTY_DATA, ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings } } : EMPTY_DATA
}

export async function writeCache(data: CachedData) {
  await browser.storage.local.set({ [STORAGE_KEY]: data })
}

export function onCacheChange(callback: (data: CachedData) => void) {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== "local" || !changes[STORAGE_KEY]) return
    const next = changes[STORAGE_KEY].newValue as CachedData | undefined
    callback(next ? { ...EMPTY_DATA, ...next } : EMPTY_DATA)
  }
  browser.storage.onChanged.addListener(listener)
  return () => browser.storage.onChanged.removeListener(listener)
}

export function sendMessage<T extends Message>(message: T): Promise<MessageResponse<T["type"]>> {
  return browser.runtime.sendMessage(message) as Promise<MessageResponse<T["type"]>>
}
