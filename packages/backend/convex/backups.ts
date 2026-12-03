import { TAG_COLORS, normalizeShortcut, type TagColor } from "@workspace/core"
import { ConvexError, v } from "convex/values"

import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type ActionCtx,
} from "./_generated/server"
import { getCurrentUser, requireUser } from "./lib/auth"
import { buildSearchText } from "./templates"

const KEEP_AUTO_BACKUPS = 30
const SNAPSHOT_VERSION = 1

interface SnapshotTemplate {
  title: string
  shortcut: string
  body: string
  subject?: string
  to?: string
  cc?: string
  bcc?: string
  fromAlias?: string
  attachments: { storageId: string; name: string; type: string; size: number }[]
  tags: string[]
  trashed?: boolean
}

interface Snapshot {
  app: "open-expander"
  version: number
  createdAt: number
  tags: { name: string; color: TagColor }[]
  templates: SnapshotTemplate[]
}

/* ------------------------------------------------------------------ */
/*  Snapshot building                                                  */
/* ------------------------------------------------------------------ */

export const snapshot = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }): Promise<Snapshot> => {
    const tags = await ctx.db
      .query("tags")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .take(500)
    const tagNames = new Map(tags.map((tag) => [tag._id, tag.name]))
    const templates = await ctx.db
      .query("templates")
      .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", userId))
      .take(5000)
    return {
      app: "open-expander",
      version: SNAPSHOT_VERSION,
      createdAt: Date.now(),
      tags: tags.map((tag) => ({ name: tag.name, color: tag.color })),
      templates: templates.map((template) => ({
        title: template.title,
        shortcut: template.shortcut,
        body: template.body,
        subject: template.subject,
        to: template.to,
        cc: template.cc,
        bcc: template.bcc,
        fromAlias: template.fromAlias,
        attachments: template.attachments,
        tags: template.tagIds.map((id) => tagNames.get(id)).filter((name): name is string => Boolean(name)),
        trashed: template.deletedAt !== undefined,
      })),
    }
  },
})

export const record = internalMutation({
  args: {
    userId: v.id("users"),
    kind: v.union(v.literal("auto"), v.literal("manual"), v.literal("pre-restore")),
    storageId: v.id("_storage"),
    templateCount: v.number(),
    tagCount: v.number(),
    size: v.number(),
  },
  handler: async (ctx, { userId, ...backup }) => {
    const now = Date.now()
    await ctx.db.insert("backups", { ownerId: userId, ...backup, createdAt: now })
    await ctx.db.patch(userId, { lastBackupAt: now })

    // Keep the newest automatic backups only.
    if (backup.kind === "auto") {
      const all = await ctx.db
        .query("backups")
        .withIndex("by_owner_and_createdAt", (q) => q.eq("ownerId", userId))
        .order("desc")
        .take(200)
      const autos = all.filter((item) => item.kind === "auto")
      for (const old of autos.slice(KEEP_AUTO_BACKUPS)) {
        await ctx.storage.delete(old.storageId)
        await ctx.db.delete(old._id)
      }
    }
  },
})

async function writeBackup(ctx: ActionCtx, userId: Id<"users">, kind: Doc<"backups">["kind"]) {
  const data: Snapshot = await ctx.runQuery(internal.backups.snapshot, { userId })
  const json = JSON.stringify(data, null, 2)
  const blob = new Blob([json], { type: "application/json" })
  const storageId = await ctx.storage.store(blob)
  await ctx.runMutation(internal.backups.record, {
    userId,
    kind,
    storageId,
    templateCount: data.templates.length,
    tagCount: data.tags.length,
    size: blob.size,
  })
}

/* ------------------------------------------------------------------ */
/*  Public API                                                         */
/* ------------------------------------------------------------------ */

export const currentUserId = internalQuery({
  args: {},
  handler: async (ctx) => (await getCurrentUser(ctx))?.user._id ?? null,
})

async function requireActionUser(ctx: ActionCtx): Promise<Id<"users">> {
  const userId = await ctx.runQuery(internal.backups.currentUserId, {})
  if (!userId) throw new ConvexError("Not signed in")
  return userId
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const current = await getCurrentUser(ctx)
    if (!current) return []
    const backups = await ctx.db
      .query("backups")
      .withIndex("by_owner_and_createdAt", (q) => q.eq("ownerId", current.user._id))
      .order("desc")
      .take(100)
    return await Promise.all(
      backups.map(async (backup) => ({ ...backup, url: await ctx.storage.getUrl(backup.storageId) }))
    )
  },
})

export const create = action({
  args: {},
  handler: async (ctx) => {
    const userId = await requireActionUser(ctx)
    await writeBackup(ctx, userId, "manual")
  },
})

export const remove = mutation({
  args: { id: v.id("backups") },
  handler: async (ctx, { id }) => {
    const { user } = await requireUser(ctx)
    const backup = await ctx.db.get(id)
    if (!backup || backup.ownerId !== user._id) throw new ConvexError("Backup not found")
    await ctx.storage.delete(backup.storageId)
    await ctx.db.delete(id)
  },
})

export const getOwned = internalQuery({
  args: { id: v.id("backups"), userId: v.id("users") },
  handler: async (ctx, { id, userId }) => {
    const backup = await ctx.db.get(id)
    return backup && backup.ownerId === userId ? backup : null
  },
})

