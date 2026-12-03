/**
 * Functions behind the MCP endpoint (apps/web/app/api/mcp). Every function
 * takes the caller's personal API key instead of a Clerk session.
 */
import { htmlToText, normalizeShortcut, searchTemplates, TAG_COLORS } from "@workspace/core"
import { ConvexError, v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { authenticateApiKey } from "./lib/apiKey"
import {
  accessibleTemplates,
  createTemplateFor,
  loadTags,
  trashTemplateFor,
  updateTemplateFor,
  type TemplatePatch,
} from "./templates"
import { getTemplateAccess, type Access, type Identity } from "./lib/auth"

const MAX_RESULTS = 100

function summary(template: Doc<"templates">, access: Access, tags: Doc<"tags">[]) {
  return {
    id: template._id,
    title: template.title,
    shortcut: template.shortcut,
    tags: tags.map((tag) => tag.name),
    access,
    preview: htmlToText(template.body).replace(/\s+/g, " ").trim().slice(0, 200),
    updatedAt: new Date(template.updatedAt).toISOString(),
  }
}

function details(template: Doc<"templates">, access: Access, tags: Doc<"tags">[]) {
  return {
    ...summary(template, access, tags),
    body: template.body,
    subject: template.subject ?? "",
    to: template.to ?? "",
    cc: template.cc ?? "",
    bcc: template.bcc ?? "",
    fromAlias: template.fromAlias ?? "",
    attachments: template.attachments.map(({ name, type, size }) => ({ name, type, size })),
  }
}

/** Find a template by id or by shortcut among the caller's templates. */
async function resolveTemplate(
  ctx: QueryCtx | MutationCtx,
  user: Doc<"users">,
  identity: Identity,
  ref: string
): Promise<{ template: Doc<"templates">; access: Access }> {
  const id = ctx.db.normalizeId("templates", ref)
  if (id) {
    const template = await ctx.db.get(id)
    const access = template && (await getTemplateAccess(ctx, template, user, identity))
    if (template && access && template.deletedAt === undefined) return { template, access }
  }
  const shortcut = normalizeShortcut(ref)
  const match = (await accessibleTemplates(ctx, user, identity)).find(
    (item) => item.template.shortcut === shortcut || item.template.shortcut === ref
  )
  if (!match) throw new ConvexError(`No template with id or shortcut "${ref}"`)
  return match
}

/** Map tag names to tag ids, creating missing tags (gray). */
async function tagIdsFor(ctx: MutationCtx, user: Doc<"users">, names: string[]): Promise<Id<"tags">[]> {
  const existing = await ctx.db
    .query("tags")
    .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
    .take(500)
  const ids: Id<"tags">[] = []
  for (const raw of names) {
    const name = raw.trim().slice(0, 40)
    if (!name) continue
    const found = existing.find((tag) => tag.name.toLowerCase() === name.toLowerCase())
    if (found) {
      ids.push(found._id)
      continue
    }
    const id = await ctx.db.insert("tags", { ownerId: user._id, name, color: TAG_COLORS[0], createdAt: Date.now() })
    existing.push((await ctx.db.get(id))!)
    ids.push(id)
  }
  return [...new Set(ids)]
}

/* ------------------------------------------------------------------ */
/*  Queries                                                            */
/* ------------------------------------------------------------------ */

export const whoami = query({
  args: { apiKey: v.string() },
  handler: async (ctx, { apiKey }) => {
    const { user, key } = await authenticateApiKey(ctx, apiKey)
    return { name: user.name, email: user.email, keyName: key.name, teamAccess: Boolean(key.orgId) }
  },
})

export const searchTemplatesByKey = query({
  args: { apiKey: v.string(), query: v.optional(v.string()), tag: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, { apiKey, query: search, tag, limit }) => {
    const { user, identity } = await authenticateApiKey(ctx, apiKey)
    const tagCache = new Map<Id<"tags">, Doc<"tags"> | null>()
    const items = await Promise.all(
      (await accessibleTemplates(ctx, user, identity)).map(async ({ template, access }) => {
        const tags = await loadTags(ctx, template.tagIds, tagCache)
        return {
          template,
          access,
          tags,
          title: template.title,
          shortcut: template.shortcut,
          text: template.searchText,
          tagNames: tags.map((item) => item.name),
        }
      })
    )
    const filtered = tag
      ? items.filter((item) => item.tagNames.some((name) => name.toLowerCase() === tag.toLowerCase()))
      : items
    const ranked = search?.trim()
      ? searchTemplates(
          filtered.map((item) => ({ ...item, tags: item.tagNames })),
          search
        )
      : [...filtered].sort((a, b) => b.template.updatedAt - a.template.updatedAt)
    return ranked
      .slice(0, Math.min(Math.max(limit ?? 25, 1), MAX_RESULTS))
      .map((item) => summary(item.template, item.access, filtered.find((f) => f.template._id === item.template._id)!.tags))
  },
})

export const getTemplateByKey = query({
  args: { apiKey: v.string(), ref: v.string() },
  handler: async (ctx, { apiKey, ref }) => {
    const { user, identity } = await authenticateApiKey(ctx, apiKey)
    const { template, access } = await resolveTemplate(ctx, user, identity, ref)
    return details(template, access, await loadTags(ctx, template.tagIds, new Map()))
  },
})

export const listTagsByKey = query({
  args: { apiKey: v.string() },
  handler: async (ctx, { apiKey }) => {
    const { user } = await authenticateApiKey(ctx, apiKey)
    const tags = await ctx.db
      .query("tags")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .take(500)
    const templates = await ctx.db
      .query("templates")
      .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", user._id).eq("deletedAt", undefined))
      .take(5000)
    return tags
      .map((tag) => ({
        name: tag.name,
        color: tag.color,
        templateCount: templates.filter((template) => template.tagIds.includes(tag._id)).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "en"))
  },
})

/* ------------------------------------------------------------------ */
/*  Mutations                                                          */
/* ------------------------------------------------------------------ */

const fieldArgs = {
  title: v.optional(v.string()),
  shortcut: v.optional(v.string()),
  body: v.optional(v.string()),
  subject: v.optional(v.string()),
  to: v.optional(v.string()),
  cc: v.optional(v.string()),
  bcc: v.optional(v.string()),
  fromAlias: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
}

async function touchKey(ctx: MutationCtx, keyId: Id<"apiKeys">) {
  await ctx.db.patch(keyId, { lastUsedAt: Date.now() })
}

export const createTemplateByKey = mutation({
  args: { apiKey: v.string(), ...fieldArgs },
  handler: async (ctx, { apiKey, tags, ...fields }) => {
    const { user, key } = await authenticateApiKey(ctx, apiKey)
    await touchKey(ctx, key._id)
    const tagIds = tags ? await tagIdsFor(ctx, user, tags) : undefined
    const id = await createTemplateFor(ctx, user, { ...fields, tagIds })
    const template = (await ctx.db.get(id))!
    return details(template, "owner", await loadTags(ctx, template.tagIds, new Map()))
  },
})

export const updateTemplateByKey = mutation({
  args: { apiKey: v.string(), ref: v.string(), ...fieldArgs },
  handler: async (ctx, { apiKey, ref, tags, ...fields }) => {
    const { user, identity, key } = await authenticateApiKey(ctx, apiKey)
    await touchKey(ctx, key._id)
    const { template } = await resolveTemplate(ctx, user, identity, ref)
    const patch: TemplatePatch = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined)
    )
    if (tags) patch.tagIds = await tagIdsFor(ctx, user, tags)
    await updateTemplateFor(ctx, user, identity, template._id, patch)
    const updated = (await ctx.db.get(template._id))!
    const access = (await getTemplateAccess(ctx, updated, user, identity)) ?? "view"
    return details(updated, access, await loadTags(ctx, updated.tagIds, new Map()))
  },
})

export const trashTemplateByKey = mutation({
  args: { apiKey: v.string(), ref: v.string() },
  handler: async (ctx, { apiKey, ref }) => {
    const { user, identity, key } = await authenticateApiKey(ctx, apiKey)
    await touchKey(ctx, key._id)
    const { template } = await resolveTemplate(ctx, user, identity, ref)
    await trashTemplateFor(ctx, user, identity, template._id)
    return { id: template._id, title: template.title, trashed: true }
  },
})
