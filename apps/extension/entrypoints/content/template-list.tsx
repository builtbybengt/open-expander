import { useMemo } from "react"

import { htmlToText, searchTemplates, type SyncedTemplate } from "@workspace/core"
import { Kbd } from "@workspace/ui/components/kbd"
import { TagDot } from "@workspace/ui/components/tag-badge"
import { cn } from "@workspace/ui/lib/utils"

interface Indexed {
  template: SyncedTemplate
  title: string
  shortcut: string
  text: string
  tags: string[]
}

/** Search results; with an empty query, recently used templates come first. */
export function useTemplateSearch(templates: SyncedTemplate[], query: string): SyncedTemplate[] {
  const indexed = useMemo<Indexed[]>(
    () =>
      templates.map((template) => ({
        template,
        title: template.title,
        shortcut: template.shortcut,
        text: htmlToText(template.body).slice(0, 400),
        tags: template.tags.map((tag) => tag.name),
      })),
    [templates]
  )
  return useMemo(() => {
    if (!query.trim()) {
      return [...templates].sort(
        (a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) || a.title.localeCompare(b.title, "de")
      )
    }
    return searchTemplates(indexed, query).map((entry) => entry.template)
  }, [indexed, templates, query])
}

export function snippet(template: SyncedTemplate, length = 90) {
  const text = htmlToText(template.body).replace(/\s+/g, " ").trim()
  return text.length > length ? `${text.slice(0, length)}…` : text
}

interface TemplateRowProps {
  template: SyncedTemplate
  active?: boolean
  onSelect: () => void
  onHover?: () => void
  compact?: boolean
}

export function TemplateRow({ template, active, onSelect, onHover, compact }: TemplateRowProps) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={onHover}
      onClick={onSelect}
      className={cn(
        "flex w-full flex-col gap-0.5 rounded-md px-2.5 py-2 text-left outline-none",
        active ? "bg-accent text-accent-foreground" : "hover:bg-muted"
      )}
    >
      <span className="flex items-center gap-2">
        <span className="truncate font-medium">{template.title || "Ohne Titel"}</span>
        {template.tags.map((tag) => (
          <TagDot key={tag.id} color={tag.color} />
        ))}
        {template.shortcut && <Kbd className="ml-auto shrink-0 font-mono">{template.shortcut}</Kbd>}
      </span>
      {!compact && <span className="truncate text-xs text-muted-foreground">{snippet(template)}</span>}
    </button>
  )
}
