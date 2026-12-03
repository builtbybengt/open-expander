"use client"

import type { FormField, FormValue } from "@workspace/core"

import { Checkbox } from "@workspace/ui/components/checkbox"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Textarea } from "@workspace/ui/components/textarea"
import { cn } from "@workspace/ui/lib/utils"

export type FormValues = Record<string, FormValue>

/** Initial values for a set of fields (defaults, then today for dates). */
export function initialFormValues(fields: FormField[], previous: FormValues = {}): FormValues {
  const values: FormValues = {}
  for (const field of fields) {
    if (previous[field.name] !== undefined) {
      values[field.name] = previous[field.name]!
    } else if (field.defaultValue !== undefined) {
      values[field.name] = field.defaultValue
    } else if (field.type === "checkbox") {
      values[field.name] = false
    } else if (field.type === "select") {
      values[field.name] = field.options?.[0]?.value ?? ""
    } else {
      values[field.name] = ""
    }
  }
  return values
}

/** Names of required fields that are still empty. */
export function missingRequired(fields: FormField[], values: FormValues): string[] {
  return fields
    .filter((field) => field.required && field.type !== "checkbox")
    .filter((field) => String(values[field.name] ?? "").trim() === "")
    .map((field) => field.name)
}

interface TemplateFormProps {
  fields: FormField[]
  values: FormValues
  onChange: (name: string, value: FormValue) => void
  /** Enter in an input, Ctrl/Cmd+Enter in a textarea. */
  onSubmit?: () => void
  showErrors?: boolean
  autoFocus?: boolean
  className?: string
  /** Render menus inline instead of in a portal (needed inside a shadow root). */
  portalContainer?: HTMLElement | null
}

export function TemplateForm({
  fields,
  values,
  onChange,
  onSubmit,
  showErrors,
  autoFocus,
  className,
  portalContainer,
}: TemplateFormProps) {
  const missing = new Set(showErrors ? missingRequired(fields, values) : [])

  const handleKeyDown = (event: React.KeyboardEvent, multiline: boolean) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return
    if (multiline && !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    onSubmit?.()
  }

  return (
    <FieldGroup className={cn("gap-4", className)}>
      {fields.map((field, index) => {
        const id = `oe-field-${field.name}`
        const value = values[field.name]
        const invalid = missing.has(field.name)
        const focus = autoFocus && index === 0

        if (field.type === "checkbox") {
          return (
            <Field key={field.name} orientation="horizontal">
              <Checkbox
                id={id}
                checked={Boolean(value)}
                onCheckedChange={(checked) => onChange(field.name, Boolean(checked))}
                autoFocus={focus}
                onKeyDown={(event) => handleKeyDown(event, false)}
              />
              <FieldLabel htmlFor={id} className="font-normal">
                {field.label}
              </FieldLabel>
            </Field>
          )
        }

        return (
          <Field key={field.name} data-invalid={invalid || undefined}>
            <FieldLabel htmlFor={id}>
              {field.label}
              {field.required ? <span className="text-destructive">*</span> : null}
            </FieldLabel>

            {field.type === "textarea" ? (
              <Textarea
                id={id}
                value={String(value ?? "")}
                placeholder={field.placeholder}
                rows={field.rows ?? 3}
                aria-invalid={invalid || undefined}
                autoFocus={focus}
                onChange={(event) => onChange(field.name, event.target.value)}
                onKeyDown={(event) => handleKeyDown(event, true)}
              />
            ) : field.type === "select" ? (
              <Select
                value={String(value ?? "")}
                onValueChange={(next) => onChange(field.name, String(next ?? ""))}
                items={(field.options ?? []).map((option) => ({ value: option.value, label: option.label }))}
              >
                <SelectTrigger
                  id={id}
                  className="w-full"
                  aria-invalid={invalid || undefined}
                  autoFocus={focus}
                >
                  <SelectValue placeholder={field.placeholder ?? "Select…"} />
                </SelectTrigger>
                <SelectContent container={portalContainer}>
                  {(field.options ?? []).map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label || "—"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id={id}
                type={field.type}
                value={String(value ?? "")}
                placeholder={field.placeholder}
                min={field.min}
                max={field.max}
                step={field.step}
                aria-invalid={invalid || undefined}
                autoFocus={focus}
                onChange={(event) =>
                  onChange(
                    field.name,
                    field.type === "number" && event.target.value !== ""
                      ? Number(event.target.value)
                      : event.target.value
                  )
                }
                onKeyDown={(event) => handleKeyDown(event, false)}
              />
            )}
          </Field>
        )
      })}
    </FieldGroup>
  )
}
