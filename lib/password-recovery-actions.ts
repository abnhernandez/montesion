"use server"

import { cookies } from "next/headers"
import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server"
import type {
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
} from "@simplewebauthn/server"

import { createAdminDb } from "@/lib/supabase/admin"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { BIOMETRIC_CONFIG as config } from "@/lib/biometric/config"

type Result =
  | { success: false; message: string }
  | { success: true; warning?: string }

type Recovery = {
  token_hash: string
  email: string
  user_id: string | null
  state: "email" | "biometric" | "consumed"
  email_attempts: number
  challenge: string | null
  challenge_expires_at: string | null
  password_binding: string | null
  expires_at: string
}

const COOKIE = "monte_recovery"
const COOKIE_PATH = "/login"
const RECOVERY_SECONDS = 15 * 60

function text(formData: FormData, key: string) {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

function validEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function readPassword(formData: FormData) {
  const password = text(formData, "password")
  const confirmation = text(formData, "confirmPassword")

  if (
    password.length < 8 ||
    password.length > 4096 ||
    password !== confirmation
  ) {
    throw new Error("Las contraseñas no coinciden o no son válidas.")
  }
  return password
}

function passwordBinding(tokenHash: string, challenge: string, password: string) {
  const secret = process.env.BIOMETRIC_RECOVERY_SECRET

  if (!secret || !/^[0-9a-f]{64}$/i.test(secret)) {
    throw new Error("La recuperación biométrica no está configurada.")
  }

  // No se almacena la contraseña ni un hash sin clave.
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(tokenHash)
    .update("\0")
    .update(challenge)
    .update("\0")
    .update(password)
    .digest("hex")
}

function equalBinding(a: string, b: string) {
  if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) return false
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"))
}

function createIsolatedAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) throw new Error("Supabase no está configurado.")

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}

async function setRecoveryCookie(token: string) {
  const store = await cookies()
  store.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: COOKIE_PATH,
    maxAge: RECOVERY_SECONDS,
  })
}

async function clearRecoveryCookie() {
  const store = await cookies()
  store.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: COOKIE_PATH,
    maxAge: 0,
  })
}

async function getRecoveryHash() {
  const token = (await cookies()).get(COOKIE)?.value

  return token && /^[0-9a-f]{64}$/.test(token)
    ? hashToken(token)
    : null
}

async function loadRecovery(): Promise<Recovery | null> {
  const tokenHash = await getRecoveryHash()
  if (!tokenHash) return null

  const admin = createAdminDb()
  const { data, error } = await admin
    .from("biometric_password_recoveries")
    .select("token_hash,email,user_id,state,email_attempts,challenge,challenge_expires_at,password_binding,expires_at")
    .eq("token_hash", tokenHash)
    .gt("expires_at", new Date().toISOString())
    .neq("state", "consumed")
    .maybeSingle()

  if (error) {
    console.error("[RECOVERY] Lookup failed", { code: error.code })
    throw new Error("No se pudo consultar la recuperación.")
  }
  return data as Recovery | null
}

async function requireEmailProof() {
  const recovery = await loadRecovery()

  if (!recovery || recovery.state !== "biometric" || !recovery.user_id) {
    throw new Error("Debes confirmar tu correo primero.")
  }

  return { ...recovery, user_id: recovery.user_id }
}

async function readLock(userId: string) {
  const admin = createAdminDb()
  const { data, error } = await admin
    .from("biometric_security")
    .select("locked_until")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) throw new Error("No se pudo consultar la seguridad.")

  const until = data?.locked_until ? Date.parse(data.locked_until) : 0
  const locked = until > Date.now()
  return { locked, lockedUntil: locked ? until : 0 }
}

async function assertUnlocked(userId: string) {
  if ((await readLock(userId)).locked) {
    throw new Error("Acceso temporalmente bloqueado.")
  }
}

async function failedBiometricAttempt(userId: string) {
  const admin = createAdminDb()
  const { error } = await admin.rpc("biometric_attempt", {
    p_user_id: userId,
    p_success: false,
  })
  if (error) throw new Error("No se pudo registrar el intento.")
}

async function consumeChallenge(recovery: Recovery) {
  if (!recovery.challenge) throw new Error("Desafío inválido.")

  const admin = createAdminDb()
  const { data, error } = await admin
    .from("biometric_password_recoveries")
    .update({
      challenge: null,
      challenge_expires_at: null,
      password_binding: null,
    })
    .eq("token_hash", recovery.token_hash)
    .eq("state", "biometric")
    .eq("challenge", recovery.challenge)
    .gt("challenge_expires_at", new Date().toISOString())
    .gt("expires_at", new Date().toISOString())
    .select("token_hash")
    .maybeSingle()

  if (error || !data) throw new Error("Desafío utilizado o expirado.")
}

