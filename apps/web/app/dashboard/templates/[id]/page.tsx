"use client"

import { use, useCallback, useEffect, useRef, useState } from "react"

import { useMutation, useQuery } from "convex/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { RichTextEditor } from "@/components/editor/rich-text-editor"
import { PageLayout } from "@/components/page-layout"
import { ShareDialog } from "@/components/share-dialog"
import { TagPicker } from "@/components/tag-picker"
import { TemplateActions, type ActionValues, type Attachment } from "@/components/template-actions"
import { TemplatePreview } from "@/components/template-preview"
import { errorMessage } from "@/lib/format"
import {
  ArrowLeft01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Delete02Icon,
  KeyboardIcon,
  MoreHorizontalIcon,
  Note01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { normalizeShortcut } from "@workspace/core"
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
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Input } from "@workspace/ui/components/input"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"

interface Draft extends ActionValues {
  title: string
  shortcut: string
  body: string
  tagIds: Id<"tags">[]
  attachments: Attachment[]
}

type SaveState = "saved" | "dirty" | "saving" | "error"

const SAVE_DELAY_MS = 700

export default function TemplateEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const templateId = id as Id<"templates">
  const router = useRouter()
  const template = useQuery(api.templates.get, { id: templateId })
  const update = useMutation(api.templates.update)
  const duplicate = useMutation(api.templates.duplicate)
  const moveToTrash = useMutation(api.templates.moveToTrash)

  const [draft, setDraft] = useState<Draft | null>(null)
  const [saveState, setSaveState] = useState<SaveState>("saved")
  const savedRef = useRef<Draft | null>(null)
  const draftRef = useRef<Draft | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Load the server version once per template.
  useEffect(() => {
    if (!template || savedRef.current) return
    const initial: Draft = {
      title: template.title,
      shortcut: template.shortcut,
      body: template.body,
      subject: template.subject ?? "",
      to: template.to ?? "",
      cc: template.cc ?? "",
      bcc: template.bcc ?? "",
      fromAlias: template.fromAlias ?? "",
      tagIds: template.tagIds,
      attachments: template.attachments,
    }
    savedRef.current = initial
    draftRef.current = initial
    setDraft(initial)
  }, [template])

  const save = useCallback(
    async (next: Draft) => {
      const saved = savedRef.current
      if (!saved) return
      const patch: Record<string, unknown> = {}
      for (const key of ["title", "shortcut", "body", "subject", "to", "cc", "bcc", "fromAlias"] as const) {
        if (next[key] !== saved[key]) patch[key] = next[key]
      }
      if (next.tagIds.join() !== saved.tagIds.join()) patch.tagIds = next.tagIds
      if (next.attachments.map((a) => a.storageId).join() !== saved.attachments.map((a) => a.storageId).join()) {
        patch.attachments = next.attachments.map(({ storageId, name, type, size }) => ({ storageId, name, type, size }))
      }
      if (Object.keys(patch).length === 0) {
        setSaveState("saved")
        return
      }
      setSaveState("saving")
      try {
        await update({ id: templateId, ...patch })
        savedRef.current = next
        setSaveState("saved")
      } catch (error) {
        setSaveState("error")
        toast.error(errorMessage(error))
      }
    },
    [templateId, update]
  )

  const change = useCallback(
    (patch: Partial<Draft>) => {
      const previous = draftRef.current
      if (!previous) return
      const next = { ...previous, ...patch }
      draftRef.current = next
      setDraft(next)
      setSaveState("dirty")
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        void save(next)
      }, SAVE_DELAY_MS)
    },
    [save]
  )

  // Flush pending changes when leaving the page.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (timerRef.current) event.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [])

  const onBodyChange = useCallback((body: string) => change({ body }), [change])

  if (template === null) {
    return (
      <PageLayout>
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={Note01Icon} />
            </EmptyMedia>
            <EmptyTitle>Template not found</EmptyTitle>
            <EmptyDescription>
              It was deleted or isn’t shared with you. <Link href="/dashboard">Back to templates</Link>
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </PageLayout>
    )
  }

  if (!template || !draft) {
    return (
      <PageLayout className="max-w-7xl space-y-4">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-6 w-48" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </PageLayout>
    )
  }

  const canEdit = template.access !== "view"
  const isOwner = template.access === "owner"
  const inTrash = template.deletedAt !== undefined

  return (
    <PageLayout className="max-w-7xl">
      <h1 className="sr-only">{draft.title || "Template"}</h1>
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon-sm" render={<Link href="/dashboard" />} aria-label="Back">
            <HugeiconsIcon icon={ArrowLeft01Icon} />
          </Button>
          <Input
            value={draft.title}
            onChange={(event) => change({ title: event.target.value })}
            disabled={!canEdit || inTrash}
            aria-label="Title"
            placeholder="Template title"
            className="h-10 flex-1 border-transparent bg-transparent px-2 text-2xl font-bold shadow-none hover:border-input focus-visible:border-ring md:text-2xl dark:bg-transparent"
          />
          <SaveIndicator state={saveState} />
          {isOwner && !inTrash ? <ShareDialog templateId={templateId} /> : null}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More actions" />}>
              <HugeiconsIcon icon={MoreHorizontalIcon} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem
                onClick={async () => router.push(`/dashboard/templates/${await duplicate({ id: templateId })}`)}
              >
                <HugeiconsIcon icon={Copy01Icon} />
                Duplicate
              </DropdownMenuItem>
              {isOwner && !inTrash ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={async () => {
                      await moveToTrash({ id: templateId })
                      toast("Moved to trash")
                      router.push("/dashboard")
                    }}
                  >
                    <HugeiconsIcon icon={Delete02Icon} />
                    Move to trash
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex flex-wrap items-center gap-3 pl-10">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <HugeiconsIcon icon={KeyboardIcon} className="size-4" />
            <span className="sr-only">Shortcut</span>
            <Input
              value={draft.shortcut}
              onChange={(event) => change({ shortcut: normalizeShortcut(event.target.value) })}
              disabled={!canEdit || inTrash}
              placeholder="/shortcut"
              aria-label="Shortcut"
              className="h-7 w-36 font-mono text-xs"
            />
          </label>
          <TagPicker
            value={draft.tagIds}
            onChange={(tagIds) => change({ tagIds })}
            disabled={!isOwner || inTrash}
          />
          {!isOwner ? (
            <Badge variant="secondary">
              {template.access === "edit" ? "Can edit" : "View only"} · shared by {template.ownerName}
            </Badge>
          ) : null}
          {inTrash ? <Badge variant="destructive">In trash</Badge> : null}
        </div>
      </header>

      <PageLayout.Content className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <RichTextEditor
          value={draft.body}
          onChange={onBodyChange}
          editable={canEdit && !inTrash}
          className="min-h-[28rem]"
        />

        <Tabs defaultValue="preview" className="min-w-0">
          <TabsList className="w-full">
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="actions">Actions</TabsTrigger>
          </TabsList>
          <TabsContent value="preview" className="pt-3">
            <TemplatePreview template={draft} />
          </TabsContent>
          <TabsContent value="actions" className="pt-3">
            <TemplateActions
              values={draft}
              onChange={(key, value) => change({ [key]: value })}
              attachments={draft.attachments}
              onAttachmentsChange={(attachments) => change({ attachments })}
              disabled={!canEdit || inTrash}
            />
          </TabsContent>
        </Tabs>
      </PageLayout.Content>
    </PageLayout>
  )
}

function SaveIndicator({ state }: { state: SaveState }) {
  const label =
    state === "saving" ? "Saving…" : state === "dirty" ? "Unsaved" : state === "error" ? "Error" : "Saved"
  return (
    <span
      role="status"
      className="hidden items-center gap-1 text-xs text-muted-foreground data-[state=error]:text-destructive sm:flex"
      data-state={state}
    >
      {state === "saved" ? <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3.5" /> : null}
      {label}
    </span>
  )
}
