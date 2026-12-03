import { useEffect, useMemo, useRef, useState } from "react"
import DOMPurify from "dompurify"

import { planInsertion, type FormValue } from "@workspace/core"
import { Button } from "@workspace/ui/components/button"
import { Kbd } from "@workspace/ui/components/kbd"
import {
  TemplateForm,
  initialFormValues,
  missingRequired,
  type FormValues,
} from "@workspace/ui/components/template-form"

import { cancelForm, finishInsertion, type FormRequest } from "./controller"

/** Fill the template's form fields, with a live preview, before inserting. */
export function FormDialog({ request, portalContainer }: { request: FormRequest; portalContainer: HTMLElement }) {
  const { template, fields, context, saved, adapter } = request
  const [values, setValues] = useState<FormValues>(() => initialFormValues(fields))
  const [showErrors, setShowErrors] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)

  const plan = useMemo(() => planInsertion(template, { ...context, form: values }), [template, context, values])
  const previewHtml = useMemo(() => String(DOMPurify.sanitize(plan.html)), [plan.html])

  useEffect(() => {
    const focusable = dialogRef.current?.querySelector<HTMLElement>("input, textarea, button[role='combobox']")
    focusable?.focus()
  }, [])

  const submit = () => {
    if (missingRequired(fields, values).length) {
      setShowErrors(true)
      return
    }
    void finishInsertion(template, context, values, saved, adapter)
  }

  const onChange = (name: string, value: FormValue) => setValues((current) => ({ ...current, [name]: value }))

  const actions = [
    plan.subject && `Betreff: ${plan.subject}`,
    plan.to.length > 0 && `An: ${plan.to.join(", ")}`,
    plan.cc.length > 0 && `CC: ${plan.cc.join(", ")}`,
    plan.bcc.length > 0 && `BCC: ${plan.bcc.join(", ")}`,
    plan.fromAlias && `Von: ${plan.fromAlias}`,
    plan.attachments.length > 0 && `${plan.attachments.length} Anhang/Anhänge`,
  ].filter(Boolean) as string[]

  return (
    <div
      className="pointer-events-auto fixed inset-0 flex items-center justify-center oe-backdrop p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) cancelForm()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="oe-form-title"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault()
            cancelForm()
          }
        }}
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden oe-surface rounded-xl bg-popover text-popover-foreground"
      >
        <div className="border-b border-border px-4 py-3">
          <h2 id="oe-form-title" className="text-sm font-medium">
            {template.title || "Textbaustein"}
          </h2>
          <p className="text-xs text-muted-foreground">Felder ausfüllen – die Vorschau aktualisiert sich live.</p>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-2">
          <div className="min-h-0 overflow-y-auto p-4">
            <TemplateForm
              fields={fields}
              values={values}
              onChange={onChange}
              onSubmit={submit}
              showErrors={showErrors}
              portalContainer={portalContainer}
            />
          </div>
          <div className="flex min-h-0 flex-col gap-2 overflow-y-auto border-t border-border bg-muted/40 p-4 md:border-t-0 md:border-l">
            <span className="text-xs font-medium text-muted-foreground">Vorschau</span>
            {actions.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                {actions.map((action) => (
                  <li key={action} className="truncate">
                    {action}
                  </li>
                ))}
              </ul>
            )}
            <div
              className="oe-preview rounded-md border border-border bg-background p-3 text-sm"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
            {plan.errors.length > 0 && (
              <ul className="text-xs text-destructive">
                {plan.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
          <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
            <Kbd>Enter</Kbd> einfügen · <Kbd>Strg/⌘</Kbd>+<Kbd>Enter</Kbd> im Textfeld · <Kbd>Esc</Kbd> abbrechen
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={cancelForm}>
              Abbrechen
            </Button>
            <Button onClick={submit}>Einfügen</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
