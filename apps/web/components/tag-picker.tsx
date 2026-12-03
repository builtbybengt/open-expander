"use client"

import { useState } from "react"

import { useMutation, useQuery } from "convex/react"

import { Add01Icon, Tag01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { TAG_COLORS, type TagColor } from "@workspace/core"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover"
import { TagBadge, TagDot } from "@workspace/ui/components/tag-badge"

export function TagPicker({
  value,
  onChange,
  disabled,
}: {
  value: Id<"tags">[]
  onChange: (tagIds: Id<"tags">[]) => void
  disabled?: boolean
}) {
  const tags = useQuery(api.tags.list) ?? []
  const createTag = useMutation(api.tags.create)
  const [name, setName] = useState("")
  const selected = tags.filter((tag) => value.includes(tag._id))

  const toggle = (id: Id<"tags">, checked: boolean) =>
    onChange(checked ? [...value, id] : value.filter((tagId) => tagId !== id))

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {selected.map((tag) => (
        <TagBadge key={tag._id} name={tag.name} color={tag.color} />
      ))}
      {!disabled ? (
        <Popover>
          <PopoverTrigger render={<Button type="button" variant="ghost" size="xs" />}>
            <HugeiconsIcon icon={Tag01Icon} data-icon="inline-start" />
            {selected.length ? "Tags" : "Add tag"}
          </PopoverTrigger>
          <PopoverContent className="w-60" align="start">
            {tags.length > 0 ? (
              <ul className="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
                {tags.map((tag) => (
                  <li key={tag._id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-accent">
                      <Checkbox
                        checked={value.includes(tag._id)}
                        onCheckedChange={(checked) => toggle(tag._id, Boolean(checked))}
                      />
                      <TagDot color={tag.color} />
                      <span className="truncate">{tag.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No tags yet.</p>
            )}
            <form
              className="flex gap-1.5 border-t pt-2.5"
              onSubmit={async (event) => {
                event.preventDefault()
                if (!name.trim()) return
                const color: TagColor = TAG_COLORS[(tags.length + 1) % TAG_COLORS.length]!
                const id = await createTag({ name, color })
                if (!value.includes(id)) onChange([...value, id])
                setName("")
              }}
            >
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="New tag"
                aria-label="New tag"
                className="h-7"
              />
              <Button type="submit" size="icon-sm" variant="outline" aria-label="Create tag">
                <HugeiconsIcon icon={Add01Icon} />
              </Button>
            </form>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  )
}
