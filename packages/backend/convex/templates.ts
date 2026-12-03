import {
  DEFAULT_SETTINGS,
  htmlToText,
  normalizeShortcut,
  type SyncedTemplate,
} from "@workspace/core"
import { ConvexError, v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import {
  getCurrentUser,
  getIdentityOrgId,
  getTemplateAccess,
  requireTemplate,
  requireUser,
  touchUser,
  type Access,
  type Identity,
} from "./lib/auth"
import { attachmentValidator } from "./schema"

const MAX_TEMPLATES = 5000
const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export function buildSearchText(title: string, shortcut: string, body: string) {
  return `${title} ${shortcut} ${htmlToText(body)}`.toLowerCase().slice(0, 20000)
}

/* ------------------------------------------------------------------ */
/*  Loading helpers                                                    */
/* ------------------------------------------------------------------ */

async function ownActiveTemplates(ctx: QueryCtx | MutationCtx, ownerId: Id<"users">) {
  return await ctx.db
    .query("templates")
    .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", ownerId).eq("deletedAt", undefined))
    .take(MAX_TEMPLATES)
}

/** Templates other people shared with the caller, with the best permission. */
async function sharedWithMe(ctx: QueryCtx, user: Doc<"users">, identity: Identity) {
  const orgId = getIdentityOrgId(identity)
  const shares = [
    ...(orgId
      ? await ctx.db
          .query("templateShares")
          .withIndex("by_orgId", (q) => q.eq("orgId", orgId))
          .take(MAX_TEMPLATES)
      : []),
    ...(await ctx.db
      .query("templateShares")
      .withIndex("by_email", (q) => q.eq("email", user.email.toLowerCase()))
      .take(MAX_TEMPLATES)),
  ]
  const best = new Map<Id<"templates">, Access>()
  for (const share of shares) {
    if (share.ownerId === user._id) continue
    const current = best.get(share.templateId)
    if (!current || (current === "view" && share.permission === "edit")) {
      best.set(share.templateId, share.permission)
    }
  }
  const result: { template: Doc<"templates">; access: Access }[] = []
  for (const [templateId, access] of best) {
    const template = await ctx.db.get(templateId)
    if (template && template.deletedAt === undefined) result.push({ template, access })
  }
  return result
}

export async function accessibleTemplates(ctx: QueryCtx, user: Doc<"users">, identity: Identity) {
  const own = (await ownActiveTemplates(ctx, user._id)).map((template) => ({
    template,
    access: "owner" as Access,
  }))
  return [...own, ...(await sharedWithMe(ctx, user, identity))]
}

export async function loadTags(ctx: QueryCtx, tagIds: Id<"tags">[], cache: Map<Id<"tags">, Doc<"tags"> | null>) {
  const tags: Doc<"tags">[] = []
  for (const id of tagIds) {
    if (!cache.has(id)) cache.set(id, await ctx.db.get(id))
    const tag = cache.get(id)
    if (tag) tags.push(tag)
  }
  return tags
}

async function assertShortcutFree(
  ctx: MutationCtx,
  ownerId: Id<"users">,
  shortcut: string,
  exceptId?: Id<"templates">
) {
  if (!shortcut) return
  const clash = (await ownActiveTemplates(ctx, ownerId)).find(
    (template) => template.shortcut === shortcut && template._id !== exceptId
  )
  if (clash) throw new ConvexError(`The shortcut "${shortcut}" is already used by "${clash.title}"`)
}

async function attachmentsWithUrls(ctx: QueryCtx, attachments: Doc<"templates">["attachments"]) {
  return await Promise.all(
    attachments.map(async (attachment) => ({
      ...attachment,
      url: (await ctx.storage.getUrl(attachment.storageId)) ?? "",
    }))
  )
}

/* ------------------------------------------------------------------ */
/*  Queries                                                            */
/* ------------------------------------------------------------------ */

export const list = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const { user, identity } = current
    const items = await accessibleTemplates(ctx, user, identity)
    const tagCache = new Map<Id<"tags">, Doc<"tags"> | null>()
    const ownerCache = new Map<Id<"users">, Doc<"users"> | null>()

    return await Promise.all(
      items.map(async ({ template, access }) => {
        const usage = await ctx.db
          .query("usage")
          .withIndex("by_user_and_template", (q) => q.eq("userId", user._id).eq("templateId", template._id))
          .unique()
        const shareCount =
          access === "owner"
            ? (
                await ctx.db
                  .query("templateShares")
                  .withIndex("by_template", (q) => q.eq("templateId", template._id))
                  .take(100)
              ).length
            : 0
        if (!ownerCache.has(template.ownerId)) ownerCache.set(template.ownerId, await ctx.db.get(template.ownerId))
        const owner = ownerCache.get(template.ownerId)
        return {
          _id: template._id,
          title: template.title,
          shortcut: template.shortcut,
          preview: htmlToText(template.body).slice(0, 160),
          searchText: template.searchText,
          tags: (await loadTags(ctx, template.tagIds, tagCache)).map((tag) => ({
            _id: tag._id,
            name: tag.name,
            color: tag.color,
          })),
          access,
          ownerName: access === "owner" ? null : (owner?.name || owner?.email || null),
          shareCount,
          attachmentCount: template.attachments.length,
          hasActions: Boolean(template.subject || template.to || template.cc || template.bcc || template.fromAlias),
          updatedAt: template.updatedAt,
          lastUsedAt: usage?.lastUsedAt ?? null,
          useCount: usage?.count ?? 0,
        }
      })
    )
  },
})

