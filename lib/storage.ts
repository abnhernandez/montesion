import "server-only";

import { createHash } from "node:crypto";
import type { OperationKind } from "@/lib/biometric/operation-types";
import { createAdminDb } from "@/lib/supabase/admin";

const CAMP_DOCUMENTS_BUCKET =
  process.env.CAMP_STORAGE_BUCKET ?? "camp-documents";

function sanitizeFileName(fileName: string) {
  const extension = fileName.includes(".")
    ? fileName.split(".").pop()?.toLowerCase() ?? "bin"
    : "bin";

  return `${crypto.randomUUID()}.${extension.replace(/[^a-z0-9]/g, "") || "bin"}`;
}

export async function guardianAttachment(file: File, ticketId: string) {
  return {
    path: `campamento-monte-sion-2026/guardian-ids/${ticketId}/${sanitizeFileName(file.name)}`,
    digest: createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex"),
    mime: file.type, filename: file.name,
  }
}

export async function uploadAuthorizedFile(kind: OperationKind, descriptor: unknown, bytes: Buffer) {
  const file = descriptor as {path: string; mime: string; digest: string}
  const avatar = kind === "admin.avatar"
  if ((!avatar && kind !== "camp.register") ||
      !file.path.startsWith(avatar ? "admin-avatars/" : "campamento-monte-sion-2026/guardian-ids/") ||
      file.path.includes("..") || !bytes.length || bytes.length > (avatar ? 2 : 5) * 1024 * 1024 ||
      createHash("sha256").update(bytes).digest("hex") !== file.digest) throw new Error("Archivo inválido.")
  const storage = createAdminDb().storage.from(avatar ? "media" : CAMP_DOCUMENTS_BUCKET)
  const { error } = await storage.upload(file.path, bytes, { upsert: false, contentType: file.mime })
  if (error) throw new Error("No se pudo guardar el archivo.")
  return async () => { await storage.remove([file.path]) }
}
