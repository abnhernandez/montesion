import "server-only"

import { createHmac, randomBytes } from "node:crypto"
import { optionalAdminEmail } from "@/lib/admin-email"
import bcrypt from "bcryptjs"
import { readId } from "@/lib/configuracionAdmin"

// La semilla solo sale de la transacción consumida. La clave temporal
// no se almacena en el desafío, la auditoría ni el historial.
export function temporaryPassword(seed: string) {
  const key = process.env.ADMIN_SESSION_SECRET
  if (!key || key.length < 32) throw new Error("Revisa la configuración administrativa.")
  return createHmac("sha256", key).update("monte-sion/admin/reset/v1:" + seed).digest("base64url")
}

export function accountName(form: FormData) {
  const nombre = String(form.get("nombre") ?? "").trim()
  const username = String(form.get("username") ?? "").trim().toLowerCase()
  if (nombre.length < 2 || nombre.length > 120 || !/^[a-z0-9._-]{3,40}$/.test(username))
    throw new Error("Nombre o usuario no válido.")
  return { nombre, username, email: optionalAdminEmail(form.get("email")) }
}

export async function accountInput(kind: string, form: FormData) {
  if (kind === "admin.create") {
    const name = accountName(form)
    const seed = randomBytes(32).toString("hex")
    return { ...name, seed, hash: await bcrypt.hash(temporaryPassword(seed), 12) }
  }
  if (kind === "admin.enroll") return {}
  if (kind === "admin.revoke") return { id: readId(form, "device_id") }
  const id = readId(form, "user_id")
  if (["admin.unlink","admin.activate","admin.revoke_all"].includes(kind)) return { id }
  if (kind === "admin.link") {
    const email = optionalAdminEmail(form.get("email"))
    if (!email) throw new Error("Correo inválido.")
    return { id, email }
  }
  const op = String(form.get("operacion") ?? "")
  if (!["suspender","bloquear","activar","restablecer","eliminar"].includes(op)) throw new Error("Operación inválida.")
  const reason = String(form.get("motivo") ?? "").trim().slice(0, 500) || null
  let until = null
  if (op === "suspender") {
    const date = new Date(String(form.get("hasta") ?? "") + ":00-06:00")
    if (!Number.isFinite(date.getTime()) || date <= new Date()) throw new Error("Fecha de suspensión inválida.")
    until = date.toISOString()
  }
  const seed = op === "restablecer" ? randomBytes(32).toString("hex") : null
  return { id, op, reason, until, seed, hash: seed ? await bcrypt.hash(temporaryPassword(seed), 12) : null }
}
