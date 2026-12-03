import { ConvexError } from "convex/values"

import type { Doc } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"
import type { Identity } from "./auth"

export const API_KEY_PREFIX = "oe_"

export async function hashApiKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

/**
 * Resolve an API key to its user. API-key callers have no Clerk session, so
 * we build a minimal identity carrying the org that was active when the key
 * was created. That is all the access checks read from it.
 */
export async function authenticateApiKey(
  ctx: QueryCtx | MutationCtx,
  apiKey: string
): Promise<{ key: Doc<"apiKeys">; user: Doc<"users">; identity: Identity }> {
  if (!apiKey.startsWith(API_KEY_PREFIX)) throw new ConvexError("Invalid API key")
  const hash = await hashApiKey(apiKey)
  const key = await ctx.db
    .query("apiKeys")
    .withIndex("by_hash", (q) => q.eq("hash", hash))
    .unique()
  if (!key) throw new ConvexError("Invalid API key")
  const user = await ctx.db.get(key.userId)
  if (!user) throw new ConvexError("Invalid API key")
  const identity = {
    tokenIdentifier: user.tokenIdentifier,
    subject: user.tokenIdentifier,
    issuer: "open-expander-api-key",
    email: user.email,
    org_id: key.orgId,
  } as Identity
  return { key, user, identity }
}