// Paso 1: la respuesta no informa si existe una cuenta.
export async function requestPasswordRecovery(formData: FormData): Promise<Result> {
  const email = text(formData, "email").trim().toLowerCase()

  if (!validEmail(email)) {
    return { success: false, message: "Introduce un correo válido." }
  }

  try {
    const token = randomBytes(32).toString("hex")
    const tokenHash = hashToken(token)
    const admin = createAdminDb()

    const { data, error } = await admin.rpc("biometric_recovery_start", {
      p_token_hash: tokenHash,
      p_email: email,
    })

    if (error) throw new Error("No se pudo iniciar la recuperación.")
    if (data !== true) {
      return {
        success: false,
        message: "Demasiadas solicitudes. Espera antes de intentarlo nuevamente.",
      }
    }

    // El token temporal solo se conserva en cookie HttpOnly.
    await setRecoveryCookie(token)

    // Supabase genera y envía el OTP; no se devuelve una sesión al navegador.
    try {
      const otp = createIsolatedAuthClient()
      const { error: sendError } = await otp.auth.resetPasswordForEmail(email)

      if (sendError) {
        console.warn("[RECOVERY] Email request did not complete", {
          code: sendError.code,
          status: sendError.status,
        })
      }
    } catch {
      console.warn("[RECOVERY] Email request did not complete")
    }

    return { success: true }
  } catch {
    return { success: false, message: "No se pudo iniciar la recuperación." }
  }
}

export async function getPasswordRecoveryStatus() {
  const recovery = await loadRecovery()

  if (!recovery) {
    return { stage: "expired" as const, locked: false, lockedUntil: 0 }
  }

  if (recovery.state === "email") {
    return {
      stage: recovery.email_attempts >= 5 ? "expired" as const : "email" as const,
      locked: false,
      lockedUntil: 0,
    }
  }

  if (!recovery.user_id) {
    return { stage: "expired" as const, locked: false, lockedUntil: 0 }
  }

  const admin = createAdminDb()
  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id")
    .eq("user_id", recovery.user_id)
    .limit(1)

  if (error) throw new Error("No se pudo consultar la seguridad.")

  return {
    stage: data?.length ? "biometric" as const : "unavailable" as const,
    ...(await readLock(recovery.user_id)),
  }
}

// Paso 2: verificar el OTP de recuperación de Supabase con cliente aislado.
export async function confirmPasswordRecoveryEmail(formData: FormData): Promise<Result> {
  const code = text(formData, "code").trim()
  if (!/^\d{6,10}$/.test(code)) {
    return { success: false, message: "Introduce el código recibido por correo." }
  }

  try {
    const tokenHash = await getRecoveryHash()
    if (!tokenHash) {
      return { success: false, message: "La recuperación ha caducado." }
    }

    const admin = createAdminDb()
    const { data: email, error } = await admin.rpc(
      "biometric_recovery_reserve_email",
      { p_token_hash: tokenHash },
    )

    if (error) throw new Error("No se pudo verificar el correo.")
    if (typeof email !== "string") {
      return { success: false, message: "La recuperación ha caducado o agotó sus intentos." }
    }

    const otp = createIsolatedAuthClient()
    const { data, error: proofError } = await otp.auth.verifyOtp({
      email,
      token: code,
      type: "recovery",
    })

    if (proofError || !data.user || !data.session) {
      return { success: false, message: "El código no es válido o ha caducado." }
    }

    const userId = data.user.id
    const provenEmail = data.user.email?.trim().toLowerCase()
    const confirmed = Boolean(data.user.email_confirmed_at)

    // Revocar únicamente la sesión temporal de correo. Nunca se
    // escribe en las cookies de Supabase SSR ni se devuelve al cliente.
    try {
      const { error: revokeError } = await otp.auth.signOut({ scope: "local" })
      if (revokeError) console.warn("[RECOVERY] Could not revoke OTP session")
    } catch {
      console.warn("[RECOVERY] Could not revoke OTP session")
    }

    if (!confirmed || provenEmail !== email) {
      return { success: false, message: "No se pudo confirmar el correo." }
    }

    const { data: updated, error: updateError } = await admin
      .from("biometric_password_recoveries")
      .update({ user_id: userId, state: "biometric" })
      .eq("token_hash", tokenHash)
      .eq("state", "email")
      .gt("expires_at", new Date().toISOString())
      .select("token_hash")
      .maybeSingle()

    if (updateError || !updated) {
      throw new Error("La recuperación expiró.")
    }
    return { success: true }
  } catch {
    return { success: false, message: "No se pudo confirmar el correo." }
  }
}

