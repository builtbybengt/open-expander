import type { Id } from "@workspace/backend/convex/_generated/dataModel"

/** Upload a file to Convex storage via a pre-signed URL. */
export async function uploadFile(uploadUrl: string, file: Blob): Promise<Id<"_storage">> {
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  })
  if (!response.ok) throw new Error("Upload fehlgeschlagen")
  const { storageId } = (await response.json()) as { storageId: Id<"_storage"> }
  return storageId
}