export const get = query({
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    const current = await getCurrentUser(ctx)
    if (!current) return null
    const template = await ctx.db.get(id)
    if (!template) return null
    const access = await getTemplateAccess(ctx, template, current.user, current.identity)
    if (!access) return null
    const owner = await ctx.db.get(template.ownerId)
    return {
      ...template,
      access,
      ownerName: owner?.name || owner?.email || "",
      tags: await loadTags(ctx, template.tagIds, new Map()),
      attachments: await attachmentsWithUrls(ctx, template.attachments),
    }
  },
})

export const listTrash = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const all = await ctx.db
      .query("templates")
      .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", current.user._id).gt("deletedAt", 0))
      .order("desc")
      .take(1000)
    return all.map((template) => ({
      _id: template._id,
      title: template.title,
      shortcut: template.shortcut,
      preview: htmlToText(template.body).slice(0, 160),
      deletedAt: template.deletedAt!,
      purgeAt: template.deletedAt! + TRASH_RETENTION_MS,
    }))
  },
})

/** Recently used templates, newest first (context menu, search dialog). */
export const recent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const rows = await ctx.db
      .query("usage")
      .withIndex("by_user_and_lastUsedAt", (q) => q.eq("userId", current.user._id))
      .order("desc")
      .take(Math.min(limit ?? 8, 50) * 2)
    const result: { _id: Id<"templates">; title: string; shortcut: string; lastUsedAt: number }[] = []
    for (const row of rows) {
      const template = await ctx.db.get(row.templateId)
      if (!template || template.deletedAt !== undefined) continue
      result.push({ _id: template._id, title: template.title, shortcut: template.shortcut, lastUsedAt: row.lastUsedAt })
      if (result.length >= (limit ?? 8)) break
    }
    return result
  },
})

/**
 * Everything the browser extension needs in one round trip: templates with
 * resolved attachment URLs, settings and account data.
 */
export const sync = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return null
    const { user, identity } = current
    const items = await accessibleTemplates(ctx, user, identity)
    const tagCache = new Map<Id<"tags">, Doc<"tags"> | null>()
    const usageRows = await ctx.db
      .query("usage")
      .withIndex("by_user_and_lastUsedAt", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(MAX_TEMPLATES)
    const lastUsed = new Map(usageRows.map((row) => [row.templateId, row.lastUsedAt]))

    const templates: SyncedTemplate[] = await Promise.all(
      items.map(async ({ template, access }) => ({
        id: template._id,
        title: template.title,
        shortcut: template.shortcut,
        body: template.body,
        subject: template.subject,
        to: template.to,
        cc: template.cc,
        bcc: template.bcc,
        fromAlias: template.fromAlias,
        attachments: (await attachmentsWithUrls(ctx, template.attachments)).map(({ name, type, size, url }) => ({
          name,
          type,
          size,
          url,
        })),
        tags: (await loadTags(ctx, template.tagIds, tagCache)).map((tag) => ({
          id: tag._id,
          name: tag.name,
          color: tag.color,
        })),
        permission: access,
        updatedAt: template.updatedAt,
        lastUsedAt: lastUsed.get(template._id),
      }))
    )

    return {
      account: { name: user.name, email: user.email },
      settings: { ...DEFAULT_SETTINGS, ...user.settings },
      templates,
      syncedAt: Date.now(),
    }
  },
})

