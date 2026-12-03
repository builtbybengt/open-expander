import { cn } from "@workspace/ui/lib/utils"

import type { Toast } from "./controller"

export function Toasts({ toasts }: { toasts: Toast[] }) {
  if (!toasts.length) return null
  return (
    <div className="fixed right-4 bottom-4 flex max-w-sm flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            "pointer-events-auto rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg ring-1 ring-black/5",
            toast.tone === "error" ? "border-destructive/40 text-destructive" : "border-border"
          )}
        >
          {toast.message}
        </div>
      ))}
    </div>
  )
}
