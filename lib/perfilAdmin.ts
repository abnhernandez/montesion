import "server-only"

import { randomUUID, createHash } from "node:crypto"
import bcrypt from "bcryptjs"
import { createAdminDb } from "@/lib/supabase/admin"
import { accountName } from "@/lib/usuariosAdmin"

function digest(data: Buffer | string) {
  return createHash("sha256").update(data).digest("hex")
}

export async function adminProfileInput(kind: string, form: FormData, admin: string) {
  if (kind === "admin.profile") return accountName(form)
  const db = createAdminDb()
  if (kind === "admin.password") {
    const old = String(form.get("password_actual") ?? "")
    const next = String(form.get("password_nueva") ?? "")
    if (next.length < 12 || bcrypt.truncates(next) || old.length > 1024 || next !== form.get("password_confirmar") || next === old)
      throw new Error("Confirma una contraseña nueva de al menos 12 caracteres y hasta 72 bytes.")
    const { data } = await db.from("admin_users").select("password_hash").eq("user_id", admin).single()
    if (!data?.password_hash || !await bcrypt.compare(old, data.password_hash)) throw new Error("La contraseña actual es incorrecta.")
    return { previous: digest(data.password_hash), hash: await bcrypt.hash(next, 12) }
  }
  const file = form.get("avatar")
  if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024)
    throw new Error("Selecciona una imagen de hasta 2 MB.")
  const bytes = Buffer.from(await file.arrayBuffer())
  const ext = file.type === "image/jpeg" && bytes.subarray(0, 3).equals(Buffer.from([255,216,255])) ? "jpg"
    : file.type === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? "png"
    : file.type === "image/webp" && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP" ? "webp" : null
  if (!ext) throw new Error("Selecciona una imagen JPG, PNG o WebP válida.")
  const path = `admin-avatars/${admin}/${randomUUID()}.${ext}`
  const url = db.storage.from("media").getPublicUrl(path).data.publicUrl
  return { url, filename: file.name, size: file.size, attachment: { path, digest: digest(bytes), mime: file.type } }
}
