"use server"

import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server"

import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
} from "@simplewebauthn/server"

import { createAdminDb } from "@/lib/supabase/admin"
import { BIOMETRIC_CONFIG as config } from "@/lib/biometric/config"
import {
  requirePasswordSession,
  isBiometricSessionVerified,
  type PasswordSession,
} from "@/lib/biometric/session"

type Purpose = "registration" | "authentication"

type DatabaseError = {
  code?: string
  message?: string
  details?: string | null
  hint?: string | null
}

type SecurityState = {
  locked: boolean
  attempts: number
  lockedUntil: number
}

function handleDatabaseError(
  operation: string,
  error: DatabaseError,
  publicMessage: string,
): never {
  console.error(`[BIOMETRIC] ${operation}`, {
    code: error.code ?? "UNKNOWN",
    message: error.message ?? "Unknown error",
    details: error.details ?? null,
    hint: error.hint ?? null,
  })

  throw new Error(publicMessage)
}

function parseSecurity(data: unknown): SecurityState {
  if (!data || typeof data !== "object") {
    throw new Error("Respuesta de seguridad inválida.")
  }

  const value = data as Record<string, unknown>

  if (
    typeof value.locked !== "boolean" ||
    typeof value.attempts !== "number"
  ) {
    throw new Error("Respuesta de seguridad inválida.")
  }

  const lockedUntil = typeof value.lockedUntil === "string"
    ? Date.parse(value.lockedUntil)
    : 0

  if (!Number.isFinite(lockedUntil)) {
    throw new Error("Respuesta de seguridad inválida.")
  }

  return {
    locked: value.locked,
    attempts: value.attempts,
    lockedUntil: value.locked ? lockedUntil : 0,
  }
}

async function readSecurity(userId: string): Promise<SecurityState> {
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_security")
    .select("failed_attempts, locked_until")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    handleDatabaseError(
      "readSecurity",
      error,
      "No se pudo consultar el estado de seguridad.",
    )
  }

  const lockedUntil = data?.locked_until
    ? Date.parse(data.locked_until)
    : 0

  const locked = lockedUntil > Date.now()

  return {
    locked,
    lockedUntil: locked ? lockedUntil : 0,
    attempts: lockedUntil && !locked
      ? 0
      : data?.failed_attempts ?? 0,
  }
}

async function assertUnlocked(userId: string) {
  const security = await readSecurity(userId)

  if (security.locked) {
    throw new Error("Acceso temporalmente bloqueado.")
  }
}

async function saveChallenge(
  session: PasswordSession,
  purpose: Purpose,
  challenge: string,
) {
  const admin = createAdminDb()

  const { error } = await admin
    .from("biometric_challenges")
    .upsert(
      {
        user_id: session.user.id,
        session_id: session.sessionId,
        purpose,
        challenge,
        expires_at: new Date(
          Date.now() + config.challengeDuration,
        ).toISOString(),
      },
      { onConflict: "user_id,session_id,purpose" },
    )

  if (error) {
    handleDatabaseError(
      "saveChallenge",
      error,
      "No se pudo generar el desafío.",
    )
  }
}

async function consumeChallenge(
  session: PasswordSession,
  purpose: Purpose,
) {
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_challenges")
    .delete()
    .eq("user_id", session.user.id)
    .eq("session_id", session.sessionId)
    .eq("purpose", purpose)
    .gt("expires_at", new Date().toISOString())
    .select("challenge")
    .maybeSingle()

  if (error) {
    handleDatabaseError(
      "consumeChallenge",
      error,
      "No se pudo validar el desafío.",
    )
  }

  if (!data) {
    throw new Error("Desafío inválido, utilizado o expirado.")
  }

  return data.challenge
}

async function failedAttempt(userId: string) {
  const admin = createAdminDb()

  const { data, error } = await admin.rpc(
    "biometric_attempt",
    {
      p_user_id: userId,
      p_success: false,
    },
  )

  if (error) {
    handleDatabaseError(
      "biometric_attempt",
      error,
      "No se pudo actualizar la seguridad.",
    )
  }

  return parseSecurity(data)
}

