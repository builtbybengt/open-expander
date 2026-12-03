import { splitAddresses } from "./person"
import { renderTemplate } from "./render"
import type { FormField, RenderContext, TabQuery } from "./types"

/* ------------------------------------------------------------------ */
/*  Shared shapes between backend, web app and extension               */
/* ------------------------------------------------------------------ */

export type Permission = "owner" | "edit" | "view"

export interface AttachmentRef {
  name: string
  type: string
  size: number
  url: string
}

export interface TagRef {
  id: string
  name: string
  color: TagColor
}

/** What the extension caches locally and inserts. */
export interface SyncedTemplate {
  id: string
  title: string
  shortcut: string
  body: string
  subject?: string
  to?: string
  cc?: string
  bcc?: string
  fromAlias?: string
  attachments: AttachmentRef[]
  tags: TagRef[]
  permission: Permission
  updatedAt: number
  lastUsedAt?: number
}

export type ExpandKey = "tab" | "space" | "enter"

export interface UserSettings {
  blocklist: string[]
  expandKey: ExpandKey
  bubbleEnabled: boolean
  contextMenuEnabled: boolean
  gmailSidebarEnabled: boolean
  /** e.g. "Ctrl+Space" */
  searchHotkey: string
}

export const DEFAULT_SETTINGS: UserSettings = {
  blocklist: [],
  expandKey: "tab",
  bubbleEnabled: true,
  contextMenuEnabled: true,
  gmailSidebarEnabled: true,
  searchHotkey: "Ctrl+Space",
}

/**
 * Tag colors are design tokens, not hex values: each maps to a
 * `--tag-<name>` CSS variable defined in globals.css.
 */
export const TAG_COLORS = [
  "gray",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "violet",
  "pink",
] as const

export type TagColor = (typeof TAG_COLORS)[number]

export const TAG_COLOR_LABELS: Record<TagColor, string> = {
  gray: "Gray",
  red: "Red",
  orange: "Orange",
  amber: "Yellow",
  green: "Green",
  teal: "Teal",
  blue: "Blue",
  violet: "Violet",
  pink: "Pink",
}

/* ------------------------------------------------------------------ */
/*  Insertion                                                          */
/* ------------------------------------------------------------------ */

export interface InsertionPlan {
  html: string
  text: string
  subject?: string
  to: string[]
  cc: string[]
  bcc: string[]
  fromAlias?: string
  attachments: AttachmentRef[]
  errors: string[]
}

export interface TemplateAnalysis {
  fields: FormField[]
  tabQueries: TabQuery[]
  needsForm: boolean
}

type InsertableTemplate = Pick<SyncedTemplate, "body" | "subject" | "to" | "cc" | "bcc" | "fromAlias"> & {
  attachments?: AttachmentRef[]
}

/** Which fields and tab reads does inserting this template require? */
export function analyzeTemplate(
  template: InsertableTemplate,
  ctx: RenderContext = {}
): TemplateAnalysis {
  const parts = [
    renderTemplate(template.body, ctx),
    ...[template.subject, template.to, template.cc, template.bcc, template.fromAlias]
      .filter((part): part is string => Boolean(part))
      .map((part) => renderTemplate(part, ctx, { mode: "text" })),
  ]
  const fields = new Map<string, FormField>()
  const tabQueries = new Map<string, TabQuery>()
  for (const part of parts) {
    for (const field of part.fields) if (!fields.has(field.name)) fields.set(field.name, field)
    for (const query of part.tabQueries) tabQueries.set(JSON.stringify(query), query)
  }
  return {
    fields: [...fields.values()],
    tabQueries: [...tabQueries.values()],
    needsForm: fields.size > 0,
  }
}

/** Render everything inserting a template does: body plus actions. */
export function planInsertion(
  template: InsertableTemplate,
  ctx: RenderContext = {}
): InsertionPlan {
  const body = renderTemplate(template.body, ctx)
  const text = (source?: string) =>
    source ? renderTemplate(source, ctx, { mode: "text" }).text.trim() : ""
  const subject = text(template.subject)
  const fromAlias = text(template.fromAlias)
  return {
    html: body.html,
    text: body.text,
    subject: subject || undefined,
    to: splitAddresses(text(template.to)),
    cc: splitAddresses(text(template.cc)),
    bcc: splitAddresses(text(template.bcc)),
    fromAlias: fromAlias || undefined,
    attachments: template.attachments ?? [],
    errors: body.errors,
  }
}
