"use client"

import { useRef, useState } from "react"

import { useAction, useMutation, useQuery } from "convex/react"
import { toast } from "sonner"

import { PageLayout } from "@/components/page-layout"
import { errorMessage, formatBytes, formatDateTime } from "@/lib/format"
import { uploadFile } from "@/lib/upload"
import {
  DatabaseIcon,
  Delete02Icon,
  Download04Icon,
  RestoreBinIcon,
  Upload04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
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
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Skeleton } from "@workspace/ui/components/skeleton"

const KIND_LABEL = { auto: "Automatic", manual: "Manual", "pre-restore": "Before restore" } as const

export default function BackupsPage() {
  const backups = useQuery(api.backups.list)
  const createBackup = useAction(api.backups.create)
  const restoreBackup = useAction(api.backups.restore)
  const importFile = useAction(api.backups.importFile)
  const removeBackup = useMutation(api.backups.remove)
  const generateUploadUrl = useMutation(api.files.generateUploadUrl)
  const [busy, setBusy] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const run = async (key: string, task: () => Promise<unknown>, success: string) => {
    setBusy(key)
    try {
      await task()
      toast.success(success)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <PageLayout>
      <PageLayout.Header
        title="Backups"
        description="A backup runs every night when something has changed. The last 30 automatic backups are kept."
        actions={
          <>
            <Button variant="outline" disabled={busy !== null} onClick={() => fileRef.current?.click()}>
              <HugeiconsIcon icon={Upload04Icon} data-icon="inline-start" />
              Import
            </Button>
            <Button
              disabled={busy !== null}
              onClick={() => run("create", () => createBackup(), "Backup created")}
            >
              <HugeiconsIcon icon={DatabaseIcon} data-icon="inline-start" />
              {busy === "create" ? "Backing up…" : "Back up now"}
            </Button>
          </>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (!file) return
          void run(
            "import",
            async () => {
              const storageId = await uploadFile(await generateUploadUrl(), file)
              const { restored } = await importFile({ storageId })
              toast.message(`Imported ${restored} ${restored === 1 ? "template" : "templates"}`)
            },
            "Import complete"
          )
        }}
      />
      <PageLayout.Content>
        {backups === undefined ? (
          <Skeleton className="h-32" />
        ) : backups.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={DatabaseIcon} />
              </EmptyMedia>
              <EmptyTitle>No backups yet</EmptyTitle>
              <EmptyDescription>Create a backup now or wait for the nightly backup.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y rounded-lg border">
            {backups.map((backup) => (
              <li key={backup._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{formatDateTime(backup.createdAt)}</span>
                    <Badge variant="secondary">{KIND_LABEL[backup.kind]}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {backup.templateCount} templates · {backup.tagCount} Tags · {formatBytes(backup.size)}
                  </p>
                </div>
                {backup.url ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Download"
                    render={
                      <a
                        href={backup.url}
                        download={`open-expander-backup-${new Date(backup.createdAt).toISOString().slice(0, 10)}.json`}
                      />
                    }
                  >
                    <HugeiconsIcon icon={Download04Icon} />
                  </Button>
                ) : null}
                <AlertDialog>
                  <AlertDialogTrigger render={<Button variant="outline" size="sm" disabled={busy !== null} />}>
                    <HugeiconsIcon icon={RestoreBinIcon} data-icon="inline-start" />
                    Restore
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Restore this backup?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Your current templates move to the trash and are replaced by the state from{" "}
                        {formatDateTime(backup.createdAt)}. A safety backup is created first.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() =>
                          run(
                            backup._id,
                            () => restoreBackup({ id: backup._id as Id<"backups"> }),
                            "Backup restored"
                          )
                        }
                      >
                        Restore
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete backup"
                  disabled={busy !== null}
                  onClick={() => removeBackup({ id: backup._id })}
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
