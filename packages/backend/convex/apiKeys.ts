import { ConvexError, v } from "convex/values"

import { internal } from "./_generated/api"
import { action, internalMutation, mutation, query } from "./_generated/server"
import { API_KEY_PREFIX, hashApiKey } from "./lib/apiKey"
import { getCurrentUser, getIdentityOrgId, requireUser } from "./lib/auth"

const MAX_KEYS = 20

export const list = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const keys = await ctx.db
      .query("apiKeys")
      .withIndex("by_user", (q) => q.eq("userId", current.user._id))
      .take(MAX_KEYS)
    return keys
      .map(({ _id, name, prefix, createdAt, lastUsedAt, orgId }) => ({
        _id,
        name,
        prefix,
        createdAt,
        lastUsedAt: lastUsedAt ?? null,
        hasTeam: Boolean(orgId),
      }))
      .sort((a, b) => b.createdAt - a.createdAt)
  },
})

/**
 * Keys are generated in an action: mutations run with a seeded, deterministic
 * random source that must not be used for secrets.
 */
export const create = action({
  args: { name: v.string() },
  handler: async (ctx, { name }): Promise<{ key: string }> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new ConvexError("Not signed in")
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    const secret = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")
    const key = `${API_KEY_PREFIX}${secret}`
    await ctx.runMutation(internal.apiKeys.insert, {
      name: name.trim().slice(0, 60) || "API key",
      prefix: key.slice(0, 10),
      hash: await hashApiKey(key),
      orgId: getIdentityOrgId(identity) ?? undefined,
    })
    return { key }
  },
})

export const insert = internalMutation({
  args: { name: v.string(), prefix: v.string(), hash: v.string(), orgId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx)
    const existing = await ctx.db
      .query("apiKeys")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(MAX_KEYS)
    if (existing.length >= MAX_KEYS) throw new ConvexError(`You can have at most ${MAX_KEYS} API keys`)
    await ctx.db.insert("apiKeys", { ...args, userId: user._id, createdAt: Date.now() })
  },
})

export const revoke = mutation({
  args: { id: v.id("apiKeys") },
  handler: async (ctx, { id }) => {
    const { user } = await requireUser(ctx)
    const key = await ctx.db.get(id)
    if (!key || key.userId !== user._id) throw new ConvexError("API key not found")
    await ctx.db.delete(id)
  },
})
