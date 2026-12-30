import "server-only"

import { createClient, type AuthError } from "@supabase/supabase-js"

type EmailRequest =
  | { type: "signup"; email: string; password: string; name: string }
  | { type: "resend" | "enrollment" | "recovery"; email: string }

type Failure = { success: false; message: string }

export const registrationClosed: Failure = {
  success: false,
  message: "El registro de miembros está cerrado. Si ya tienes cuenta, inicia sesión con tu correo.",
}

// La sesión de una prueba de correo nunca debe sustituir la sesión SSR.
export function createIsolatedAuthClient(transport?: typeof fetch) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error("Supabase no está configurado.")

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: transport },
  })
}

const messages: Record<string, string> = {
  over_email_send_rate_limit: "Se alcanzó el límite de envíos de correo. Espera antes de solicitar otro código.",
  over_request_rate_limit: "Demasiadas solicitudes. Espera antes de solicitar otro código.",
  email_address_invalid: "Revisa la dirección de correo e inténtalo de nuevo.",
  email_address_not_authorized: "El servicio de correo no admite envíos a esta dirección. Contacta con soporte.",
  email_provider_disabled: "El envío de códigos por correo está desactivado. Contacta con soporte.",
  otp_disabled: "El envío de códigos por correo está desactivado. Contacta con soporte.",
  weak_password: "Elige una contraseña más segura para continuar.",
  captcha_failed: "No se pudo validar la solicitud. Actualiza la página e inténtalo de nuevo.",
  email_send_failed: "No se pudo enviar el código por correo. Inténtalo más tarde. Si el problema continúa, contacta con soporte.",
}

const accountErrors = new Set(["user_not_found", "user_banned", "user_already_exists", "email_exists"])

function failureReason(error: AuthError | null) {
  const code = error?.code
  if (code && (Object.hasOwn(messages, code) || code === "signup_disabled")) return code
  if (error?.status === 429) return "over_request_rate_limit"
  // auth-js puede omitir el código del proveedor en errores HTTP 5xx.
  if (/^Error sending (confirmation|magic link|recovery) email/i.test(error?.message ?? "")) {
    return "email_send_failed"
  }
  return "unavailable"
}

function deliveryFailure(
  type: EmailRequest["type"],
  error: AuthError | null,
  requestId: string | null,
): Failure | null {
  const status = error?.status ?? null

  // Conservar la misma respuesta pública para cuentas ausentes, bloqueadas o ya confirmadas.
  if (type !== "enrollment" && error?.code && accountErrors.has(error.code)) {
    return null
  }

  // Nunca registrar el mensaje original, el cuerpo de la petición ni el correo.
  const reason = failureReason(error)
  console.warn("[AUTH] email_otp", { type, status, reason, requestId })

  if (type === "signup" && (reason === "signup_disabled" || reason === "email_provider_disabled")) {
    return registrationClosed
  }

  const message = messages[reason] ?? "No se pudo procesar la solicitud del código. Inténtalo más tarde."
  const reference = requestId && status && status >= 500 ? ` Referencia ${requestId.slice(-8)}.` : ""
  return { success: false, message: message + reference }
}

// Una sola petición por intento. Reintentar automáticamente puede invalidar el código anterior.
export async function requestEmailCode(request: EmailRequest): Promise<Failure | null> {
  const { type, email } = request
  let requestId: string | null = null
  try {
    const { auth } = createIsolatedAuthClient(async (url, init) => {
      const response = await fetch(url, init)
      const id = response.headers.get("sb-request-id")
      if (id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) requestId = id
      return response
    })

    if (type === "signup") {
      const { data, error } = await auth.signUp({
        email,
        password: request.password,
        options: { data: { full_name: request.name } },
      })
      if (error) return deliveryFailure(type, error, requestId)
      if (data.session) {
        await auth.signOut({ scope: "local" })
        return { success: false, message: "La confirmación obligatoria del correo no está configurada." }
      }
      return null
    }

    const { error } = type === "resend"
      ? await auth.resend({ type: "signup", email })
      : type === "recovery"
        ? await auth.resetPasswordForEmail(email)
        : await auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
    return error ? deliveryFailure(type, error, requestId) : null
  } catch {
    return deliveryFailure(type, null, requestId)
  }
}
