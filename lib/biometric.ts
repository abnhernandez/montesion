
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

import { createSupabaseServerClient } from "@/lib/supabase/server"
import { createAdminDb } from "@/lib/supabase/admin"
import { BIOMETRIC_CONFIG as config } from "@/lib/biometric/config"

type Purpose = "registration" | "authentication"

type DatabaseError = {
  code?: string
  message?: string
  details?: string | null
  hint?: string | null
}

// ======================================================
// ERROR HANDLER
// ======================================================

function handleDatabaseError(
  operation: string,
  error: DatabaseError,
  publicMessage: string
): never {
  console.error(`[BIOMETRIC] ${operation}`, {
    code: error.code ?? "UNKNOWN",
    message: error.message ?? "Unknown error",
    details: error.details ?? null,
    hint: error.hint ?? null,
    timestamp: new Date().toISOString(),
  })

  throw new Error(publicMessage)
}

// ======================================================
// AUTHENTICATION
// ======================================================

async function requireUser() {
  const supabase = await createSupabaseServerClient()

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    console.warn("[BIOMETRIC] Authentication required", {
      code: error?.code ?? "NO_SESSION",
      message: error?.message ?? "No authenticated user",
    })

    throw new Error("Debes iniciar sesión.")
  }

  return user
}

// ======================================================
// SECURITY STATE
// ======================================================

async function readSecurity(userId: string) {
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
      "No se pudo consultar el estado de seguridad."
    )
  }

  const lockedUntil = data?.locked_until
    ? new Date(data.locked_until).getTime()
    : 0

  const locked = lockedUntil > Date.now()

  return {
    locked,
    lockedUntil: locked ? lockedUntil : 0,
    attempts:
      lockedUntil && !locked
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

// ======================================================
// CHALLENGE MANAGEMENT
// ======================================================

async function saveChallenge(
  userId: string,
  purpose: Purpose,
  challenge: string
) {
  const admin = createAdminDb()

  const { error } = await admin
    .from("biometric_challenges")
    .upsert(
      {
        user_id: userId,
        purpose,
        challenge,
        expires_at: new Date(
          Date.now() + config.challengeDuration
        ).toISOString(),
      },
      {
        onConflict: "user_id,purpose",
      }
    )

  if (error) {
    handleDatabaseError(
      "saveChallenge",
      error,
      "No se pudo generar el desafío."
    )
  }
}

async function consumeChallenge(
  userId: string,
  purpose: Purpose
) {
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_challenges")
    .delete()
    .eq("user_id", userId)
    .eq("purpose", purpose)
    .gt("expires_at", new Date().toISOString())
    .select("challenge")
    .maybeSingle()

  if (error) {
    handleDatabaseError(
      "consumeChallenge",
      error,
      "No se pudo validar el desafío."
    )
  }

  if (!data) {
    throw new Error("Desafío inválido, utilizado o expirado.")
  }

  return data.challenge
}

// ======================================================
// FAILED ATTEMPTS
// ======================================================

async function updateAttempts(
  userId: string,
  success: boolean
) {
  const admin = createAdminDb()

  const { data, error } = await admin.rpc(
    "biometric_attempt",
    {
      p_user_id: userId,
      p_success: success,
    }
  )

  if (error) {
    handleDatabaseError(
      "updateAttempts / biometric_attempt",
      error,
      "No se pudo actualizar la seguridad."
    )
  }

  if (
    !data ||
    typeof data.locked !== "boolean" ||
    typeof data.attempts !== "number"
  ) {
    console.error(
      "[BIOMETRIC] Invalid security RPC response"
    )

    throw new Error("Respuesta de seguridad inválida.")
  }

  return {
    locked: data.locked,
    attempts: data.attempts,
    lockedUntil: data.lockedUntil
      ? new Date(data.lockedUntil).getTime()
      : 0,
  }
}

// ======================================================
// GET BIOMETRIC STATUS
// ======================================================

export async function getBiometricStatus() {
  const user = await requireUser()
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id")
    .eq("user_id", user.id)
    .limit(1)

  if (error) {
    handleDatabaseError(
      "getBiometricStatus / biometric_credentials",
      error,
      "No se pudieron consultar las credenciales."
    )
  }

  const security = await readSecurity(user.id)

  return {
    registered: (data?.length ?? 0) > 0,
    ...security,
  }
}

// ======================================================
// BEGIN REGISTRATION
// ======================================================

export async function beginRegistration() {
  const user = await requireUser()

  await assertUnlocked(user.id)

  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id, transports")
    .eq("user_id", user.id)
    .limit(1)

  if (error) {
    handleDatabaseError(
      "beginRegistration",
      error,
      "No se pudieron consultar las credenciales."
    )
  }

  if (data?.length) {
    throw new Error("Ya tienes una credencial registrada.")
  }

  const options = await generateRegistrationOptions({
    rpName: config.rpName,
    rpID: config.rpID,

    userID: new TextEncoder().encode(user.id),
    userName: user.email ?? user.id,
    userDisplayName: user.email ?? "Usuario",

    attestationType: "none",

    authenticatorSelection: {
      authenticatorAttachment: "platform",
      residentKey: "preferred",
      userVerification: "required",
    },

    timeout: 60_000,
  })

  await saveChallenge(
    user.id,
    "registration",
    options.challenge
  )

  return options
}

// ======================================================
// FINISH REGISTRATION
// ======================================================

export async function finishRegistration(
  response: RegistrationResponseJSON
) {
  const user = await requireUser()

  await assertUnlocked(user.id)

  const challenge = await consumeChallenge(
    user.id,
    "registration"
  )

  const verification = await (async () => {
    try {
      return await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
        requireUserVerification: true,
      })
    } catch (error) {
      console.warn(
        "[BIOMETRIC] Registration verification failed",
        {
          name: error instanceof Error
            ? error.name
            : "UnknownError",
        }
      )

      return null
    }
  })()

  if (
    !verification?.verified ||
    !verification.registrationInfo
  ) {
    await updateAttempts(user.id, false)

    throw new Error("No se pudo verificar la credencial.")
  }

  const {
    credential,
    credentialDeviceType,
    credentialBackedUp,
  } = verification.registrationInfo

  await assertUnlocked(user.id)

  const admin = createAdminDb()

  // Comprobar nuevamente que no exista una credencial.
  const { data: existing, error: existingError } =
    await admin
      .from("biometric_credentials")
      .select("id")
      .eq("user_id", user.id)
      .limit(1)

  if (existingError) {
    handleDatabaseError(
      "finishRegistration / existing credentials",
      existingError,
      "No se pudo comprobar la credencial."
    )
  }

  if (existing?.length) {
    throw new Error("Ya tienes una credencial registrada.")
  }

  const { error } = await admin
    .from("biometric_credentials")
    .insert({
      id: credential.id,
      user_id: user.id,

      public_key: Buffer
        .from(credential.publicKey)
        .toString("base64url"),

      counter: credential.counter,
      transports: credential.transports ?? [],
      device_type: credentialDeviceType,
      backed_up: credentialBackedUp,
    })

  if (error) {
    handleDatabaseError(
      "finishRegistration / insert credential",
      error,
      "No se pudo guardar la credencial."
    )
  }

  console.info(
    "[BIOMETRIC] Credential registered successfully"
  )

  return { success: true }
}

