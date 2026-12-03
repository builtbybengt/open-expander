import { ConvexError, v } from "convex/values"

import { mutation, query } from "./_generated/server"
import { getCurrentUser, requireUser, touchUser } from "./lib/auth"
import { tagColorValidator } from "./schema"

export const list = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const tags = await ctx.db
      .query("tags")
      .withIndex("by_owner", (q) => q.eq("ownerId", current.user._id))
      .take(500)
    return tags.sort((a, b) => a.name.localeCompare(b.name, "en"))
  },
})

export const create = mutation({
  args: { name: v.string(), color: tagColorValidator },
  handler: async (ctx, { name, color }) => {
    const { user } = await requireUser(ctx)
    const trimmed = name.trim().slice(0, 40)
    if (!trimmed) throw new ConvexError("Name is required")
    const existing = await ctx.db
      .query("tags")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .take(500)
    const clash = existing.find((tag) => tag.name.toLowerCase() === trimmed.toLowerCase())
    if (clash) return clash._id
    return await ctx.db.insert("tags", { ownerId: user._id, name: trimmed, color, createdAt: Date.now() })
  },
})

export const update = mutation({
  args: { id: v.id("tags"), name: v.optional(v.string()), color: v.optional(tagColorValidator) },
  handler: async (ctx, { id, name, color }) => {
    const { user } = await requireUser(ctx)
    const tag = await ctx.db.get(id)
    if (!tag || tag.ownerId !== user._id) throw new ConvexError("Tag not found")
    await ctx.db.patch(id, {
      ...(name !== undefined ? { name: name.trim().slice(0, 40) || tag.name } : {}),
      ...(color !== undefined ? { color } : {}),
    })
    await touchUser(ctx, user._id)
  },
})

export const remove = mutation({
  args: { id: v.id("tags") },
  handler: async (ctx, { id }) => {
    const { user } = await requireUser(ctx)
    const tag = await ctx.db.get(id)
    if (!tag || tag.ownerId !== user._id) throw new ConvexError("Tag not found")
    const templates = await ctx.db
      .query("templates")
      .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", user._id))
      .take(5000)
    for (const template of templates) {
      if (template.tagIds.includes(id)) {
        await ctx.db.patch(template._id, { tagIds: template.tagIds.filter((tagId) => tagId !== id) })
      }
    }
    await ctx.db.delete(id)
    await touchUser(ctx, user._id)
  },
})
