"use client"

import { useState } from "react"

import { useMutation, useQuery } from "convex/react"
import Link from "next/link"
import { toast } from "sonner"

import { PageLayout } from "@/components/page-layout"
import { errorMessage } from "@/lib/format"
import { Add01Icon, Delete02Icon, Tag01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Doc } from "@workspace/backend/convex/_generated/dataModel"
import { TAG_COLORS, TAG_COLOR_LABELS, type TagColor } from "@workspace/core"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Input } from "@workspace/ui/components/input"
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { TagBadge, TagDot } from "@workspace/ui/components/tag-badge"
import { cn } from "@workspace/ui/lib/utils"

function ColorPicker({ value, onChange }: { value: TagColor; onChange: (color: TagColor) => void }) {
  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Color: ${TAG_COLOR_LABELS[value]}`} />}
      >
        <TagDot color={value} className="size-3" />
      </PopoverTrigger>
      <PopoverContent className="w-auto">
        <div className="grid grid-cols-5 gap-1">
          {TAG_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => onChange(color)}
              aria-label={TAG_COLOR_LABELS[color]}
              className={cn(
                "flex size-7 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                value === color && "bg-accent"
              )}
            >
              <TagDot color={color} className="size-3.5" />
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function TagRow({ tag, count }: { tag: Doc<"tags">; count: number }) {
  const update = useMutation(api.tags.update)
  const remove = useMutation(api.tags.remove)
  const [name, setName] = useState(tag.name)

  return (
    <li className="flex items-center gap-2 px-3 py-2">
      <ColorPicker value={tag.color} onChange={(color) => update({ id: tag._id, color })} />
      <Input
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => name.trim() && name !== tag.name && update({ id: tag._id, name })}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
        aria-label="Tag name"
        className="h-8 max-w-xs border-transparent bg-transparent shadow-none hover:border-input"
      />
      <Link href={`/dashboard?tag=${tag._id}`} className="ml-auto text-sm text-muted-foreground hover:text-foreground">
        {count} {count === 1 ? "template" : "templates"}
      </Link>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Delete ${tag.name}`} />}>
          <HugeiconsIcon icon={Delete02Icon} />
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete tag “{tag.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The tag will be removed from {count} {count === 1 ? "template" : "templates"}. The templates themselves stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => remove({ id: tag._id })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  )
}

export default function TagsPage() {
  const tags = useQuery(api.tags.list)
  const templates = useQuery(api.templates.list)
  const create = useMutation(api.tags.create)
  const [name, setName] = useState("")
  const [color, setColor] = useState<TagColor>("blue")

  const counts = new Map<string, number>()
  for (const template of templates ?? []) {
    for (const tag of template.tags) counts.set(tag._id, (counts.get(tag._id) ?? 0) + 1)
  }

  return (
    <PageLayout>
      <PageLayout.Header title="Tags" description="Colored tags organize your templates and make them easy to find in search." />
      <PageLayout.Content className="space-y-4">
        <form
          className="flex items-center gap-2"
          onSubmit={async (event) => {
            event.preventDefault()
            try {
              await create({ name, color })
              setName("")
            } catch (error) {
              toast.error(errorMessage(error))
            }
          }}
        >
          <ColorPicker value={color} onChange={setColor} />
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="New tag, e.g. Sales"
            aria-label="New tag name"
            className="max-w-xs"
          />
          <Button type="submit" disabled={!name.trim()}>
            <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
            Create
          </Button>
          {name.trim() ? <TagBadge name={name} color={color} className="ml-2" /> : null}
        </form>

        {tags === undefined ? (
          <Skeleton className="h-32" />
        ) : tags.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={Tag01Icon} />
              </EmptyMedia>
              <EmptyTitle>No tags yet</EmptyTitle>
              <EmptyDescription>Create your first tag above.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y rounded-lg border">
            {tags.map((tag) => (
              <TagRow key={tag._id} tag={tag} count={counts.get(tag._id) ?? 0} />
            ))}
          </ul>
        )}
      </PageLayout.Content>
    </PageLayout>
  )
}
