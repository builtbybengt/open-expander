import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons"

import type { SyncedTemplate } from "@workspace/core"
import { LogoIcon } from "@workspace/ui/components/logo"

import { sendMessage } from "@/lib/storage"

import { chooseTemplate, toggleSidebar } from "./controller"
import { TemplateRow, useTemplateSearch } from "./template-list"

/** A collapsible template list docked to the right edge of Gmail. */
export function GmailSidebar({ open, templates }: { open: boolean; templates: SyncedTemplate[] }) {
  const [query, setQuery] = useState("")
  const results = useTemplateSearch(templates, query)

  if (!open) {
    return (
      <button
        type="button"
        title="Open Expander"
        aria-label="Textbausteine öffnen"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => toggleSidebar(true)}
        className="pointer-events-auto fixed top-1/2 right-0 flex -translate-y-1/2 items-center rounded-l-md border border-r-0 border-border bg-background p-1.5 opacity-80 hover:opacity-100"
      >
        <LogoIcon className="size-5" />
      </button>
    )
  }

  return (
    <aside
      aria-label="Open Expander"
      className="pointer-events-auto fixed top-0 right-0 bottom-0 flex w-80 flex-col border-l border-border bg-background text-foreground shadow-2xl"
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <LogoIcon className="size-5" />
        <span className="text-sm font-medium">Textbausteine</span>
        <button
          type="button"
          aria-label="Schließen"
          onClick={() => toggleSidebar(false)}
          className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <HugeiconsIcon icon={Cancel01Icon} className="size-4" />
        </button>
      </div>
      <div className="flex items-center gap-2 border-b border-border px-3">
        <HugeiconsIcon icon={Search01Icon} className="size-4 text-muted-foreground" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Suchen …"
          className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <p className="px-3 pt-2 text-xs text-muted-foreground">Klicke in einen Entwurf und wähle dann einen Baustein.</p>
      <div className="flex-1 overflow-y-auto p-1.5">
        {results.map((template) => (
          <TemplateRow key={template.id} template={template} onSelect={() => chooseTemplate(template, undefined)} />
        ))}
        {results.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted-foreground">Keine Treffer.</p>}
      </div>
      <div className="border-t border-border px-3 py-2">
        <button
          type="button"
          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          onClick={() => void sendMessage({ type: "openDashboard", path: "/dashboard" })}
        >
          Verwalten
        </button>
      </div>
    </aside>
  )
}
