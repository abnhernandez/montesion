"use server"

import { createClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { createHash, randomUUID } from "node:crypto"

import { requireStaff } from "@/lib/auth/require-staff"

// ─────────────────────────────────────────────
// CONFIGURACIÓN
// ─────────────────────────────────────────────

const EVENT_ID = "velada-juvenil-cielos-abiertos-2026"
const TABLE_NAME = "asistencias_eventos"

const COOKIE_NAME = "ms_cielos_abiertos_attendance"
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

const LOCATION_DECIMALS = 2

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

export type AttendanceDevice = {
  device_type: string | null
  device_brand: string | null
  device_model: string | null
  operating_system: string | null
  browser: string | null
}

export type AttendanceLocation = {
  latitude: number
  longitude: number
  accuracy: number
}

export type AttendanceMetadata = {
  device?: AttendanceDevice | null
  location?: AttendanceLocation | null
}

export type AttendanceRecord = {
  id: string | number
  evento_id: string

  device_type: string | null
  device_brand: string | null
  device_model: string | null
  operating_system: string | null
  browser: string | null

  latitude: number | null
  longitude: number | null
  location_accuracy: number | null
  location_captured_at: string | null
}

export type AttendanceSummary = {
  total: number
  registros: AttendanceRecord[]
}

export type AttendanceResult = {
  ok: boolean
  alreadyConfirmed: boolean
  message: string
}

// ─────────────────────────────────────────────
// SUPABASE ADMIN
// ─────────────────────────────────────────────

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY

  if (!url || !key) {
    throw new Error(
      "Falta configurar la base de datos en el servidor.",
    )
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}

// ─────────────────────────────────────────────
// TOKEN SECURITY
// ─────────────────────────────────────────────

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex")
}

function isValidToken(
  token: unknown,
): token is string {
  return (
    typeof token === "string" &&
    UUID_REGEX.test(token)
  )
}

// ─────────────────────────────────────────────
// METADATA VALIDATION
// ─────────────────────────────────────────────

function sanitizeText(
  value: unknown,
  maxLength = 120,
): string | null {
  if (typeof value !== "string") {
    return null
  }

  const sanitized = value
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength)

  return sanitized || null
}

function isValidLocation(
  location: unknown,
): location is AttendanceLocation {
  if (!location || typeof location !== "object") {
    return false
  }

  const value = location as Partial<AttendanceLocation>

  return (
    typeof value.latitude === "number" &&
    typeof value.longitude === "number" &&
    typeof value.accuracy === "number" &&

    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    Number.isFinite(value.accuracy) &&

    value.latitude >= -90 &&
    value.latitude <= 90 &&

    value.longitude >= -180 &&
    value.longitude <= 180 &&

    value.accuracy >= 0
  )
}

function roundCoordinate(value: number): number {
  const factor = 10 ** LOCATION_DECIMALS

  return Math.round(value * factor) / factor
}

function sanitizeMetadata(
  metadata?: AttendanceMetadata,
) {
  const device = metadata?.device
  const location = metadata?.location

  const safeLocation = isValidLocation(location)
    ? {
        latitude: roundCoordinate(location.latitude),
        longitude: roundCoordinate(location.longitude),

        // Margen aproximado que incluye el redondeo.
        location_accuracy: Math.ceil(
          location.accuracy + 800,
        ),

        location_captured_at: new Date().toISOString(),
      }
    : {
        latitude: null,
        longitude: null,
        location_accuracy: null,
        location_captured_at: null,
      }

  return {
    device_type: sanitizeText(device?.device_type, 40),
    device_brand: sanitizeText(device?.device_brand, 80),
    device_model: sanitizeText(device?.device_model),
    operating_system: sanitizeText(device?.operating_system),
    browser: sanitizeText(device?.browser),

    ...safeLocation,
  }
}

