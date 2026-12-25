"use server"

import { createClient } from "@supabase/supabase-js"

import { createSupabaseServerClient } from "@/lib/supabase/server"
import { createAdminDb } from "@/lib/supabase/admin"
import { hasPasswordMethod, requirePasswordSession } from "@/lib/biometric/session"

type Failure = {
  success: false
  message: string
}

type RegistrationResult =
  | Failure
  | { success: true; email: string }

type ConfirmationResult =
  | Failure
  | { success: true; next: "enroll" | "verify" }

type SimpleResult =
  | Failure
  | { success: true }

const ENROLLMENT_DURATION = 10 * 60 * 1000
const registrationClosed: Failure = {
  success: false,
  message: "El registro de miembros está cerrado. Si ya tienes cuenta, inicia sesión con tu correo.",
}
const confirmationUnavailable: Failure = {
  success: false,
  message: "La confirmación por correo no está disponible. Intenta registrarte más tarde.",
}

// Comprobar antes de signUp. Con confirmación automática Supabase crearía
// una cuenta sin enviar el código que autoriza el primer dispositivo.
async function registrationBlock(): Promise<Failure | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return confirmationUnavailable

  const response = await fetch(url.replace(/\/$/, "") + "/auth/v1/settings", {
    headers: { apikey: key },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) {
    console.warn("[REGISTER] settings unavailable", response.status)
    return confirmationUnavailable
  }
  const settings = await response.json()
  if (settings.disable_signup === true || settings.external?.email === false) {
    console.warn("[REGISTER] signup_disabled")
    return registrationClosed
  }
  if (settings.mailer_autoconfirm !== false) {
    console.warn("[REGISTER] email confirmation required")
    return confirmationUnavailable
  }
  return null
}

function readText(formData: FormData, key: string) {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function validEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function validCode(code: string) {
  return /^\d{6,10}$/.test(code)
}

// Cliente efímero para confirmar exclusivamente el correo.
// No escribe cookies, no conserva ni devuelve la sesión OTP al navegador.
function createEmailProofClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    throw new Error("Supabase no está configurado.")
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}

async function hasCredential(userId: string) {
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id")
    .eq("user_id", userId)
    .limit(1)

  if (error) {
    console.error("[REGISTER] Credential lookup failed", {
      code: error.code,
    })
    throw new Error("No se pudo consultar la seguridad.")
  }

  return Boolean(data?.length)
}

async function verifyEmailCode(email: string, token: string) {
  const proofClient = createEmailProofClient()

  const { data, error } = await proofClient.auth.verifyOtp({
    email,
    token,
    type: "email",
  })

  if (error || !data.user || !data.session) {
    return null
  }

  try {
    if (!data.user.email_confirmed_at) return null

    return { userId: data.user.id }
  } finally {
    // Revoca únicamente la sesión temporal de confirmación.
    // La sesión de contraseña utilizada por la aplicación es otra.
    try {
      const { error: logoutError } = await proofClient.auth.signOut({
        scope: "local",
      })

      if (logoutError) {
        console.warn("[REGISTER] Could not revoke temporary OTP session")
      }
    } catch {
      console.warn("[REGISTER] Could not revoke temporary OTP session")
    }
  }
}

// Solo se llama después de una prueba de correo válida y una sesión
// de contraseña verificada. No es una Server Action exportada.
async function grantEnrollment(userId: string, sessionId: string) {
  if (await hasCredential(userId)) {
    return "verify" as const
  }

  const admin = createAdminDb()
  const now = Date.now()

  const { error } = await admin
    .from("biometric_enrollment_grants")
    .upsert(
      {
        user_id: userId,
        session_id: sessionId,
        created_at: new Date(now).toISOString(),
        expires_at: new Date(now + ENROLLMENT_DURATION).toISOString(),
      },
      { onConflict: "session_id" },
    )

  if (error) {
    console.error("[REGISTER] Enrollment grant failed", {
      code: error.code,
    })

    throw new Error("No se pudo autorizar el registro biométrico.")
  }

  return "enroll" as const
}

export async function registerAccount(
  formData: FormData,
): Promise<RegistrationResult> {
  const name = readText(formData, "name").trim()
  const email = readText(formData, "email").trim()
  const password = readText(formData, "password")
  const confirmPassword = readText(formData, "confirmPassword")

  if (
    !name ||
    name.length > 100 ||
    !validEmail(email) ||
    password.length < 8 ||
    password.length > 4096 ||
    password !== confirmPassword
  ) {
    return {
      success: false,
      message: "Revisa los datos y confirma que las contraseñas coincidan.",
    }
  }

  try {
    const blocked = await registrationBlock()
    if (blocked) return blocked
    const supabase = createEmailProofClient()

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
      },
    })

    if (error) {
      console.warn("[REGISTER] Signup failed", {
        code: error.code,
        status: error.status,
      })

      if (error.code === "signup_disabled" || error.code === "email_provider_disabled") {
        return registrationClosed
      }
      if (error.code === "email_address_not_authorized") {
        return { success: false, message: "El servicio de correo no admite envíos a esta dirección. Contacta con soporte." }
      }

      return {
        success: false,
        message: error.status === 429
          ? "Demasiados intentos. Espera y vuelve a intentarlo."
          : "No se pudo completar la solicitud de registro.",
      }
    }

    // El flujo exige confirmación por correo. Si Supabase la tiene
    // desactivada, no continuar ni emitir una autorización biométrica.
    if (data.session) {
      await supabase.auth.signOut({ scope: "local" })

      return {
        success: false,
        message: "La confirmación obligatoria del correo no está configurada.",
      }
    }

    return {
      success: true,
      email,
    }
  } catch {
    return {
      success: false,
      message: "No se pudo completar la solicitud de registro.",
    }
  }
}

