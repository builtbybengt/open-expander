"use client"

import { useEffect, useMemo, useState } from "react"

import { useUser } from "@clerk/nextjs"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { analyzeTemplate, planInsertion, renderTemplate, type RenderContext } from "@workspace/core"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  TemplateForm,
  initialFormValues,
  type FormValues,
} from "@workspace/ui/components/template-form"

interface PreviewTemplate {
  body: string
  subject?: string
  to?: string
  cc?: string
  bcc?: string
  fromAlias?: string
}

/** Wraps rendered HTML for a sandboxed iframe (no scripts run). */
function previewDocument(html: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    :root { color-scheme: light dark; }
    body { margin: 0; padding: 12px; font: 14px/1.6 system-ui, sans-serif; color: CanvasText; background: Canvas; }
    img { max-width: 100%; height: auto; }
    table { border-collapse: collapse; } td, th { border: 1px solid #8884; padding: 4px 8px; }
    p { margin: 0 0 0.5em; } mark { background: #f9ab0055; }
  </style></head><body>${html}</body></html>`
}

export function TemplatePreview({ template }: { template: PreviewTemplate }) {
  const { user } = useUser()
  const [sample, setSample] = useState({
    toName: "Anna Smith",
    toEmail: "anna.smith@example.com",
    subject: "Your inquiry",
  })
  const [values, setValues] = useState<FormValues>({})

  const baseContext: RenderContext = useMemo(
    () => ({
      page: {
        to: [{ name: sample.toName, email: sample.toEmail }],
        from: { name: user?.fullName ?? "", email: user?.primaryEmailAddress?.emailAddress ?? "" },
        subject: sample.subject,
        url: "https://mail.google.com/",
        title: "Inbox",
      },
      account: {
        name: user?.fullName ?? "",
        email: user?.primaryEmailAddress?.emailAddress ?? "",
      },
    }),
    [sample, user]
  )

  const analysis = useMemo(
    () => analyzeTemplate(template, { ...baseContext, form: values }),
    [template, baseContext, values]
  )

  // Keep values for fields that still exist, add defaults for new ones.
  useEffect(() => {
    setValues((previous) => {
      const next = initialFormValues(analysis.fields, previous)
      const same =
        Object.keys(next).length === Object.keys(previous).length &&
        Object.entries(next).every(([key, value]) => previous[key] === value)
      return same ? previous : next
    })
  }, [analysis.fields])

  const plan = useMemo(() => planInsertion(template, { ...baseContext, form: values }), [template, baseContext, values])
  const highlighted = useMemo(
    () => renderTemplate(template.body, { ...baseContext, form: values }, { highlightErrors: true }).html,
    [template.body, baseContext, values]
  )

  return (
    <div className="flex flex-col gap-4">
      <Collapsible>
        <CollapsibleTrigger className="text-sm font-medium text-muted-foreground hover:text-foreground">
          Sample data for the preview ▾
        </CollapsibleTrigger>
        <CollapsibleContent>
          <FieldGroup className="gap-3 pt-3">
            <Field>
              <FieldLabel htmlFor="sample-name">Recipient</FieldLabel>
              <Input
                id="sample-name"
                value={sample.toName}
                onChange={(event) => setSample({ ...sample, toName: event.target.value })}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="sample-email">Email</FieldLabel>
              <Input
                id="sample-email"
                value={sample.toEmail}
                onChange={(event) => setSample({ ...sample, toEmail: event.target.value })}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="sample-subject">Current subject</FieldLabel>
              <Input
                id="sample-subject"
                value={sample.subject}
                onChange={(event) => setSample({ ...sample, subject: event.target.value })}
              />
            </Field>
          </FieldGroup>
        </CollapsibleContent>
      </Collapsible>

      {analysis.fields.length > 0 ? (
        <div className="rounded-lg border p-3">
          <p className="pb-3 text-sm font-medium">Form</p>
          <TemplateForm
            fields={analysis.fields}
            values={values}
            onChange={(name, value) => setValues((previous) => ({ ...previous, [name]: value }))}
          />
        </div>
      ) : null}

      {plan.subject || plan.to.length || plan.cc.length || plan.bcc.length || plan.fromAlias ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg border p-3 text-sm">
          {plan.fromAlias ? <PreviewRow label="From" value={plan.fromAlias} /> : null}
          {plan.to.length ? <PreviewRow label="To" value={plan.to.join(", ")} /> : null}
          {plan.cc.length ? <PreviewRow label="CC" value={plan.cc.join(", ")} /> : null}
          {plan.bcc.length ? <PreviewRow label="BCC" value={plan.bcc.join(", ")} /> : null}
          {plan.subject ? <PreviewRow label="Subject" value={plan.subject} /> : null}
        </dl>
      ) : null}

      <iframe
        title="Preview"
        sandbox=""
        srcDoc={previewDocument(highlighted)}
        className="min-h-64 w-full rounded-lg border bg-background"
      />

      {plan.errors.length > 0 ? (
        <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0" />
          <ul className="space-y-1">
            {plan.errors.map((error) => (
              <li key={error} className="font-mono text-xs">
                {error}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate">{value}</dd>
    </>
  )
}
