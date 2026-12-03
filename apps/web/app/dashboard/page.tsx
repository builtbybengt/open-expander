"use client"

import { Suspense, useMemo, useState } from "react"

import { useMutation, useQuery } from "convex/react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { PageLayout } from "@/components/page-layout"
import { errorMessage, formatRelative } from "@/lib/format"
import {
  Add01Icon,
  Attachment01Icon,
  Copy01Icon,
  Delete02Icon,
  Mail01Icon,
  MoreHorizontalIcon,
  Note01Icon,
  Search01Icon,
  Share08Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { searchTemplates } from "@workspace/core"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Input } from "@workspace/ui/components/input"
import { Kbd } from "@workspace/ui/components/kbd"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { TagBadge } from "@workspace/ui/components/tag-badge"
import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip"

type Sort = "updated" | "used" | "title"

export default function TemplatesPage() {
  return (
    <Suspense fallback={null}>
      <TemplatesView />
    </Suspense>
  )
}

function TemplatesView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tagId = searchParams.get("tag")
  const templates = useQuery(api.templates.list)
  const tags = useQuery(api.tags.list)
  const create = useMutation(api.templates.create)
  const duplicate = useMutation(api.templates.duplicate)
  const moveToTrash = useMutation(api.templates.moveToTrash)
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState<Sort>("updated")

  const activeTag = tags?.find((tag) => tag._id === tagId)

  const visible = useMemo(() => {
    if (!templates) return []
    const filtered = tagId ? templates.filter((t) => t.tags.some((tag) => tag._id === tagId)) : templates
    const searched = query
      ? searchTemplates(
          filtered.map((item) => ({
            item,
            title: item.title,
            shortcut: item.shortcut,
            text: item.searchText,
            tags: item.tags.map((tag) => tag.name),
          })),
          query
        ).map((entry) => entry.item)
      : [...filtered]
    if (query) return searched
    return searched.sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title, "en")
      if (sort === "used") return (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0)
      return b.updatedAt - a.updatedAt
    })
  }, [templates, tagId, query, sort])

  const handleCreate = async () => {
    try {
      const id = await create({ tagIds: tagId ? [tagId as Id<"tags">] : [] })
      router.push(`/dashboard/templates/${id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <PageLayout>
      <PageLayout.Header
        title={activeTag ? `Tag: ${activeTag.name}` : "Templates"}
        description="Type a shortcut and press Tab, or search with Ctrl + Space."
        actions={
          <Button onClick={handleCreate}>
            <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
            New template
          </Button>
        }
      />
      <PageLayout.Content className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <HugeiconsIcon
              icon={Search01Icon}
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, shortcut or content…"
              className="pl-8"
              aria-label="Search templates"
            />
          </div>
          <ToggleGroup
            value={[sort]}
            onValueChange={(value) => value[0] && setSort(value[0] as Sort)}
            variant="outline"
            size="sm"
            aria-label="Sort"
          >
            <ToggleGroupItem value="updated">Updated</ToggleGroupItem>
            <ToggleGroupItem value="used">Used</ToggleGroupItem>
            <ToggleGroupItem value="title">A–Z</ToggleGroupItem>
          </ToggleGroup>
        </div>

        {templates === undefined ? (
          <div className="divide-y rounded-lg border">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 p-4">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-5 w-16" />
                <Skeleton className="ml-auto h-4 w-20" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={Note01Icon} />
              </EmptyMedia>
              <EmptyTitle>{templates.length === 0 ? "No templates yet" : "Nothing found"}</EmptyTitle>
              <EmptyDescription>
                {templates.length === 0
                  ? "Create your first template and give it a shortcut like /hi."
                  : "Try a different search or tag."}
              </EmptyDescription>
            </EmptyHeader>
            {templates.length === 0 ? (
              <EmptyContent>
                <Button onClick={handleCreate}>
                  <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
                  Create template
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <ul className="divide-y rounded-lg border">
            {visible.map((template) => (
              <li key={template._id} className="group relative flex items-center gap-4 px-4 py-3 hover:bg-accent/50">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => router.push(`/dashboard/templates/${template._id}`)}
                      className="truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:underline"
                    >
                      {template.title}
                    </button>
                    {template.shortcut ? <Kbd className="font-mono">{template.shortcut}</Kbd> : null}
                    {template.access !== "owner" ? (
                      <Badge variant="secondary">
                        {template.access === "edit" ? "Can edit" : "Can view"} · {template.ownerName}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{template.preview || "Empty"}</p>
                </div>

                <div className="hidden shrink-0 items-center gap-1 md:flex">
                  {template.tags.map((tag) => (
                    <TagBadge key={tag._id} name={tag.name} color={tag.color} />
                  ))}
                </div>

                <div className="hidden shrink-0 items-center gap-2 text-muted-foreground sm:flex">
                  {template.hasActions ? <Indicator icon={Mail01Icon} label="Sets subject or recipients" /> : null}
                  {template.attachmentCount > 0 ? (
                    <Indicator icon={Attachment01Icon} label={`${template.attachmentCount} attachment${template.attachmentCount === 1 ? "" : "s"}`} />
                  ) : null}
                  {template.shareCount > 0 ? (
                    <Indicator icon={Share08Icon} label={`Shared ${template.shareCount} time${template.shareCount === 1 ? "" : "s"}`} />
                  ) : null}
                </div>

                <span className="hidden w-28 shrink-0 text-right text-xs text-muted-foreground lg:block">
                  {sort === "used" ? formatRelative(template.lastUsedAt) : formatRelative(template.updatedAt)}
                </span>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="ghost" size="icon-sm" className="relative z-10" aria-label="Actions" />}
                  >
                    <HugeiconsIcon icon={MoreHorizontalIcon} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem
                      onClick={async () => {
                        const id = await duplicate({ id: template._id })
                        router.push(`/dashboard/templates/${id}`)
                      }}
                    >
                      <HugeiconsIcon icon={Copy01Icon} />
                      Duplicate
                    </DropdownMenuItem>
                    {template.access === "owner" ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={async () => {
                            await moveToTrash({ id: template._id })
                            toast("Moved to trash", {
                              action: { label: "Open trash", onClick: () => router.push("/dashboard/trash") },
                            })
                          }}
                        >
                          <HugeiconsIcon icon={Delete02Icon} />
                          Move to trash
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </PageLayout.Content>
    </PageLayout>
  )
}

function Indicator({ icon, label }: { icon: typeof Mail01Icon; label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="relative z-10 inline-flex" aria-label={label} />}>
        <HugeiconsIcon icon={icon} className="size-4" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
