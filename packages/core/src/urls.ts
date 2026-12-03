/** Turn a URL glob (`*crm.example.com/*`) into a RegExp. */
export function globToRegExp(glob: string): RegExp {
  const escaped = glob
    .trim()
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".")
  return new RegExp(`^${escaped}$`, "i")
}

export function matchesUrlPattern(url: string, pattern: string): boolean {
  const trimmed = pattern.trim()
  if (!trimmed) return false
  if (!trimmed.includes("*") && !trimmed.includes("?")) {
    return url.toLowerCase().includes(trimmed.toLowerCase())
  }
  return globToRegExp(trimmed).test(url)
}

/** Normalize a blocklist entry to a bare hostname (or keep a glob). */
export function normalizeBlocklistEntry(entry: string): string {
  const trimmed = entry.trim().toLowerCase()
  if (!trimmed) return ""
  if (trimmed.includes("*")) return trimmed
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`)
    return url.hostname.replace(/^www\./, "")
  } catch {
    return trimmed
  }
}

/** Is `hostname` blocked by any entry? Entries also block their subdomains. */
export function isHostBlocked(hostname: string, blocklist: readonly string[]): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, "")
  return blocklist.some((raw) => {
    const entry = normalizeBlocklistEntry(raw)
    if (!entry) return false
    if (entry.includes("*")) return globToRegExp(entry).test(host)
    return host === entry || host.endsWith(`.${entry}`)
  })
}
