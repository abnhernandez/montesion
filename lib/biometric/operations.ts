import "server-only"

import { generateAuthenticationOptions, verifyAuthenticationResponse } from "@simplewebauthn/server"
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server"
import { bindOperation, businessRpc, operationChallenge, type OperationPayload } from "./operation-binding"
import { uploadAuthorizedFile } from "@/lib/storage"
import { createAdminDb } from "@/lib/supabase/admin"
import { BIOMETRIC_CONFIG } from "./config"
import { requireBiometricSession } from "./session"
import type { Assertion, Completion, Failure, MemberKind, Preparation } from "./operation-types"

type Session = Awaited<ReturnType<typeof requireBiometricSession>>
type Context = { p_user: string; p_session: string }
type Credential = { credential: string; transports: AuthenticatorTransportFuture[]; challenge: string }
type Pending = Credential & {
  publicKey: string
  counter: number
  expiresAt: string
  payload: OperationPayload
  nonce: string
  digest: string
}
type Input = { payload: Record<string, unknown>; file?: File | null }
type Review = { summary: string[]; revision: string }
type RequestContext = Context & { p_admin: string | null; p_id: string; p_kind: MemberKind | "community.moderate" }

const invalid: Failure = { ok: false, message: "La autorización ya no es válida. Vuelve a iniciar la operación." }
const unavailable: Failure = { ok: false, message: "No se pudo comprobar la operación. Consulta su estado antes de reintentar." }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function withSession<T>(work: (context: Context, session: Session) => Promise<T>): Promise<T | Failure> {
  const session = await requireBiometricSession().catch(() => null)
  if (!session) {
    return { ok: false, loginRequired: true, message: "Inicia sesión y completa el acceso biométrico para continuar." }
  }
  try {
    return await work({ p_user: session.user.id, p_session: session.sessionId }, session)
  } catch {
    return unavailable
  }
}

// Ninguna de estas funciones es una Server Action. Solo los adaptadores de cada
// operación pueden elegir el tipo, preparar los datos o finalizar una reserva.
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<Failure | (T & { ok: true })> {
  const { data, error } = await createAdminDb().rpc(name, args)
  if (error || typeof data?.ok !== "boolean") {
    console.error("[biometric operation]", name, error?.code ?? "invalid response")
    throw new Error("RPC unavailable")
  }
  return data
}

export async function pendingOperation(args: RequestContext) {
  const row = await rpc<Pending>("biometric_business_pending", args)
  if (!row.ok) return row
  if (!row.payload || row.payload.adminSession !== args.p_admin ||
      !/^[a-zA-Z0-9_-]{43}$/.test(row.nonce) || !Number.isFinite(Date.parse(row.expiresAt)) ||
      Date.parse(row.expiresAt) <= Date.now() ||
      row.challenge !== operationChallenge({
        id: args.p_id, userId: args.p_user, sessionId: args.p_session,
        operation: args.p_kind, nonce: row.nonce, payload: row.payload,
      })) return invalid
  return row
}

async function discard(context: Context, id: string, failed: boolean) {
  const db = createAdminDb()
  const { data, error } = await db.rpc("biometric_operation_discard", {
    p_id: id, p_user_id: context.p_user, p_session_id: context.p_session, p_failed: failed,
  })
  if (error) return unavailable
  if (!failed) return data?.ok === false ? invalid : { ok: true as const }
  return lockedOr(context.p_user, { ok: false, message: "No se pudo verificar tu identidad. Solicita una autorización nueva." })
}

async function lockedOr(user: string, fallback: Failure): Promise<Failure> {
  const { data } = await createAdminDb().from("biometric_security").select("locked_until").eq("user_id", user).maybeSingle()
  const seconds = Math.ceil((Date.parse(data?.locked_until) - Date.now()) / 1000)
  return seconds > 0 ? { ok: false, message: "Acceso temporalmente bloqueado.", retryAfter: seconds } : fallback
}

