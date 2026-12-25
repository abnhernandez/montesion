import "server-only"

import type { JwtPayload } from "@supabase/supabase-js"

import { createSupabaseServerClient } from "@/lib/supabase/server"

export function hasPasswordMethod(amr: JwtPayload["amr"]) {
  if (!Array.isArray(amr)) return false

  return amr.some(
    (entry) => (typeof entry === "string" ? entry : entry?.method) === "password",
  )
}

export async function requirePasswordSession() {
  const supabase = await createSupabaseServerClient()

  const { data: claimData, error: claimError } =
    await supabase.auth.getClaims()

  const claims = claimData?.claims

  if (
    claimError ||
    !claims ||
    typeof claims.sub !== "string" ||
    typeof claims.session_id !== "string"
  ) {
    throw new Error("Debes iniciar sesión.")
  }

  const { data: { user }, error: userError } =
    await supabase.auth.getUser()

  if (
    userError ||
    !user ||
    user.id !== claims.sub ||
    !user.email_confirmed_at
  ) {
    throw new Error("Debes iniciar sesión con un correo confirmado.")
  }

  if (!hasPasswordMethod(claims.amr)) {
    throw new Error("Inicia sesión con tu correo y contraseña.")
  }

  return {
    supabase,
    user,
    sessionId: claims.session_id,
  }
}

export type PasswordSession = Awaited<
  ReturnType<typeof requirePasswordSession>
>

export async function isBiometricSessionVerified(
  session: PasswordSession,
) {
  const { data, error } = await session.supabase.rpc(
    "biometric_session_is_verified",
  )

  if (error) {
    console.error("[BIOMETRIC] Session verification", {
      code: error.code,
      message: error.message,
    })
    throw new Error("No se pudo verificar la sesión.")
  }

  return data === true
}

// Sesiones de miembros, escuela y personal de Supabase Auth.
// El panel administrativo usa exclusivamente lib/session.ts.
// No es una Server Action pública.
export async function requireBiometricSession() {
  const session = await requirePasswordSession()

  if (!(await isBiometricSessionVerified(session))) {
    throw new Error("Debes completar la verificación biométrica.")
  }

  return {
    user: session.user,
    sessionId: session.sessionId,
    supabase: session.supabase,
  }
}