/* ------------------------------------------------------------------ */
/*  Mutations                                                          */
/* ------------------------------------------------------------------ */

const DEFAULT_BODY =
  "<p>Hi {{to.firstName or &quot;there&quot;}},</p><p></p><p>Best regards<br>{{account.firstName}}</p>"

export interface CreateTemplateInput {
  title?: string
  shortcut?: string
  body?: string
  subject?: string
  to?: string
  cc?: string
  bcc?: string
  fromAlias?: string
  tagIds?: Id<"tags">[]
}

/** Shared by the app and the MCP endpoint. */
export async function createTemplateFor(ctx: MutationCtx, user: Doc<"users">, args: CreateTemplateInput) {
  const title = args.title?.trim() || "New template"
  const shortcut = normalizeShortcut(args.shortcut ?? "")
  const body = args.body ?? DEFAULT_BODY
  await assertShortcutFree(ctx, user._id, shortcut)
  for (const tagId of args.tagIds ?? []) {
    const tag = await ctx.db.get(tagId)
    if (!tag || tag.ownerId !== user._id) throw new ConvexError("Tag not found")
  }
  const now = Date.now()
  const id = await ctx.db.insert("templates", {
    ownerId: user._id,
    title,
    shortcut,
    body,
    searchText: buildSearchText(title, shortcut, body),
    subject: args.subject || undefined,
    to: args.to || undefined,
    cc: args.cc || undefined,
    bcc: args.bcc || undefined,
    fromAlias: args.fromAlias || undefined,
    attachments: [],
    tagIds: args.tagIds ?? [],
    createdAt: now,
    updatedAt: now,
    updatedBy: user._id,
  })
  await touchUser(ctx, user._id)
  return id
}

export const create = mutation({
  args: {
    title: v.optional(v.string()),
    shortcut: v.optional(v.string()),
    body: v.optional(v.string()),
    tagIds: v.optional(v.array(v.id("tags"))),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx)
    return await createTemplateFor(ctx, user, args)
  },
})

export type TemplatePatch = Partial<
  Pick<Doc<"templates">, "title" | "shortcut" | "body" | "subject" | "to" | "cc" | "bcc" | "fromAlias" | "tagIds" | "attachments">
>

/** Shared by the app and the MCP endpoint. */
export async function updateTemplateFor(
  ctx: MutationCtx,
  user: Doc<"users">,
  identity: Identity,
  id: Id<"templates">,
  patch: TemplatePatch
) {
  const { template, access } = await requireTemplate(ctx, id, user, identity, "edit")
  if (template.deletedAt !== undefined) throw new ConvexError("Template is in the trash")
  if (patch.tagIds && access !== "owner") throw new ConvexError("Only the owner can assign tags")

  const next = { ...patch }
  if (next.shortcut !== undefined) {
    next.shortcut = normalizeShortcut(next.shortcut)
    await assertShortcutFree(ctx, template.ownerId, next.shortcut, id)
  }
  if (next.title !== undefined) next.title = next.title.trim() || "Untitled"
  if (next.tagIds) {
    for (const tagId of next.tagIds) {
      const tag = await ctx.db.get(tagId)
      if (!tag || tag.ownerId !== template.ownerId) throw new ConvexError("Tag not found")
    }
  }
  const title = next.title ?? template.title
  const shortcut = next.shortcut ?? template.shortcut
  const body = next.body ?? template.body
  await ctx.db.patch(id, {
    ...next,
    searchText: buildSearchText(title, shortcut, body),
    updatedAt: Date.now(),
    updatedBy: user._id,
  })
  await touchUser(ctx, template.ownerId)
}

export const update = mutation({
  args: {
    id: v.id("templates"),
    title: v.optional(v.string()),
    shortcut: v.optional(v.string()),
    body: v.optional(v.string()),
    subject: v.optional(v.string()),
    to: v.optional(v.string()),
    cc: v.optional(v.string()),
    bcc: v.optional(v.string()),
    fromAlias: v.optional(v.string()),
    tagIds: v.optional(v.array(v.id("tags"))),
    attachments: v.optional(v.array(attachmentValidator)),
  },
  handler: async (ctx, { id, ...patch }) => {
    const { user, identity } = await requireUser(ctx)
    await updateTemplateFor(ctx, user, identity, id, patch)
  },
})

