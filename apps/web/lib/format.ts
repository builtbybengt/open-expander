const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

export function formatRelative(timestamp: number | null | undefined): string {
  if (!timestamp) return "—"
  const diff = timestamp - Date.now()
  const minutes = Math.round(diff / 60000)
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute")
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relative.format(hours, "hour")
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) return relative.format(days, "day")
  return new Date(timestamp).toLocaleDateString("en-US")
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "data" in error && typeof error.data === "string") {
    return error.data
  }
  return error instanceof Error ? error.message.replace(/^.*Uncaught (ConvexError: )?/, "").split("\n")[0]! : "Unknown error"
}
