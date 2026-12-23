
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

async function requireUser() {
  const supabase = await createSupabaseServerClient()

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    throw new Error("Debes iniciar sesión.")
  }

  return user
}

async function readSecurity(userId: string) {
  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_security")
    .select("failed_attempts, locked_until")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) throw new Error("Error consultando seguridad.")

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

async function saveChallenge(
  userId: string,
  purpose: Purpose,
  challenge: string
) {
  const admin = createAdminDb()

  const { error } = await admin
    .from("biometric_challenges")
    .upsert({
      user_id: userId,
      purpose,
      challenge,
      expires_at: new Date(
        Date.now() + config.challengeDuration
      ).toISOString(),
    })

  if (error) {
    throw new Error("No se pudo generar el desafío.")
  }
}

async function consumeChallenge(
  userId: string,
  purpose: Purpose
) {
  const admin = createAdminDb()

  // Eliminar y recuperar en una sola operación.
  // Impide reutilizar el mismo desafío.
  const { data, error } = await admin
    .from("biometric_challenges")
    .delete()
    .eq("user_id", userId)
    .eq("purpose", purpose)
    .gt("expires_at", new Date().toISOString())
    .select("challenge")
    .maybeSingle()

  if (error || !data) {
    throw new Error("Desafío inválido o expirado.")
  }

  return data.challenge
}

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
    throw new Error("No se pudo actualizar la seguridad.")
  }

  return {
    locked: Boolean(data.locked),
    attempts: Number(data.attempts),
    lockedUntil: data.lockedUntil
      ? new Date(data.lockedUntil).getTime()
      : 0,
  }
}

// Estado actual de la cuenta.
export async function getBiometricStatus() {
  const user = await requireUser()
  const admin = createAdminDb()

  const { count, error } = await admin
    .from("biometric_credentials")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)

  if (error) {
    throw new Error("No se pudieron consultar las credenciales.")
  }

  return {
    registered: (count ?? 0) > 0,
    ...(await readSecurity(user.id)),
  }
}

// Generar opciones para registrar el dispositivo.
export async function beginRegistration() {
  const user = await requireUser()

  await assertUnlocked(user.id)

  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id, transports")
    .eq("user_id", user.id)

  if (error) {
    throw new Error("Error consultando credenciales.")
  }

  // Esta implementación permite el registro inicial.
  // Agregar más dispositivos requiere un flujo separado.
  if (data.length > 0) {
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

// Verificar y guardar la credencial pública.
export async function finishRegistration(
  response: RegistrationResponseJSON
) {
  const user = await requireUser()

  await assertUnlocked(user.id)

  const challenge = await consumeChallenge(
    user.id,
    "registration"
  )

  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: config.origin,
    expectedRPID: config.rpID,
    requireUserVerification: true,
  })

  if (!verification.verified || !verification.registrationInfo) {
    throw new Error("No se pudo verificar la credencial.")
  }

  const {
    credential,
    credentialDeviceType,
    credentialBackedUp,
  } = verification.registrationInfo

  const admin = createAdminDb()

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
    throw new Error("No se pudo guardar la credencial.")
  }

  return { success: true }
}

// Generar desafío para una autenticación posterior.
export async function beginAuthentication() {
  const user = await requireUser()

  await assertUnlocked(user.id)

  const admin = createAdminDb()

  const { data, error } = await admin
    .from("biometric_credentials")
    .select("id, transports")
    .eq("user_id", user.id)

  if (error || !data?.length) {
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

// Verificar criptográficamente la autenticación.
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
    .select("*")
    .eq("id", response.id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (error) {
    throw new Error("Error consultando la credencial.")
  }

  if (!credential) {
    return {
      success: false,
      ...(await updateAttempts(user.id, false)),
    }
  }

  let newCounter: number

  try {
    const verification =
      await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,

        credential: {
          id: credential.id,
          publicKey: new Uint8Array(
            Buffer.from(credential.public_key, "base64url")
          ),
          counter: Number(credential.counter),
          transports:
            credential.transports as AuthenticatorTransportFuture[],
        },

        requireUserVerification: true,
      })

    if (!verification.verified) {
      return {
        success: false,
        ...(await updateAttempts(user.id, false)),
      }
    }

    newCounter = verification.authenticationInfo.newCounter

  } catch {
    return {
      success: false,
      ...(await updateAttempts(user.id, false)),
    }
  }

  const { data: updated, error: updateError } = await admin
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

  if (updateError || !updated) {
    throw new Error("No se pudo actualizar la credencial.")
  }

  const security = await updateAttempts(user.id, true)

  return {
    success: !security.locked,
    ...security,
  }
}

// Registrar una operación WebAuthn cancelada o rechazada.
// Solo contabiliza si existe un desafío pendiente válido.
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