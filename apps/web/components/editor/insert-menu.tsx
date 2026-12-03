"use client"

import { Add01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { CATALOG } from "@workspace/core"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

/** Menu of variables, helpers and form fields from the shared catalog. */
export function InsertMenu({
  onInsert,
  groups,
  label = "Insert",
}: {
  onInsert: (snippet: string) => void
  /** Restrict to some catalog groups (e.g. for single-line fields). */
  groups?: string[]
  label?: string
}) {
  const catalog = groups ? CATALOG.filter((group) => groups.includes(group.id)) : CATALOG
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" />}>
        <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {catalog.map((group) => (
          <DropdownMenuSub key={group.id}>
            <DropdownMenuSubTrigger>{group.label}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-72">
              {group.items.map((item) => (
                <DropdownMenuItem
                  key={item.snippet}
                  onClick={() => onInsert(item.snippet)}
                  className="flex-col items-start gap-0.5"
                >
                  <span>{item.label}</span>
                  <span className="max-w-full truncate font-mono text-xs opacity-60">
                    {item.description ?? item.snippet}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