export const duplicate = mutation({
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    const { user, identity } = await requireUser(ctx)
    const { template, access } = await requireTemplate(ctx, id, user, identity, "view")
    const now = Date.now()
    const title = `${template.title} (copy)`
    const copyId = await ctx.db.insert("templates", {
      ownerId: user._id,
      title,
      shortcut: "",
      body: template.body,
      searchText: buildSearchText(title, "", template.body),
      subject: template.subject,
      to: template.to,
      cc: template.cc,
      bcc: template.bcc,
      fromAlias: template.fromAlias,
      attachments: template.attachments,
      tagIds: access === "owner" ? template.tagIds : [],
      createdAt: now,
      updatedAt: now,
      updatedBy: user._id,
    })
    await touchUser(ctx, user._id)
    return copyId
  },
})

export async function trashTemplateFor(ctx: MutationCtx, user: Doc<"users">, identity: Identity, id: Id<"templates">) {
  await requireTemplate(ctx, id, user, identity, "owner")
  await ctx.db.patch(id, { deletedAt: Date.now() })
  await touchUser(ctx, user._id)
}

export const moveToTrash = mutation({
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    const { user, identity } = await requireUser(ctx)
    await trashTemplateFor(ctx, user, identity, id)
  },
})

export const restore = mutation({
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    const { user, identity } = await requireUser(ctx)
    const { template } = await requireTemplate(ctx, id, user, identity, "owner")
    // Avoid two active templates with the same shortcut.
    const clash = (await ownActiveTemplates(ctx, user._id)).some(
      (other) => template.shortcut && other.shortcut === template.shortcut
    )
    await ctx.db.patch(id, {
      deletedAt: undefined,
      shortcut: clash ? "" : template.shortcut,
      updatedAt: Date.now(),
    })
    await touchUser(ctx, user._id)
    return { shortcutCleared: clash }
  },
})

async function destroyTemplate(ctx: MutationCtx, template: Doc<"templates">) {
  for (const share of await ctx.db
    .query("templateShares")
    .withIndex("by_template", (q) => q.eq("templateId", template._id))
    .take(500)) {
    await ctx.db.delete(share._id)
  }
  for (const row of await ctx.db
    .query("usage")
    .withIndex("by_template", (q) => q.eq("templateId", template._id))
    .take(1000)) {
    await ctx.db.delete(row._id)
  }
  // Attachment files stay in storage: backups may still reference them.
  await ctx.db.delete(template._id)
}

export const deletePermanently = mutation({
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    const { user, identity } = await requireUser(ctx)
    const { template } = await requireTemplate(ctx, id, user, identity, "owner")
    if (template.deletedAt === undefined) throw new ConvexError("Move it to the trash first")
    await destroyTemplate(ctx, template)
  },
})

export const emptyTrash = mutation({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireUser(ctx)
    const trashed = await ctx.db
      .query("templates")
      .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", user._id).gt("deletedAt", 0))
      .take(500)
    for (const template of trashed) await destroyTemplate(ctx, template)
    return trashed.length
  },
})

/** Cron: delete templates that sat in the trash longer than 30 days. */
export const purgeExpiredTrash = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - TRASH_RETENTION_MS
    const expired = await ctx.db
      .query("templates")
      .withIndex("by_deletedAt", (q) => q.gt("deletedAt", 0).lt("deletedAt", cutoff))
      .take(500)
    for (const template of expired) await destroyTemplate(ctx, template)
    return expired.length
  },
})

export const recordUse = mutation({
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    const { user, identity } = await requireUser(ctx)
    await requireTemplate(ctx, id, user, identity, "view")
    const existing = await ctx.db
      .query("usage")
      .withIndex("by_user_and_template", (q) => q.eq("userId", user._id).eq("templateId", id))
      .unique()
    const now = Date.now()
    if (existing) {
      await ctx.db.patch(existing._id, { count: existing.count + 1, lastUsedAt: now })
    } else {
      await ctx.db.insert("usage", { userId: user._id, templateId: id, count: 1, lastUsedAt: now })
    }
  },
})