// Paso 3: desafío exclusivo para cambiar la contraseña. Se vincula
// también a la contraseña nueva mediante un HMAC con una clave privada.
export async function beginPasswordReset(formData: FormData) {
  const password = readPassword(formData)
  const recovery = await requireEmailProof()
  await assertUnlocked(recovery.user_id)

  const admin = createAdminDb()
  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id,transports")
    .eq("user_id", recovery.user_id)

  if (error || !data?.length) {
    throw new Error("No hay credenciales disponibles para esta recuperación.")
  }

  const options = await generateAuthenticationOptions({
    rpID: config.rpID,
    allowCredentials: data.map((credential) => ({
      id: credential.id,
      transports: credential.transports as AuthenticatorTransportFuture[],
    })),
    userVerification: "required",
    timeout: 60_000,
  })

  const expires = Math.min(
    Date.parse(recovery.expires_at),
    Date.now() + config.challengeDuration,
  )

  const { data: updated, error: updateError } = await admin
    .from("biometric_password_recoveries")
    .update({
      challenge: options.challenge,
      challenge_expires_at: new Date(expires).toISOString(),
      password_binding: passwordBinding(recovery.token_hash, options.challenge, password),
    })
    .eq("token_hash", recovery.token_hash)
    .eq("state", "biometric")
    .gt("expires_at", new Date().toISOString())
    .select("token_hash")
    .maybeSingle()

  if (updateError || !updated) throw new Error("No se pudo preparar la recuperación.")
  return options
}

export async function reportRecoveryBiometricFailure() {
  const recovery = await requireEmailProof()
  await assertUnlocked(recovery.user_id)
  await consumeChallenge(recovery)
  await failedBiometricAttempt(recovery.user_id)
}

async function revokeApplicationAccess(userId: string) {
  const admin = createAdminDb()
  const [sessions, grants, challenges] = await Promise.all([
    admin.from("biometric_verified_sessions").delete().eq("user_id", userId),
    admin.from("biometric_enrollment_grants").delete().eq("user_id", userId),
    admin.from("biometric_challenges").delete().eq("user_id", userId),
  ])
  return !sessions.error && !grants.error && !challenges.error
}

