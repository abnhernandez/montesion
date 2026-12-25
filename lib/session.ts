import "server-only"

import { cookies, headers } from "next/headers"
import { connection } from "next/server"
import { randomBytes, createHash } from "node:crypto"
import { createAdminDb } from "@/lib/supabase/admin"
import { BIOMETRIC_CONFIG } from "@/lib/biometric/config"

const COOKIE_NAME = "montesion_admin_session"
const TOKEN_PATTERN = /^[a-f0-9]{64}$/

export type AdminDevice = { id: string; createdAt: string; lastUsed: string | null; current: boolean }
type PasswordState = {
  user_id: string
  sessionId: string
  username: string
  registered: boolean
  enrollAllowed: boolean
}
type Authorized = PasswordState & {
  verified: true
  mustChange: false
  nombre: string | null
  email: string | null
  created_at: string
  activo: true
  devices: AdminDevice[]
}
type State = Authorized | (PasswordState & (
  { verified: false; mustChange: boolean } | { verified: true; mustChange: true }
))

export async function assertAdminOrigin() {
  const origin = (await headers()).get("origin")
  const { origin: expected, rpID, rpName } = BIOMETRIC_CONFIG
  if (!origin || origin !== expected || !rpID || !rpName) throw new Error("Origen administrativo inválido.")
  const url = new URL(origin)
  if (url.origin !== expected || (url.hostname !== rpID && !url.hostname.endsWith("." + rpID)) ||
      (url.protocol !== "https:" && (process.env.NODE_ENV === "production" || url.hostname !== "localhost"))) {
    throw new Error("Configuración de acceso administrativo inválida.")
  }
}

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex")
}

async function tokenHash() {
  const token = (await cookies()).get(COOKIE_NAME)?.value
  return token && TOKEN_PATTERN.test(token) ? digest(token) : null
}

// El token solo se entrega al navegador si la transacción acepta el cambio.
export async function rotateAdminToken(verified: boolean, commit: (hash: string) => Promise<boolean>) {
  const token = randomBytes(32).toString("hex")
  if (!await commit(digest(token))) return false
  const jar = await cookies()
  jar.set(COOKIE_NAME, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/",
    maxAge: verified ? 8 * 3600 : 600,
  })
  return true
}

// Solo desde adminLogin tras comparar el hash. La RPC comprueba que no cambió.
export async function createAdminSession(username: string, passwordHash: string) {
  const old = await tokenHash()
  return rotateAdminToken(false, async (token) => {
    const { data, error } = await createAdminDb().rpc("admin_open_session", {
      p_username: username, p_version: digest(passwordHash), p_token: token, p_old: old,
    })
    if (error) throw new Error("No se pudo crear la sesión.")
    return data === true
  })
}

export async function readAdminContext() {
  await connection()
  const token = await tokenHash()
  if (!token) return null
  const { data, error } = await createAdminDb().rpc("admin_session_state", { p_token: token })
  // Una cookie anterior al despliegue no acredita una sesión administrativa.
  // El perfil de miembro aún puede validar su propia sesión de Supabase.
  if (error?.code === "PGRST202") return null
  if (error) throw new Error("No se pudo consultar la sesión administrativa.")
  if (!data || typeof data.verified !== "boolean" || typeof data.mustChange !== "boolean" ||
      !data.sessionId || !data.user_id || !data.username) return null
  return { token, state: data as State }
}

export async function getAdminSession(): Promise<Authorized | null> {
  const state = (await readAdminContext())?.state
  return state?.verified && !state.mustChange && state.activo ? state : null
}

export async function deleteAdminSession() {
  await assertAdminOrigin()
  const token = await tokenHash()
  if (token) {
    const { error } = await createAdminDb().rpc("admin_close_session", { p_token: token })
    if (error) throw new Error("No se pudo revocar la sesión administrativa.")
  }
  const jar = await cookies()
  jar.delete(COOKIE_NAME)
}
