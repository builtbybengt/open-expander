import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export const tagColorValidator = v.union(
  v.literal("gray"),
  v.literal("red"),
  v.literal("orange"),
  v.literal("amber"),
  v.literal("green"),
  v.literal("teal"),
  v.literal("blue"),
  v.literal("violet"),
  v.literal("pink")
)

export const settingsValidator = v.object({
  blocklist: v.array(v.string()),
  expandKey: v.union(v.literal("tab"), v.literal("space"), v.literal("enter")),
  bubbleEnabled: v.boolean(),
  contextMenuEnabled: v.boolean(),
  gmailSidebarEnabled: v.boolean(),
  searchHotkey: v.string(),
})

export const attachmentValidator = v.object({
  storageId: v.id("_storage"),
  name: v.string(),
  type: v.string(),
  size: v.number(),
})

export const permissionValidator = v.union(v.literal("view"), v.literal("edit"))

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.string(),
    imageUrl: v.optional(v.string()),
    settings: v.optional(settingsValidator),
    lastBackupAt: v.optional(v.number()),
    lastChangeAt: v.optional(v.number()),
  })
    .index("by_tokenIdentifier", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  templates: defineTable({
    ownerId: v.id("users"),
    title: v.string(),
    shortcut: v.string(),
    /** Rich-text HTML with template tags. */
    body: v.string(),
    /** Lowercase title + shortcut + plain body, for search. */
    searchText: v.string(),
    subject: v.optional(v.string()),
    to: v.optional(v.string()),
    cc: v.optional(v.string()),
    bcc: v.optional(v.string()),
    fromAlias: v.optional(v.string()),
    attachments: v.array(attachmentValidator),
    tagIds: v.array(v.id("tags")),
    /** Set when moved to the trash. */
    deletedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    updatedBy: v.optional(v.id("users")),
  })
    .index("by_owner_and_deletedAt", ["ownerId", "deletedAt"])
    .index("by_deletedAt", ["deletedAt"])
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["ownerId", "deletedAt"],
    }),

  tags: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    color: tagColorValidator,
    createdAt: v.number(),
  }).index("by_owner", ["ownerId"]),

  /** A template shared with a team (Clerk organization) or a single person. */
  templateShares: defineTable({
    templateId: v.id("templates"),
    ownerId: v.id("users"),
    kind: v.union(v.literal("team"), v.literal("user")),
    orgId: v.optional(v.string()),
    orgName: v.optional(v.string()),
    email: v.optional(v.string()),
    permission: permissionValidator,
    createdAt: v.number(),
  })
    .index("by_template", ["templateId"])
    .index("by_orgId", ["orgId"])
    .index("by_email", ["email"]),

  /** Per-user usage, so every user gets their own "recently used" list. */
  usage: defineTable({
    userId: v.id("users"),
    templateId: v.id("templates"),
    count: v.number(),
    lastUsedAt: v.number(),
  })
    .index("by_user_and_lastUsedAt", ["userId", "lastUsedAt"])
    .index("by_user_and_template", ["userId", "templateId"])
    .index("by_template", ["templateId"]),

  /** Personal API keys for the MCP endpoint. Only a SHA-256 hash is stored. */
  apiKeys: defineTable({
    userId: v.id("users"),
    name: v.string(),
    /** First characters of the key, shown in the UI to tell keys apart. */
    prefix: v.string(),
    hash: v.string(),
    /** Active Clerk organization when the key was created (for team shares). */
    orgId: v.optional(v.string()),
    createdAt: v.number(),
    lastUsedAt: v.optional(v.number()),
  })
    .index("by_hash", ["hash"])
    .index("by_user", ["userId"]),

  backups: defineTable({
    ownerId: v.id("users"),
    kind: v.union(v.literal("auto"), v.literal("manual"), v.literal("pre-restore")),
    storageId: v.id("_storage"),
    templateCount: v.number(),
    tagCount: v.number(),
    size: v.number(),
    createdAt: v.number(),
  }).index("by_owner_and_createdAt", ["ownerId", "createdAt"]),
})