async function readSnapshot(ctx: ActionCtx, storageId: Id<"_storage">): Promise<Snapshot> {
  const blob = await ctx.storage.get(storageId)
  if (!blob) throw new ConvexError("File not found")
  let data: unknown
  try {
    data = JSON.parse(await blob.text())
  } catch {
    throw new ConvexError("File is not valid JSON")
  }
  const snapshot = data as Partial<Snapshot>
  if (snapshot.app !== "open-expander" || !Array.isArray(snapshot.templates)) {
    throw new ConvexError("This is not an Open Expander backup")
  }
  return {
    app: "open-expander",
    version: Number(snapshot.version ?? 1),
    createdAt: Number(snapshot.createdAt ?? Date.now()),
    tags: Array.isArray(snapshot.tags) ? snapshot.tags : [],
    templates: snapshot.templates,
  }
}

/** Replace all templates with a backup. A safety backup is written first. */
export const restore = action({
  args: { id: v.id("backups") },
  handler: async (ctx, { id }): Promise<{ restored: number }> => {
    const userId = await requireActionUser(ctx)
    const backup = await ctx.runQuery(internal.backups.getOwned, { id, userId })
    if (!backup) throw new ConvexError("Backup not found")
    const data = await readSnapshot(ctx, backup.storageId)
    await writeBackup(ctx, userId, "pre-restore")
    return await ctx.runMutation(internal.backups.apply, { userId, data, mode: "replace" })
  },
})

/** Add templates from an uploaded backup file (does not delete anything). */
export const importFile = action({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{ restored: number }> => {
    const userId = await requireActionUser(ctx)
    try {
      const data = await readSnapshot(ctx, storageId)
      return await ctx.runMutation(internal.backups.apply, { userId, data, mode: "merge" })
    } finally {
      await ctx.storage.delete(storageId)
    }
  },
})

export const apply = internalMutation({
  args: { userId: v.id("users"), data: v.any(), mode: v.union(v.literal("replace"), v.literal("merge")) },
  handler: async (ctx, { userId, data, mode }) => {
    const snapshot = data as Snapshot
    const now = Date.now()

    const existingTemplates = await ctx.db
      .query("templates")
      .withIndex("by_owner_and_deletedAt", (q) => q.eq("ownerId", userId).eq("deletedAt", undefined))
      .take(5000)

    if (mode === "replace") {
      for (const template of existingTemplates) await ctx.db.patch(template._id, { deletedAt: now })
    }
    const takenShortcuts = new Set(mode === "merge" ? existingTemplates.map((t) => t.shortcut).filter(Boolean) : [])

    // Tags are matched by name.
    const tags = await ctx.db
      .query("tags")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .take(500)
    const tagIdByName = new Map(tags.map((tag) => [tag.name.toLowerCase(), tag._id]))
    for (const tag of snapshot.tags) {
      const name = String(tag.name ?? "").trim().slice(0, 40)
      if (!name || tagIdByName.has(name.toLowerCase())) continue
      const color = (TAG_COLORS as readonly string[]).includes(tag.color) ? tag.color : "gray"
      tagIdByName.set(name.toLowerCase(), await ctx.db.insert("tags", { ownerId: userId, name, color, createdAt: now }))
    }

    let restored = 0
    for (const raw of snapshot.templates.slice(0, 5000)) {
      if (raw.trashed) continue
      const title = String(raw.title ?? "Ohne Titel").slice(0, 200)
      let shortcut = normalizeShortcut(String(raw.shortcut ?? ""))
      if (shortcut && takenShortcuts.has(shortcut)) shortcut = ""
      if (shortcut) takenShortcuts.add(shortcut)
      const body = String(raw.body ?? "")
      const attachments = []
      for (const attachment of raw.attachments ?? []) {
        const storageId = ctx.db.system.normalizeId("_storage", String(attachment.storageId))
        if (storageId && (await ctx.db.system.get(storageId))) {
          attachments.push({
            storageId,
            name: String(attachment.name),
            type: String(attachment.type),
            size: Number(attachment.size),
          })
        }
      }
      await ctx.db.insert("templates", {
        ownerId: userId,
        title,
        shortcut,
        body,
        searchText: buildSearchText(title, shortcut, body),
        subject: raw.subject,
        to: raw.to,
        cc: raw.cc,
        bcc: raw.bcc,
        fromAlias: raw.fromAlias,
        attachments,
        tagIds: (raw.tags ?? [])
          .map((name) => tagIdByName.get(String(name).toLowerCase()))
          .filter((id): id is Id<"tags"> => Boolean(id)),
        createdAt: now,
        updatedAt: now,
        updatedBy: userId,
      })
      restored++
    }
    await ctx.db.patch(userId, { lastChangeAt: now })
    return { restored }
  },
})

/* ------------------------------------------------------------------ */
/*  Daily automatic backups                                            */
/* ------------------------------------------------------------------ */

export const usersNeedingBackup = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("users").paginate({ cursor, numItems: 100 })
    return {
      userIds: page.page
        .filter((user) => user.lastChangeAt !== undefined && (user.lastBackupAt ?? 0) < user.lastChangeAt)
        .map((user) => user._id),
      cursor: page.continueCursor,
      isDone: page.isDone,
    }
  },
})

export const runDaily = internalAction({
  args: {},
  handler: async (ctx) => {
    let cursor: string | null = null
    let count = 0
    for (;;) {
      const page: { userIds: Id<"users">[]; cursor: string; isDone: boolean } = await ctx.runQuery(
        internal.backups.usersNeedingBackup,
        { cursor }
      )
      for (const userId of page.userIds) {
        await writeBackup(ctx, userId, "auto")
        count++
      }
      if (page.isDone) break
      cursor = page.cursor
    }
    return count
  },
})
