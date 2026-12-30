
"use server"

import { createSupabaseServerClient } from "@/lib/supabase/server"

type LoginResult =
  | {
      success: true
      requiresBiometric: true
    }
  | {
      success: false
      message: string
      confirmationRequired?: true
    }

const unavailable = {
  success: false,
  message: "El servicio de acceso no pudo completar la solicitud. Inténtalo más tarde.",
} as const

function loginFailure(error: { code?: string; status?: number } | null): LoginResult {
  // Solo diagnósticos del proveedor. Nunca registrar el correo, el formulario,
  // el texto completo del error ni la respuesta de sesión.
  const status = typeof error?.status === "number" ? error.status : null
  const code = error?.code
  const knownCodes = [
    "invalid_credentials", "email_not_confirmed", "email_provider_disabled",
    "over_request_rate_limit", "unexpected_failure", "request_timeout",
    "user_banned", "captcha_failed", "hook_timeout", "hook_timeout_after_retry",
  ]
  console.warn("[AUTH] member_login", {
    status, code: code && knownCodes.includes(code) ? code : error ? "other" : "incomplete_session",
  })

  if (status === 429 || code === "over_request_rate_limit") {
    return { success: false, message: "Demasiados intentos. Inténtalo más tarde." }
  }
  if (code === "email_not_confirmed") {
    return { success: false, confirmationRequired: true, message: "Debes confirmar tu correo electrónico." }
  }
  if (code === "invalid_credentials" || code === "user_banned") {
    return { success: false, message: "No se pudo iniciar sesión. Revisa el correo y la contraseña de tu cuenta de miembro." }
  }
  return unavailable
}

export async function signInWithCredentials(
  formData: FormData,
): Promise<LoginResult> {
  const rawEmail = formData.get("email")
  const rawPassword = formData.get("password")

  if (
    typeof rawEmail !== "string" ||
    typeof rawPassword !== "string"
  ) {
    return {
      success: false,
      message: "Credenciales inválidas.",
    }
  }

  const email = rawEmail.trim()
  const password = rawPassword

  if (
    !email ||
    !/^[^\s@]+@[^\s@]+$/.test(email) ||
    email.length > 254 ||
    !password ||
    password.length > 4096
  ) {
    return {
      success: false,
      message: "Introduce el correo electrónico y la contraseña de tu cuenta de miembro.",
    }
  }

  try {
    const supabase = await createSupabaseServerClient()

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      })

    if (error || !data.user || !data.session) {
      return loginFailure(error)
    }

    if (!data.user.email_confirmed_at) {
      await supabase.auth.signOut({
        scope: "local",
      })

      return {
        success: false,
        confirmationRequired: true,
        message:
          "Debes confirmar tu correo electrónico.",
      }
    }

    // Primer factor completado.
    // La sesión todavía requiere autorización biométrica.
    // No redirigir ni devolver los tokens al cliente.

    return {
      success: true,
      requiresBiometric: true,
    }
  } catch {
    console.error("[AUTH] member_login unavailable")
    return unavailable
  }
}
