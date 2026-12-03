"use client"

import { useRef, useState } from "react"

import { useMutation } from "convex/react"
import { toast } from "sonner"

import { InsertMenu } from "@/components/editor/insert-menu"
import { errorMessage, formatBytes } from "@/lib/format"
import { uploadFile } from "@/lib/upload"
import { Attachment01Icon, Cancel01Icon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"

export interface ActionValues {
  subject: string
  to: string
  cc: string
  bcc: string
  fromAlias: string
}

export interface Attachment {
  storageId: Id<"_storage">
  name: string
  type: string
  size: number
  url?: string
}

const FIELDS: { key: keyof ActionValues; label: string; placeholder: string; description?: string }[] = [
  {
    key: "subject",
    label: "Set subject",
    placeholder: "Quote for {{form.customer}}",
    description: "In replies, only when the subject field is visible.",
  },
  { key: "to", label: "To", placeholder: "customer@company.com, {{form.email}}" },
  { key: "cc", label: "CC", placeholder: "team@company.com" },
  { key: "bcc", label: "BCC", placeholder: "archive@company.com" },
  {
    key: "fromAlias",
    label: "Sender alias",
    placeholder: "support@company.com",
    description: "Switches to this sender address in Gmail.",
  },
]

export function TemplateActions({
  values,
  onChange,
  attachments,
  onAttachmentsChange,
  disabled,
}: {
  values: ActionValues
  onChange: (key: keyof ActionValues, value: string) => void
  attachments: Attachment[]
  onAttachmentsChange: (attachments: Attachment[]) => void
  disabled?: boolean
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const inputRefs = useRef<Partial<Record<keyof ActionValues, HTMLInputElement | null>>>({})
  const [uploading, setUploading] = useState(false)
  const generateUploadUrl = useMutation(api.files.generateUploadUrl)
  const confirmUpload = useMutation(api.files.confirmUpload)

  const insertAtCursor = (key: keyof ActionValues, snippet: string) => {
    const input = inputRefs.current[key]
    const current = values[key]
    const start = input?.selectionStart ?? current.length
    const end = input?.selectionEnd ?? current.length
    onChange(key, current.slice(0, start) + snippet + current.slice(end))
    requestAnimationFrame(() => {
      input?.focus()
      input?.setSelectionRange(start + snippet.length, start + snippet.length)
    })
  }

  const handleFiles = async (files: File[]) => {
    setUploading(true)
    const next = [...attachments]
    try {
      for (const file of files) {
        const storageId = await uploadFile(await generateUploadUrl(), file)
        const { url, size, contentType } = await confirmUpload({ storageId, kind: "attachment" })
        next.push({ storageId, name: file.name, type: contentType, size, url })
      }
      onAttachmentsChange(next)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setUploading(false)
    }
  }

  return (
    <FieldGroup className="gap-4">
      <p className="text-sm text-muted-foreground">
        These actions run when you insert the template in Gmail or Outlook. Form values and variables work here
        too.
      </p>
      {FIELDS.map((field) => (
        <Field key={field.key}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`action-${field.key}`}>{field.label}</FieldLabel>
            {!disabled ? (
              <InsertMenu
                label="Variable"
                groups={["recipient", "sender", "context", "helpers", "forms"]}
                onInsert={(snippet) => insertAtCursor(field.key, snippet)}
              />
            ) : null}
          </div>
          <Input
            id={`action-${field.key}`}
            ref={(element) => {
              inputRefs.current[field.key] = element
            }}
            value={values[field.key]}
            placeholder={field.placeholder}
            disabled={disabled}
            onChange={(event) => onChange(field.key, event.target.value)}
            className="font-mono text-xs"
          />
          {field.description ? <FieldDescription>{field.description}</FieldDescription> : null}
        </Field>
      ))}

      <Field>
        <FieldLabel>Attachments</FieldLabel>
        {attachments.length > 0 ? (
          <ul className="divide-y rounded-lg border">
            {attachments.map((attachment) => (
              <li key={attachment.storageId} className="flex items-center gap-2 px-3 py-2 text-sm">
                <HugeiconsIcon icon={Attachment01Icon} className="size-4 shrink-0 text-muted-foreground" />
                {attachment.url ? (
                  <a href={attachment.url} target="_blank" rel="noreferrer" className="truncate hover:underline">
                    {attachment.name}
                  </a>
                ) : (
                  <span className="truncate">{attachment.name}</span>
                )}
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">{formatBytes(attachment.size)}</span>
                {!disabled ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${attachment.name}`}
                    onClick={() =>
                      onAttachmentsChange(attachments.filter((item) => item.storageId !== attachment.storageId))
                    }
                  >
                    <HugeiconsIcon icon={Cancel01Icon} />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {!disabled ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <HugeiconsIcon icon={Upload04Icon} data-icon="inline-start" />
              {uploading ? "Uploading…" : "Attach file"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                const files = [...(event.target.files ?? [])]
                event.target.value = ""
                if (files.length) void handleFiles(files)
              }}
            />
          </>
        ) : null}
        <FieldDescription>Up to 25 MB per file. Attached automatically in Gmail and Outlook.</FieldDescription>
      </Field>
    </FieldGroup>
  )
}
