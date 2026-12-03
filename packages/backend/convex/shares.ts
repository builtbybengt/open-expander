import { ConvexError, v } from "convex/values"

import { mutation, query } from "./_generated/server"
import { getCurrentUser, getIdentityOrgId, requireTemplate, requireUser } from "./lib/auth"
import { permissionValidator } from "./schema"

export const listForTemplate = query({
  args: { templateId: v.id("templates") },
  handler: async (ctx, { templateId }) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const template = await ctx.db.get(templateId)
    if (!template || template.ownerId !== current.user._id) return []
    return await ctx.db
      .query("templateShares")
      .withIndex("by_template", (q) => q.eq("templateId", templateId))
      .take(200)
  },
})

/** Share with the caller's active team (Clerk organization). */
export const shareWithTeam = mutation({
  args: {
    templateId: v.id("templates"),
    orgName: v.string(),
    permission: permissionValidator,
  },
  handler: async (ctx, { templateId, orgName, permission }) => {
    const { user, identity } = await requireUser(ctx)
    await requireTemplate(ctx, templateId, user, identity, "owner")
    const orgId = getIdentityOrgId(identity)
    if (!orgId) throw new ConvexError("Select a team first")
    const existing = (
      await ctx.db
        .query("templateShares")
        .withIndex("by_template", (q) => q.eq("templateId", templateId))
        .take(200)
    ).find((share) => share.kind === "team" && share.orgId === orgId)
    if (existing) {
      await ctx.db.patch(existing._id, { permission, orgName })
      return existing._id
    }
    return await ctx.db.insert("templateShares", {
      templateId,
      ownerId: user._id,
      kind: "team",
      orgId,
      orgName,
      permission,
      createdAt: Date.now(),
    })
  },
})

export const shareWithUser = mutation({
  args: {
    templateId: v.id("templates"),
    email: v.string(),
    permission: permissionValidator,
  },
  handler: async (ctx, { templateId, email, permission }) => {
    const { user, identity } = await requireUser(ctx)
    await requireTemplate(ctx, templateId, user, identity, "owner")
    const normalized = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new ConvexError("Invalid email address")
    if (normalized === user.email.toLowerCase()) throw new ConvexError("You already own this template")
    const existing = (
      await ctx.db
        .query("templateShares")
        .withIndex("by_template", (q) => q.eq("templateId", templateId))
        .take(200)
    ).find((share) => share.kind === "user" && share.email === normalized)
    if (existing) {
      await ctx.db.patch(existing._id, { permission })
      return existing._id
    }
    return await ctx.db.insert("templateShares", {
      templateId,
      ownerId: user._id,
      kind: "user",
      email: normalized,
      permission,
      createdAt: Date.now(),
    })
  },
})

export const updatePermission = mutation({
  args: { id: v.id("templateShares"), permission: permissionValidator },
  handler: async (ctx, { id, permission }) => {
    const { user } = await requireUser(ctx)
    const share = await ctx.db.get(id)
    if (!share || share.ownerId !== user._id) throw new ConvexError("Share not found")
    await ctx.db.patch(id, { permission })
  },
})

export const remove = mutation({
  args: { id: v.id("templateShares") },
  handler: async (ctx, { id }) => {
    const { user } = await requireUser(ctx)
    const share = await ctx.db.get(id)
    if (!share || share.ownerId !== user._id) throw new ConvexError("Share not found")
    await ctx.db.delete(id)
  },
})

/** Overview for the "Team" page: everything I share. */
export const sharedByMe = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const templates = await ctx.db
      .query("templates")
      .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", current.user._id).eq("deletedAt", undefined))
      .take(5000)
    const result = []
    for (const template of templates) {
      const shares = await ctx.db
        .query("templateShares")
        .withIndex("by_template", (q) => q.eq("templateId", template._id))
        .take(200)
      if (shares.length) result.push({ _id: template._id, title: template.title, shortcut: template.shortcut, shares })
    }
    return result
  },
})
