import { ConvexError, v } from "convex/values"

import { mutation } from "./_generated/server"
import { requireUser } from "./lib/auth"

const MAX_FILE_BYTES = 25 * 1024 * 1024

/** Step 1 of an upload: get a short-lived URL to POST the file to. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})

/**
 * Step 2: confirm the upload. Returns the public URL (for images in the
 * editor) and validates size/type.
 */
export const confirmUpload = mutation({
  args: { storageId: v.id("_storage"), kind: v.union(v.literal("image"), v.literal("attachment")) },
  handler: async (ctx, { storageId, kind }) => {
    await requireUser(ctx)
    const meta = await ctx.db.system.get(storageId)
    if (!meta) throw new ConvexError("Upload not found")
    if (meta.size > MAX_FILE_BYTES) {
      await ctx.storage.delete(storageId)
      throw new ConvexError("File is larger than 25 MB")
    }
    if (kind === "image" && !meta.contentType?.startsWith("image/")) {
      await ctx.storage.delete(storageId)
      throw new ConvexError("Only images are allowed")
    }
    const url = await ctx.storage.getUrl(storageId)
    if (!url) throw new ConvexError("Upload not found")
    return { url, size: meta.size, contentType: meta.contentType ?? "application/octet-stream" }
  },
})
