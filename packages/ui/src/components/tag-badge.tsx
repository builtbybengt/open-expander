import type { TagColor } from "@workspace/core"

import { cn } from "@workspace/ui/lib/utils"

/** Static class map so Tailwind can see every color utility. */
const TAG_CLASSES: Record<TagColor, { badge: string; dot: string }> = {
  gray: { badge: "bg-tag-gray/12 text-tag-gray", dot: "bg-tag-gray" },
  red: { badge: "bg-tag-red/12 text-tag-red", dot: "bg-tag-red" },
  orange: { badge: "bg-tag-orange/12 text-tag-orange", dot: "bg-tag-orange" },
  amber: { badge: "bg-tag-amber/15 text-tag-amber", dot: "bg-tag-amber" },
  green: { badge: "bg-tag-green/12 text-tag-green", dot: "bg-tag-green" },
  teal: { badge: "bg-tag-teal/12 text-tag-teal", dot: "bg-tag-teal" },
  blue: { badge: "bg-tag-blue/12 text-tag-blue", dot: "bg-tag-blue" },
  violet: { badge: "bg-tag-violet/12 text-tag-violet", dot: "bg-tag-violet" },
  pink: { badge: "bg-tag-pink/12 text-tag-pink", dot: "bg-tag-pink" },
}

function TagDot({ color, className }: { color: TagColor; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 rounded-full", TAG_CLASSES[color].dot, className)}
    />
  )
}

function TagBadge({
  name,
  color,
  className,
  children,
}: {
  name: string
  color: TagColor
  className?: string
  children?: React.ReactNode
}) {
  return (
    <span
      data-slot="tag-badge"
      className={cn(
        "inline-flex h-5 max-w-40 shrink-0 items-center gap-1 rounded-4xl px-2 text-xs font-medium",
        TAG_CLASSES[color].badge,
        className
      )}
    >
      <span className="truncate">{name}</span>
      {children}
    </span>
  )
}

export { TagBadge, TagDot, TAG_CLASSES }