// ─────────────────────────────────────────────
// ADMIN · RESUMEN DE ASISTENCIAS
// ─────────────────────────────────────────────

export async function obtenerResumenAsistencias():
  Promise<AttendanceSummary> {
  await requireStaff()

  const supabase = getSupabaseAdmin()

  const { data, count, error } = await supabase
    .from(TABLE_NAME)
    .select(
      `
        id,
        evento_id,
        device_type,
        device_brand,
        device_model,
        operating_system,
        browser,
        latitude,
        longitude,
        location_accuracy,
        location_captured_at
      `,
      {
        count: "exact",
      },
    )
    .eq("evento_id", EVENT_ID)
    .order("id", {
      ascending: true,
    })

  if (error) {
    console.error(
      "[Attendance] Error consultando resumen:",
      error.message,
    )

    throw new Error(
      "No pudimos obtener las asistencias.",
    )
  }

  return {
    total: count ?? 0,
    registros: (data ?? []) as AttendanceRecord[],
  }
}

// ─────────────────────────────────────────────
// PUBLIC · ESTADO DE ASISTENCIA
// ─────────────────────────────────────────────

export async function obtenerEstadoAsistencia():
  Promise<boolean> {
  const cookieStore = await cookies()

  const token = cookieStore.get(COOKIE_NAME)?.value

  if (!isValidToken(token)) {
    return false
  }

  const supabase = getSupabaseAdmin()

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select("id")
    .eq("evento_id", EVENT_ID)
    .eq("token_hash", hashToken(token))
    .maybeSingle()

  if (error) {
    console.error(
      "[Attendance] Error consultando estado:",
      error.message,
    )

    throw new Error(
      "No pudimos verificar el estado de tu asistencia.",
    )
  }

  return Boolean(data)
}

// ─────────────────────────────────────────────
// PUBLIC · CONFIRMAR ASISTENCIA
// ─────────────────────────────────────────────

export async function confirmarAsistencia(
  metadata?: AttendanceMetadata,
): Promise<AttendanceResult> {
  const cookieStore = await cookies()

  const currentToken =
    cookieStore.get(COOKIE_NAME)?.value

  const token = isValidToken(currentToken)
    ? currentToken
    : randomUUID()

  const tokenHash = hashToken(token)

  const supabase = getSupabaseAdmin()

  // Verificar si existe una confirmación anterior.

  const {
    data: existing,
    error: searchError,
  } = await supabase
    .from(TABLE_NAME)
    .select("id")
    .eq("evento_id", EVENT_ID)
    .eq("token_hash", tokenHash)
    .maybeSingle()

  if (searchError) {
    console.error(
      "[Attendance] Error verificando confirmación:",
      searchError.message,
    )

    throw new Error(
      "No pudimos verificar tu confirmación.",
    )
  }

  let alreadyConfirmed = Boolean(existing)

  // Crear el registro únicamente si no existe.

  if (!existing) {
    const safeMetadata = sanitizeMetadata(metadata)

    const { error } = await supabase
      .from(TABLE_NAME)
      .insert({
        evento_id: EVENT_ID,
        token_hash: tokenHash,

        ...safeMetadata,
      })

    if (error) {
      if (error.code !== "23505") {
        console.error(
          "[Attendance] Error guardando confirmación:",
          error.message,
        )

        throw new Error(
          "No pudimos registrar tu asistencia.",
        )
      }

      // Comprobar que el conflicto corresponde
      // realmente al mismo evento y token.

      const {
        data: duplicate,
        error: duplicateError,
      } = await supabase
        .from(TABLE_NAME)
        .select("id")
        .eq("evento_id", EVENT_ID)
        .eq("token_hash", tokenHash)
        .maybeSingle()

      if (duplicateError || !duplicate) {
        throw new Error(
          "No pudimos verificar tu confirmación.",
        )
      }

      alreadyConfirmed = true
    }
  }

  // Conservar compatibilidad con las cookies anteriores.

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