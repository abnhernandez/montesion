
"use server"

import { createClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { createHash, randomUUID } from "node:crypto"
import { requireStaff } from "@/lib/auth/require-staff"

const EVENT_ID = "velada-juvenil-cielos-abiertos-2026"

const COOKIE_NAME = "ms_cielos_abiertos_attendance"

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY

  if (!url || !key) {
    throw new Error("Falta configurar DB en el servidor.")
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

function isValidToken(token: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    token,
  )
}

export async function obtenerResumenAsistencias() {
  await requireStaff()

  const supabase = getSupabaseAdmin()

  const { data, count, error } = await supabase
    .from("asistencias_eventos")
    .select("id", { count: "exact" })
    .eq("evento_id", "velada-juvenil-cielos-abiertos-2026")

  if (error) {
    console.error("Error consultando asistencias:", error)
    throw new Error("No pudimos obtener las asistencias.")
  }

  return {
    total: count ?? 0,
    registros: data ?? [],
  }
}

export async function obtenerEstadoAsistencia() {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value

  if (!token || !isValidToken(token)) {
    return false
  }

  const supabase = getSupabaseAdmin()

  const { data, error } = await supabase
    .from("asistencias_eventos")
    .select("id")
    .eq("evento_id", EVENT_ID)
    .eq("token_hash", hashToken(token))
    .maybeSingle()

  if (error) {
    console.error("Error consultando asistencia:", error)
    return false
  }

  return Boolean(data)
}

export async function confirmarAsistencia() {
  const cookieStore = await cookies()

  let token = cookieStore.get(COOKIE_NAME)?.value

  if (!token || !isValidToken(token)) {
    token = randomUUID()
  }

  const tokenHash = hashToken(token)

  const supabase = getSupabaseAdmin()

  const { data: existing, error: searchError } = await supabase
    .from("asistencias_eventos")
    .select("id")
    .eq("evento_id", EVENT_ID)
    .eq("token_hash", tokenHash)
    .maybeSingle()

  if (searchError) {
    throw new Error("No pudimos verificar tu confirmación.")
  }

  let alreadyConfirmed = Boolean(existing)

  if (!existing) {
    const { error } = await supabase
      .from("asistencias_eventos")
      .insert({
        evento_id: EVENT_ID,
        token_hash: tokenHash,
      })

    if (error && error.code !== "23505") {
      console.error("Error guardando asistencia:", error)
      throw new Error("No pudimos registrar tu asistencia.")
    }

    alreadyConfirmed = error?.code === "23505"
  }

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  })

  return {
    ok: true,
    alreadyConfirmed,
    message: "Tu asistencia está confirmada.",
  }
}