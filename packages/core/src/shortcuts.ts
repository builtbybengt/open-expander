export interface ShortcutCandidate {
  id: string
  shortcut: string
}

/**
 * Find the template whose shortcut the text before the caret ends with.
 * The longest shortcut wins, so `/sig2` beats `/sig`. A shortcut that starts
 * with a letter must stand on its own (not be the tail of a longer word).
 */
export function findShortcutMatch<T extends ShortcutCandidate>(
  textBeforeCaret: string,
  candidates: readonly T[]
): T | null {
  let best: T | null = null
  for (const candidate of candidates) {
    const shortcut = candidate.shortcut
    if (!shortcut || !textBeforeCaret.endsWith(shortcut)) continue
    const before = textBeforeCaret.charAt(textBeforeCaret.length - shortcut.length - 1)
    const startsWithWordChar = /[\p{L}\p{N}]/u.test(shortcut.charAt(0))
    if (startsWithWordChar && before && /[\p{L}\p{N}]/u.test(before)) continue
    if (!best || shortcut.length > best.shortcut.length) best = candidate
  }
  return best
}

/** Normalize what a user types into the shortcut field. */
export function normalizeShortcut(value: string): string {
  return value.replace(/\s+/g, "").slice(0, 40)
}

/* ------------------------------------------------------------------ */
/*  Search                                                             */
/* ------------------------------------------------------------------ */

export interface Searchable {
  title: string
  shortcut?: string
  text?: string
  tags?: string[]
}

/** Lightweight fuzzy score. Higher is better; 0 means no match. */
export function searchScore(item: Searchable, query: string): number {
  const q = query.trim().toLowerCase()
  if (!q) return 1
  const title = item.title.toLowerCase()
  const shortcut = (item.shortcut ?? "").toLowerCase()
  const text = (item.text ?? "").toLowerCase()
  const tags = (item.tags ?? []).join(" ").toLowerCase()

  if (shortcut === q) return 100
  if (shortcut.startsWith(q)) return 80
  if (title.startsWith(q)) return 70
  if (title.includes(q)) return 60
  if (tags.includes(q)) return 40
  if (shortcut.includes(q)) return 35
  if (text.includes(q)) return 20

  // Subsequence match on the title ("anfr" → "Angebotsanfrage").
  let index = 0
  for (const char of title) {
    if (char === q[index]) index++
    if (index === q.length) return 10
  }
  return 0
}

export function searchTemplates<T extends Searchable>(items: readonly T[], query: string): T[] {
  return items
    .map((item) => ({ item, score: searchScore(item, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item)
}