// Paso final: consumir el desafío, verificar WebAuthn y actualizar
// la contraseña solo tras consumir la recuperación de un solo uso.
export async function finishPasswordReset(
  response: AuthenticationResponseJSON,
  formData: FormData,
): Promise<Result> {
  let changed = false

  try {
    const password = readPassword(formData)
    const recovery = await requireEmailProof()
    await assertUnlocked(recovery.user_id)

    if (
      !recovery.challenge ||
      !recovery.password_binding ||
      !equalBinding(
        recovery.password_binding,
        passwordBinding(recovery.token_hash, recovery.challenge, password),
      )
    ) {
      return { success: false, message: "La solicitud cambió. Vuelve a confirmar la operación." }
    }

    const expectedChallenge = recovery.challenge
    await consumeChallenge(recovery)

    const admin = createAdminDb()
    const credentialId = typeof response?.id === "string" ? response.id : ""

    const { data: credential, error } = await admin
      .from("biometric_credentials")
      .select("id,public_key,counter,transports")
      .eq("id", credentialId)
      .eq("user_id", recovery.user_id)
      .maybeSingle()

    if (error) throw new Error("No se pudo consultar la credencial.")

    if (!credential) {
      await failedBiometricAttempt(recovery.user_id)
      return { success: false, message: "No se pudo verificar tu identidad." }
    }

    const verification = await (async () => {
      try {
        return await verifyAuthenticationResponse({
          response,
          expectedChallenge,
          expectedOrigin: config.origin,
          expectedRPID: config.rpID,
          credential: {
            id: credential.id,
            publicKey: new Uint8Array(Buffer.from(credential.public_key, "base64url")),
            counter: Number(credential.counter),
            transports: credential.transports as AuthenticatorTransportFuture[],
          },
          requireUserVerification: true,
        })
      } catch {
        return null
      }
    })()

    if (!verification?.verified) {
      await failedBiometricAttempt(recovery.user_id)
      return { success: false, message: "No se pudo verificar tu identidad." }
    }

    // Verificar también que el correo de la cuenta no cambió desde el OTP.
    const { data: currentUser, error: userError } =
      await admin.auth.admin.getUserById(recovery.user_id)

    if (
      userError ||
      currentUser.user?.email?.trim().toLowerCase() !== recovery.email ||
      !currentUser.user?.email_confirmed_at
    ) {
      throw new Error("Los datos de la cuenta cambiaron.")
    }

    const { data: finalized, error: finalizeError } = await admin.rpc(
      "biometric_finalize_password_recovery",
      {
        p_token_hash: recovery.token_hash,
        p_user_id: recovery.user_id,
        p_credential_id: credential.id,
        p_previous_counter: Number(credential.counter),
        p_new_counter: verification.authenticationInfo.newCounter,
      },
    )

    if (finalizeError) throw new Error("No se pudo autorizar la recuperación.")

    // Fail closed: la RPC debe confirmar explícitamente que no quedó bloqueada.
    if (
      !finalized ||
      typeof finalized !== "object" ||
      (finalized as { locked?: unknown }).locked !== false
    ) {
      return { success: false, message: "Acceso temporalmente bloqueado." }
    }

    // Solo este punto puede ejecutar el cambio de contraseña.
    // La recuperación ya quedó consumida; un fallo obliga a empezar de nuevo.
    const { error: passwordError } = await admin.auth.admin.updateUserById(
      recovery.user_id,
      { password },
    )

    if (passwordError) {
      console.error("[RECOVERY] Password update rejected", { code: passwordError.code })
      await clearRecoveryCookie()
      return {
        success: false,
        message: "No se pudo actualizar la contraseña. Inicia una recuperación nueva.",
      }
    }

    changed = true

    // Revocación global mediante la API Auth, usando una sesión nueva
    // aislada que nunca se entrega al navegador.
    let globallyRevoked = false
    try {
      const revokeClient = createIsolatedAuthClient()
      const { data: signedIn, error: signInError } =
        await revokeClient.auth.signInWithPassword({
          email: recovery.email,
          password,
        })

      if (!signInError && signedIn.session && signedIn.user?.id === recovery.user_id) {
        const { error: revokeError } = await revokeClient.auth.signOut({
          scope: "global",
        })
        globallyRevoked = !revokeError
        if (revokeError) {
          await revokeClient.auth.signOut({ scope: "local" })
        }
      }
    } catch {
      console.warn("[RECOVERY] Global Auth sign out could not be confirmed")
    }

    // Volver a revocar los permisos propios por si hubo otras peticiones.
    const applicationRevoked = await revokeApplicationAccess(recovery.user_id)

    // No cerrar la sesión de una cuenta diferente que pudiera existir.
    try {
      const ssr = await createSupabaseServerClient()
      const { data: { user } } = await ssr.auth.getUser()
      if (user?.id === recovery.user_id) {
        await ssr.auth.signOut({ scope: "local" })
      }
    } catch {
      console.warn("[RECOVERY] Could not clear browser session")
    }

    await clearRecoveryCookie()

    if (!globallyRevoked || !applicationRevoked) {
      return {
        success: true,
        warning: "Contraseña actualizada. No se pudo confirmar el cierre de todas las sesiones; solicita una revisión de seguridad.",
      }
    }

    return { success: true }
  } catch {
    // No declarar que la contraseña falló si el cambio ya se confirmó.
    if (changed) {
      return {
        success: true,
        warning: "Contraseña actualizada. No se pudo confirmar toda la limpieza de sesiones.",
      }
    }

    return {
      success: false,
      message: "No se pudo completar la recuperación. Inténtalo nuevamente.",
    }
  }
}

export async function cancelPasswordRecovery(): Promise<void> {
  const tokenHash = await getRecoveryHash()

  if (tokenHash) {
    const admin = createAdminDb()
    const { error } = await admin
      .from("biometric_password_recoveries")
      .update({
        state: "consumed",
        consumed_at: new Date().toISOString(),
        challenge: null,
        challenge_expires_at: null,
        password_binding: null,
      })
      .eq("token_hash", tokenHash)

    if (error) {
      console.warn("[RECOVERY] Cancellation could not be persisted")
    }
  }
  await clearRecoveryCookie()
}