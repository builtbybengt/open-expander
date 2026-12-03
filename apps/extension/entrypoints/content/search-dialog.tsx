import { useEffect, useRef, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Search01Icon } from "@hugeicons/core-free-icons"

import type { SyncedTemplate } from "@workspace/core"
import { Kbd } from "@workspace/ui/components/kbd"

import { sendMessage } from "@/lib/storage"

import { chooseTemplate, closeSearch } from "./controller"
import { TemplateRow, useTemplateSearch } from "./template-list"

/** Ctrl+Space: find a template by title, shortcut, tag or content. */
export function SearchDialog({ templates }: { templates: SyncedTemplate[] }) {
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const results = useTemplateSearch(templates, query).slice(0, 50)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])
  useEffect(() => setActive(0), [query])
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  const select = (template: SyncedTemplate | undefined) => {
    if (template) chooseTemplate(template)
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault()
        setActive((index) => Math.min(index + 1, results.length - 1))
        break
      case "ArrowUp":
        event.preventDefault()
        setActive((index) => Math.max(index - 1, 0))
        break
      case "Enter":
        event.preventDefault()
        select(results[active])
        break
      case "Escape":
        event.preventDefault()
        closeSearch()
        break
    }
  }

  return (
    <div
      className="pointer-events-auto fixed inset-0 flex items-start justify-center oe-backdrop px-4 pt-[12vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSearch()
      }}
    >
      <div
        role="dialog"
        aria-label="Textbaustein suchen"
        className="flex max-h-[min(520px,70vh)] w-full max-w-xl flex-col overflow-hidden oe-surface rounded-xl bg-popover text-popover-foreground"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <HugeiconsIcon icon={Search01Icon} className="size-4 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Textbaustein suchen …"
            role="combobox"
            aria-expanded="true"
            aria-controls="oe-search-results"
            className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div ref={listRef} id="oe-search-results" role="listbox" className="flex-1 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
              {templates.length === 0 ? "Noch keine Textbausteine synchronisiert." : "Keine Treffer."}
              <button
                type="button"
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => void sendMessage({ type: "openDashboard", path: "/dashboard" })}
              >
                Textbausteine verwalten
              </button>
            </div>
          ) : (
            results.map((template, index) => (
              <div key={template.id} data-index={index}>
                <TemplateRow
                  template={template}
                  active={index === active}
                  onHover={() => setActive(index)}
                  onSelect={() => select(template)}
                />
              </div>
            ))
          )}
        </div>
        <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> auswählen
          </span>
          <span className="flex items-center gap-1">
            <Kbd>Enter</Kbd> einfügen
          </span>
          <span className="flex items-center gap-1">
            <Kbd>Esc</Kbd> schließen
          </span>
        </div>
      </div>
    </div>
  )
}
