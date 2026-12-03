"use client"

import { useMutation, useQuery } from "convex/react"
import { toast } from "sonner"

import { PageLayout } from "@/components/page-layout"
import { errorMessage, formatRelative } from "@/lib/format"
import { Delete02Icon, RestoreBinIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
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
import { Kbd } from "@workspace/ui/components/kbd"
import { Skeleton } from "@workspace/ui/components/skeleton"

export default function TrashPage() {
  const items = useQuery(api.templates.listTrash)
  const restore = useMutation(api.templates.restore)
  const destroy = useMutation(api.templates.deletePermanently)
  const emptyTrash = useMutation(api.templates.emptyTrash)

  return (
    <PageLayout>
      <PageLayout.Header
        title="Trash"
        description="Deleted templates stay here for 30 days and can be restored."
        actions={
          items && items.length > 0 ? (
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="destructive" />}>Empty trash</AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Empty the trash?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {items.length} {items.length === 1 ? "template" : "templates"} will be deleted permanently. Backups are kept.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => emptyTrash()}>
                    Delete permanently
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null
        }
      />
      <PageLayout.Content>
        {items === undefined ? (
          <Skeleton className="h-32" />
        ) : items.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={Delete02Icon} />
              </EmptyMedia>
              <EmptyTitle>Trash is empty</EmptyTitle>
              <EmptyDescription>Deleted templates show up here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y rounded-lg border">
            {items.map((item) => (
              <li key={item._id} className="flex items-center gap-4 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{item.title}</span>
                    {item.shortcut ? <Kbd className="font-mono">{item.shortcut}</Kbd> : null}
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{item.preview}</p>
                </div>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                  deleted {formatRelative(item.deletedAt)} · purged {formatRelative(item.purgeAt)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      const { shortcutCleared } = await restore({ id: item._id })
                      toast.success(
                        shortcutCleared
                          ? "Restored. Its shortcut was already taken, so it was removed."
                          : "Restored"
                      )
                    } catch (error) {
                      toast.error(errorMessage(error))
                    }
                  }}
                >
                  <HugeiconsIcon icon={RestoreBinIcon} data-icon="inline-start" />
                  Restore
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete permanently"
                  onClick={() => destroy({ id: item._id })}
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </PageLayout.Content>
    </PageLayout>
  )
}