// La autorización de alta debe ser emitida por el flujo seguro de
// registro después de una comprobación independiente de identidad.
async function canEnroll(session: PasswordSession) {
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_enrollment_grants")
    .select("session_id")
    .eq("user_id", session.user.id)
    .eq("session_id", session.sessionId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle()

  if (error) {
    handleDatabaseError(
      "canEnroll",
      error,
      "No se pudo comprobar el permiso de registro.",
    )
  }

  return Boolean(data)
}

async function assertEnrollmentAllowed(session: PasswordSession) {
  if (!(await canEnroll(session))) {
    throw new Error("Debes completar la autorización de alta biométrica.")
  }
}

export async function getBiometricStatus() {
  const session = await requirePasswordSession()
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id")
    .eq("user_id", session.user.id)
    .limit(1)

  if (error) {
    handleDatabaseError(
      "getBiometricStatus",
      error,
      "No se pudieron consultar las credenciales.",
    )
  }

  const registered = (data?.length ?? 0) > 0

  const [security, verified, enrollmentAllowed] = await Promise.all([
    readSecurity(session.user.id),
    isBiometricSessionVerified(session),
    registered ? Promise.resolve(false) : canEnroll(session),
  ])

  return {
    registered,
    verified,
    enrollmentAllowed,
    ...security,
  }
}

export async function beginRegistration() {
  const session = await requirePasswordSession()

  await assertUnlocked(session.user.id)
  await assertEnrollmentAllowed(session)

  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id")
    .eq("user_id", session.user.id)
    .limit(1)

  if (error) {
    handleDatabaseError(
      "beginRegistration",
      error,
      "No se pudieron consultar las credenciales.",
    )
  }

  if (data?.length) {
    throw new Error("Ya tienes una credencial registrada.")
  }

  const options = await generateRegistrationOptions({
    rpName: config.rpName,
    rpID: config.rpID,
    userID: new TextEncoder().encode(session.user.id),
    userName: session.user.email ?? session.user.id,
    userDisplayName: session.user.email ?? "Usuario",
    attestationType: "none",
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      residentKey: "preferred",
      userVerification: "required",
    },
    timeout: 60_000,
  })

  await saveChallenge(session, "registration", options.challenge)

  return options
}

export async function finishRegistration(
  response: RegistrationResponseJSON,
) {
  const session = await requirePasswordSession()

  await assertUnlocked(session.user.id)
  await assertEnrollmentAllowed(session)

  const challenge = await consumeChallenge(session, "registration")

  const verification = await (async () => {
    try {
      return await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
        requireUserVerification: true,
      })
    } catch {
      return null
    }
  })()

  if (!verification?.verified || !verification.registrationInfo) {
    await failedAttempt(session.user.id)
    throw new Error("No se pudo verificar la credencial.")
  }

  const {
    credential,
    credentialDeviceType,
    credentialBackedUp,
  } = verification.registrationInfo

  const admin = createAdminDb()

  const { data, error } = await admin.rpc(
    "biometric_finalize_registration",
    {
      p_user_id: session.user.id,
      p_session_id: session.sessionId,
      p_credential_id: credential.id,
      p_public_key: Buffer.from(credential.publicKey).toString("base64url"),
      p_counter: credential.counter,
      p_transports: credential.transports ?? [],
      p_device_type: credentialDeviceType,
      p_backed_up: credentialBackedUp,
    },
  )

  if (error) {
    handleDatabaseError(
      "biometric_finalize_registration",
      error,
      "No se pudo guardar la credencial.",
    )
  }

  if (data !== true) {
    throw new Error("La autorización de alta ya no es válida.")
  }

  return { success: true }
}

export async function beginAuthentication() {
  const session = await requirePasswordSession()

  await assertUnlocked(session.user.id)

  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id, transports")
    .eq("user_id", session.user.id)

  if (error) {
    handleDatabaseError(
      "beginAuthentication",
      error,
      "No se pudieron consultar las credenciales.",
    )
  }

  if (!data?.length) {
    throw new Error("No tienes credenciales registradas.")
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

  await saveChallenge(session, "authentication", options.challenge)

  return options
}

export async function finishAuthentication(
  response: AuthenticationResponseJSON,
) {
  const session = await requirePasswordSession()

  await assertUnlocked(session.user.id)

  const challenge = await consumeChallenge(session, "authentication")
  const admin = createAdminDb()

  const { data: credential, error } = await admin
    .from("biometric_credentials")
    .select("id, public_key, counter, transports")
    .eq("id", response?.id ?? "")
    .eq("user_id", session.user.id)
    .maybeSingle()

  if (error) {
    handleDatabaseError(
      "finishAuthentication / read credential",
      error,
      "No se pudo consultar la credencial.",
    )
  }

  if (!credential) {
    return {
      success: false,
      ...(await failedAttempt(session.user.id)),
    }
  }

  const verification = await (async () => {
    try {
      return await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
        credential: {
          id: credential.id,
          publicKey: new Uint8Array(
            Buffer.from(credential.public_key, "base64url"),
          ),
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
    return {
      success: false,
      ...(await failedAttempt(session.user.id)),
    }
  }

  // Una única transacción comprueba el bloqueo, actualiza el contador
  // y autoriza exclusivamente esta sesión de Supabase.
  const { data, error: finalizeError } = await admin.rpc(
    "biometric_finalize_authentication",
    {
      p_user_id: session.user.id,
      p_session_id: session.sessionId,
      p_credential_id: credential.id,
      p_previous_counter: Number(credential.counter),
      p_new_counter: verification.authenticationInfo.newCounter,
    },
  )

  if (finalizeError) {
    handleDatabaseError(
      "biometric_finalize_authentication",
      finalizeError,
      "No se pudo completar la autenticación.",
    )
  }

  const security = parseSecurity(data)

  return {
    success: !security.locked,
    ...security,
  }
}

export async function reportBiometricFailure(purpose: Purpose) {
  if (
    purpose !== "registration" &&
    purpose !== "authentication"
  ) {
    throw new Error("Operación inválida.")
  }

  const session = await requirePasswordSession()

  await assertUnlocked(session.user.id)
  await consumeChallenge(session, purpose)

  return failedAttempt(session.user.id)
}