// ======================================================
// BEGIN AUTHENTICATION
// ======================================================

export async function beginAuthentication() {
  const user = await requireUser()

  await assertUnlocked(user.id)

  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id, transports")
    .eq("user_id", user.id)

  if (error) {
    handleDatabaseError(
      "beginAuthentication",
      error,
      "No se pudieron consultar las credenciales."
    )
  }

  if (!data?.length) {
    throw new Error("No tienes credenciales registradas.")
  }

  const options = await generateAuthenticationOptions({
    rpID: config.rpID,

    allowCredentials: data.map((credential) => ({
      id: credential.id,
      transports:
        credential.transports as AuthenticatorTransportFuture[],
    })),

    userVerification: "required",
    timeout: 60_000,
  })

  await saveChallenge(
    user.id,
    "authentication",
    options.challenge
  )

  return options
}

// ======================================================
// FINISH AUTHENTICATION
// ======================================================

export async function finishAuthentication(
  response: AuthenticationResponseJSON
) {
  const user = await requireUser()

  await assertUnlocked(user.id)

  const challenge = await consumeChallenge(
    user.id,
    "authentication"
  )

  const admin = createAdminDb()

  const { data: credential, error } = await admin
    .from("biometric_credentials")
    .select("id, public_key, counter, transports")
    .eq("id", response.id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (error) {
    handleDatabaseError(
      "finishAuthentication / read credential",
      error,
      "No se pudo consultar la credencial."
    )
  }

  if (!credential) {
    return {
      success: false,
      ...(await updateAttempts(user.id, false)),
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
            Buffer.from(
              credential.public_key,
              "base64url"
            )
          ),

          counter: Number(credential.counter),

          transports:
            credential.transports as AuthenticatorTransportFuture[],
        },

        requireUserVerification: true,
      })
    } catch (error) {
      console.warn(
        "[BIOMETRIC] Authentication verification failed",
        {
          name: error instanceof Error
            ? error.name
            : "UnknownError",
        }
      )

      return null
    }
  })()

  if (!verification?.verified) {
    return {
      success: false,
      ...(await updateAttempts(user.id, false)),
    }
  }

  const newCounter =
    verification.authenticationInfo.newCounter

  await assertUnlocked(user.id)

  const { data: updated, error: updateError } =
    await admin
      .from("biometric_credentials")
      .update({
        counter: newCounter,
        last_used_at: new Date().toISOString(),
      })
      .eq("id", credential.id)
      .eq("user_id", user.id)
      .eq("counter", credential.counter)
      .select("id")
      .maybeSingle()

  if (updateError) {
    handleDatabaseError(
      "finishAuthentication / update credential",
      updateError,
      "No se pudo actualizar la credencial."
    )
  }

  if (!updated) {
    throw new Error(
      "La credencial fue modificada durante la operación."
    )
  }

  const security = await updateAttempts(user.id, true)

  if (!security.locked) {
    console.info(
      "[BIOMETRIC] Authentication completed successfully"
    )
  }

  return {
    success: !security.locked,
    ...security,
  }
}

// ======================================================
// REPORT FAILED ATTEMPT
// ======================================================

export async function reportBiometricFailure(
  purpose: Purpose
) {
  const user = await requireUser()

  if (
    purpose !== "registration" &&
    purpose !== "authentication"
  ) {
    throw new Error("Operación inválida.")
  }

  await assertUnlocked(user.id)

  await consumeChallenge(user.id, purpose)

  return updateAttempts(user.id, false)
}