import { ConvexError } from "convex/values"

import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"

type Ctx = QueryCtx | MutationCtx
export type Identity = NonNullable<Awaited<ReturnType<QueryCtx["auth"]["getUserIdentity"]>>>
export type Access = "owner" | "edit" | "view"

/** Clerk puts the active org either in `org_id` or (session token v2) in `o.id`. */
export function getIdentityOrgId(identity: Identity): string | null {
  const direct = identity.org_id
  if (typeof direct === "string" && direct.length > 0) return direct
  const nested = identity["o.id"] ?? (identity.o as { id?: unknown } | undefined)?.id
  if (typeof nested === "string" && nested.length > 0) return nested
  return null
}

export function identityEmail(identity: Identity): string {
  return (identity.email ?? "").toLowerCase()
}

export async function getCurrentUser(ctx: Ctx): Promise<{ identity: Identity; user: Doc<"users"> } | null> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) return null
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique()
  if (!user) return null
  return { identity, user }
}

/** Mutations: create the user row on first use. */
export async function requireUser(ctx: MutationCtx): Promise<{ identity: Identity; user: Doc<"users"> }> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) throw new ConvexError("Not signed in")
  const existing = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique()
  if (existing) return { identity, user: existing }
  const id = await ctx.db.insert("users", {
    tokenIdentifier: identity.tokenIdentifier,
    name: identity.name ?? "",
    email: identityEmail(identity),
    imageUrl: identity.pictureUrl,
  })
  return { identity, user: (await ctx.db.get(id))! }
}

export async function requireQueryUser(ctx: QueryCtx) {
  const current = await getCurrentUser(ctx)
  if (!current) throw new ConvexError("Not signed in")
  return current
}

const RANK: Record<Access, number> = { view: 1, edit: 2, owner: 3 }

/** What may the caller do with this template? `null` = no access. */
export async function getTemplateAccess(
  ctx: Ctx,
  template: Doc<"templates">,
  user: Doc<"users">,
  identity: Identity
): Promise<Access | null> {
  if (template.ownerId === user._id) return "owner"
  const orgId = getIdentityOrgId(identity)
  const email = user.email.toLowerCase()
  const shares = await ctx.db
    .query("templateShares")
    .withIndex("by_template", (q) => q.eq("templateId", template._id))
    .take(200)
  let best: Access | null = null
  for (const share of shares) {
    const matches =
      (share.kind === "team" && orgId !== null && share.orgId === orgId) ||
      (share.kind === "user" && share.email === email)
    if (matches && (!best || RANK[share.permission] > RANK[best])) best = share.permission
  }
  return best
}

export async function requireTemplate(
  ctx: Ctx,
  templateId: Id<"templates">,
  user: Doc<"users">,
  identity: Identity,
  needed: Access
): Promise<{ template: Doc<"templates">; access: Access }> {
  const template = await ctx.db.get(templateId)
  if (!template) throw new ConvexError("Template not found")
  const access = await getTemplateAccess(ctx, template, user, identity)
  if (!access) throw new ConvexError("Template not found")
  if (RANK[access] < RANK[needed]) {
    throw new ConvexError(needed === "owner" ? "Only the owner can do this" : "You don't have edit access")
  }
  return { template, access }
}

export async function touchUser(ctx: MutationCtx, userId: Id<"users">) {
  await ctx.db.patch(userId, { lastChangeAt: Date.now() })
}