export async function confirmRegistration(
  formData: FormData,
): Promise<ConfirmationResult> {
  const email = readText(formData, "email").trim()
  const token = readText(formData, "code").trim()
  const password = readText(formData, "password")

  if (
    !validEmail(email) ||
    !validCode(token) ||
    !password ||
    password.length > 4096
  ) {
    return {
      success: false,
      message: "Introduce el código y tu contraseña.",
    }
  }

  try {
    const proof = await verifyEmailCode(email, token)

    if (!proof) {
      return {
        success: false,
        message: "El código no es válido o ha caducado.",
      }
    }

    // Se crea una sesión nueva con contraseña; la sesión OTP nunca
    // es la sesión que concede acceso a la plataforma.
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (
      error ||
      !data.session ||
      !data.user ||
      data.user.id !== proof.userId ||
      !data.user.email_confirmed_at
    ) {
      if (data.session) {
        await supabase.auth.signOut({ scope: "local" })
      }

      return {
        success: false,
        message:
          "Correo confirmado. Inicia sesión con tu contraseña para continuar la configuración.",
      }
    }

    // Verificar criptográficamente el JWT exacto recién emitido.
    const { data: claimData, error: claimError } =
      await supabase.auth.getClaims(data.session.access_token)

    const claims = claimData?.claims

    if (
      claimError ||
      !claims ||
      claims.sub !== proof.userId ||
      typeof claims.session_id !== "string" ||
      !hasPasswordMethod(claims.amr)
    ) {
      await supabase.auth.signOut({ scope: "local" })

      return {
        success: false,
        message: "No se pudo iniciar la sesión de configuración.",
      }
    }

    const next = await grantEnrollment(proof.userId, claims.session_id)

    return { success: true, next }
  } catch {
    return {
      success: false,
      message:
        "No se pudo completar la configuración. Intenta iniciar sesión para retomarla.",
    }
  }
}

// Para usuarios que ya iniciaron sesión con contraseña pero todavía
// no tienen credencial, incluido un registro que se interrumpió.
export async function requestEnrollmentCode(): Promise<SimpleResult> {
  try {
    const session = await requirePasswordSession()

    if (!session.user.email || await hasCredential(session.user.id)) {
      return {
        success: false,
        message: "Esta cuenta no admite el alta de una primera credencial.",
      }
    }

    const otp = createEmailProofClient()

    const { error } = await otp.auth.signInWithOtp({
      email: session.user.email,
      options: {
        shouldCreateUser: false,
      },
    })

    if (error) {
      return {
        success: false,
        message: error.status === 429
          ? "Espera antes de solicitar un nuevo código."
          : "No se pudo enviar el código.",
      }
    }

    return { success: true }
  } catch {
    return {
      success: false,
      message: "No se pudo iniciar la confirmación del correo.",
    }
  }
}

export async function confirmEnrollmentCode(
  formData: FormData,
): Promise<ConfirmationResult> {
  const token = readText(formData, "code").trim()

  if (!validCode(token)) {
    return {
      success: false,
      message: "Introduce el código recibido por correo.",
    }
  }

  try {
    const session = await requirePasswordSession()

    if (!session.user.email) {
      return {
        success: false,
        message: "La cuenta no tiene un correo disponible.",
      }
    }

    if (await hasCredential(session.user.id)) {
      return { success: true, next: "verify" }
    }

    const proof = await verifyEmailCode(session.user.email, token)

    if (!proof || proof.userId !== session.user.id) {
      return {
        success: false,
        message: "El código no es válido o ha caducado.",
      }
    }

    // Revalidar la sesión antes de conceder la autorización.
    const current = await requirePasswordSession()

    if (
      current.sessionId !== session.sessionId ||
      current.user.id !== proof.userId
    ) {
      return {
        success: false,
        message: "La sesión cambió. Inicia sesión nuevamente.",
      }
    }

    const next = await grantEnrollment(current.user.id, current.sessionId)

    return { success: true, next }
  } catch {
    return {
      success: false,
      message: "No se pudo confirmar el correo.",
    }
  }
}

export async function resendRegistrationCode(
  formData: FormData,
): Promise<SimpleResult> {
  const email = readText(formData, "email").trim()

  if (!validEmail(email)) {
    return { success: false, message: "Introduce un correo válido." }
  }

  try {
    const otp = createEmailProofClient()

    const { error } = await otp.auth.resend({
      type: "signup",
      email,
    })

    if (error?.status === 429) {
      return {
        success: false,
        message: "Espera antes de solicitar otro código.",
      }
    }

    // Respuesta neutra para no revelar si existe la cuenta.
    return { success: true }
  } catch {
    return {
      success: false,
      message: "No se pudo procesar la solicitud.",
    }
  }
}
