import { DEFAULT_SETTINGS, normalizeBlocklistEntry } from "@workspace/core"
import { v } from "convex/values"

import { mutation, query } from "./_generated/server"
import { getCurrentUser, getIdentityOrgId, identityEmail, requireUser } from "./lib/auth"
import { settingsValidator } from "./schema"

/** Upsert the signed-in user's profile. Call once after sign-in. */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const { identity, user } = await requireUser(ctx)
    const name = identity.name ?? user.name
    const email = identityEmail(identity) || user.email
    const imageUrl = identity.pictureUrl ?? user.imageUrl
    if (name !== user.name || email !== user.email || imageUrl !== user.imageUrl) {
      await ctx.db.patch(user._id, { name, email, imageUrl })
    }
    return user._id
  },
})

export const me = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return null
    const { user, identity } = current
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      imageUrl: user.imageUrl,
      settings: { ...DEFAULT_SETTINGS, ...user.settings },
      orgId: getIdentityOrgId(identity),
      lastBackupAt: user.lastBackupAt,
    }
  },
})

export const updateSettings = mutation({
  args: { settings: settingsValidator.partial() },
  handler: async (ctx, { settings }) => {
    const { user } = await requireUser(ctx)
    const next = { ...DEFAULT_SETTINGS, ...user.settings, ...settings }
    next.blocklist = [...new Set(next.blocklist.map(normalizeBlocklistEntry).filter(Boolean))].slice(0, 500)
    await ctx.db.patch(user._id, { settings: next })
    return next
  },
})

/** Add or remove one site from the blocklist (used by the extension popup). */
export const toggleBlockedSite = mutation({
  args: { host: v.string(), blocked: v.boolean() },
  handler: async (ctx, { host, blocked }) => {
    const { user } = await requireUser(ctx)
    const current = { ...DEFAULT_SETTINGS, ...user.settings }
    const entry = normalizeBlocklistEntry(host)
    const rest = current.blocklist.filter((item) => item !== entry)
    const blocklist = blocked ? [...rest, entry] : rest
    await ctx.db.patch(user._id, { settings: { ...current, blocklist } })
    return blocklist
  },
})
