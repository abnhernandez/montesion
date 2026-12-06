import "server-only";

import { getSupabasePublicClient } from "@/lib/supabase-public";

const CAMP_DOCUMENTS_BUCKET =
  process.env.CAMP_STORAGE_BUCKET ?? "camp-documents";

function sanitizeFileName(fileName: string) {
  const extension = fileName.includes(".")
    ? fileName.split(".").pop()?.toLowerCase() ?? "bin"
    : "bin";

  return `${crypto.randomUUID()}.${extension.replace(/[^a-z0-9]/g, "") || "bin"}`;
}

export async function uploadGuardianIdentification(file: File, ticketId: string) {
  const supabase = getSupabasePublicClient();
  const storagePath = `campamento-monte-sion-2026/guardian-ids/${ticketId}/${sanitizeFileName(
    file.name
  )}`;
  const fileBytes = await file.arrayBuffer();
  const { error } = await supabase.storage
    .from(CAMP_DOCUMENTS_BUCKET)
    .upload(storagePath, fileBytes, {
      upsert: false,
      contentType: file.type || "application/octet-stream",
    });

  if (error) {
    throw new Error(
      `No se pudo subir la identificacion del tutor: ${error.message}`
    );
  }

  return storagePath;
}