export function prepareOperation(
  kind: MemberKind,
  build: (session: Session) => Promise<Failure | Input>,
): Promise<Preparation> {
  return withSession(async (context, session) => {
    if (!BIOMETRIC_CONFIG.rpID || !BIOMETRIC_CONFIG.origin) return unavailable
    const input = await build(session)
    if (!("payload" in input)) return input
    const args = { ...context, p_kind: kind, p_admin: null }
    const review = await rpc<Review>("biometric_business_review", { ...args, p_data: input.payload })
    if (!review.ok) return review

    const op = bindOperation({
      userId: context.p_user, sessionId: context.p_session, operation: kind,
      payload: { data: input.payload, adminSession: args.p_admin, revision: review.revision },
    })
    const { data, error } = await createAdminDb().rpc("biometric_business_start", {
      p_id: op.id, p_user_id: op.userId, p_session_id: op.sessionId, p_operation: op.operation,
      p_payload: op.payload, p_nonce: op.nonce, p_challenge: op.challenge,
    })
    if (error) {
      console.error("[biometric_business_start]", error.code)
      return unavailable
    }
    if (data !== true) return lockedOr(context.p_user, {
      ok: false, message: "No se pudo iniciar la operación. Comprueba tu sesión y el límite de solicitudes.", retryAfter: 60,
    })
    const row = await pendingOperation({ ...args, p_id: op.id })
    if (!row.ok) return row
    if (input.file) {
      const staged = await rpc("biometric_attachment_stage", {
        ...context, p_id: op.id, p_file: Buffer.from(await input.file.arrayBuffer()).toString("base64"),
      })
      if (!staged.ok) return staged
    }
    return operationOptions(op.id, row, review.summary)
  })
}

export async function operationOptions(id: string, row: Pending, summary: string[]): Promise<Preparation> {
  if (!BIOMETRIC_CONFIG.rpID || !BIOMETRIC_CONFIG.origin) return unavailable
  const options = await generateAuthenticationOptions({
    rpID: BIOMETRIC_CONFIG.rpID, userVerification: "required",
    challenge: new Uint8Array(Buffer.from(row.challenge, "base64url")),
    timeout: 60_000, allowCredentials: [{ id: row.credential, transports: row.transports }],
  })
  return { ok: true, id, expiresAt: row.expiresAt, summary, options }
}

export async function verifyAssertion(assertion: Assertion, claim: Credential & { publicKey: string; counter: number }, user: string) {
  try {
    const { response } = assertion
    if (!BIOMETRIC_CONFIG.rpID || !BIOMETRIC_CONFIG.origin ||
        response.id !== claim.credential || response.rawId !== claim.credential ||
        response.type !== "public-key" || JSON.stringify(response).length > 32768) return null
    const handle = response.response.userHandle
    if (handle && handle !== Buffer.from(user).toString("base64url")) return null
    const client = JSON.parse(Buffer.from(response.response.clientDataJSON, "base64url").toString("utf8"))
    if (client.crossOrigin || client.topOrigin) return null
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response,
      expectedChallenge: claim.challenge,
      expectedOrigin: BIOMETRIC_CONFIG.origin,
      expectedRPID: BIOMETRIC_CONFIG.rpID,
      requireUserVerification: true,
      credential: {
        id: claim.credential,
        publicKey: new Uint8Array(Buffer.from(claim.publicKey, "base64url")),
        counter: Number(claim.counter),
        transports: claim.transports,
      },
    })
    return verified && authenticationInfo.userVerified ? authenticationInfo.newCounter : null
  } catch {
    return null
  }
}

export function finishOperation<T = null>(kind: MemberKind, assertion: Assertion): Promise<Completion<T>> {
  return withSession(async (context) => {
    if (typeof assertion?.id !== "string" || !uuid.test(assertion.id)) return invalid
    const args = { ...context, p_id: assertion.id, p_admin: null }
    const row = await pendingOperation({ ...args, p_kind: kind })
    if (!row.ok) return row
    const counter = await verifyAssertion(assertion, row, context.p_user)
    if (counter === null) {
      const failure = await discard(context, assertion.id, true)
      return failure.ok ? invalid : failure
    }
    const current = await requireBiometricSession().catch(() => null)
    if (current?.user.id !== context.p_user || current.sessionId !== context.p_session) return invalid

    let undo: (() => Promise<void>) | undefined
    if (row.payload.data.attachment) {
      const file = await rpc<{file: string}>("biometric_attachment_take", { ...context, p_id: assertion.id })
      if (!file.ok) return file
      try {
        undo = await uploadAuthorizedFile(kind, row.payload.data.attachment, Buffer.from(file.file, "base64"))
      } catch {
        await discard(context, assertion.id, false)
        return { ok: false as const, message: "No se pudo verificar o guardar el archivo. Vuelve a seleccionarlo." }
      }
    }
    // Si se pierde la conexión, no retirar un archivo cuya transacción pudo confirmarse.
    const result = await rpc<{value: T; message: string}>(businessRpc[kind], {
      ...args, p_challenge: row.challenge, p_credential_id: row.credential,
      p_previous_counter: Number(row.counter), p_new_counter: counter, p_digest: row.digest,
    })
    if (!result.ok && undo) await undo()
    return result
  })
}

export function cancelOperation(id: string, reason: "cancel" | "denied" = "cancel") {
  return withSession(async (context) => {
    if (typeof id !== "string" || !uuid.test(id)) return invalid
    return discard(context, id, reason === "denied")
  })
}
