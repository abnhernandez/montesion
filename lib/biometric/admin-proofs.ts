import "server-only"

import { randomBytes } from "node:crypto"
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyRegistrationResponse,
  type AuthenticatorTransportFuture, type RegistrationResponseJSON, type AuthenticationResponseJSON,
} from "@simplewebauthn/server"
import { assertAdminOrigin, digest, readAdminContext, rotateAdminToken } from "@/lib/session"
import { createAdminDb } from "@/lib/supabase/admin"
import { uploadAuthorizedFile } from "@/lib/storage"
import { bindOperation, operationChallenge, type OperationPayload } from "./operation-binding"
import { verifyAssertion } from "./operations"
import { BIOMETRIC_CONFIG as config } from "./config"
import type { AdminKind, Assertion, Completion, Preparation } from "./operation-types"

type Context = NonNullable<Awaited<ReturnType<typeof readAdminContext>>>
type LoginKind = "registration" | "authentication"
type Kind = LoginKind | AdminKind
type Operation = ReturnType<typeof bindOperation>
type Started = { credentials: { id: string; transports: AuthenticatorTransportFuture[] }[]; expiresAt: string }
type Pending = {
  challenge: string; credential: string; publicKey: string; counter: number
  transports: AuthenticatorTransportFuture[]; payload: OperationPayload; nonce: string; file: string | null
}
type Result = { seed?: string; code?: string } | null
const invalid = { ok: false as const, message: "La verificación venció o fue rechazada. Revisa tus permisos e intenta de nuevo." }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const handle = (ctx: Context) => "admin:" + ctx.state.user_id

async function rpc<T>(name: string, args: Record<string, unknown>) {
  const { data, error } = await createAdminDb().rpc(name, args)
  if (error) {
    console.error("[admin]", name, error.code)
    throw new Error("No se pudo validar la solicitud administrativa.")
  }
  return data as T
}

async function context(kind: Kind) {
  await assertAdminOrigin()
  const ctx = await readAdminContext()
  if (!ctx) throw new Error("Sesión vencida.")
  if (kind === "registration" || kind === "authentication") return ctx
  if (!ctx.state.verified || (ctx.state.mustChange && kind !== "admin.password"))
    throw new Error("Acceso restringido.")
  return ctx
}

async function start(ctx: Context, kind: Kind, code?: string, op?: Operation, file?: File | null) {
  const challenge = op?.challenge ?? randomBytes(32).toString("base64url")
  const data = await rpc<Started | null>("admin_start_proof", {
    p_token: ctx.token, p_kind: kind, p_challenge: challenge,
    p_activation: code ? digest(code) : null, p_op: op ?? null,
    p_file: file ? Buffer.from(await file.arrayBuffer()).toString("base64") : null,
  })
  if (!data) throw new Error("No se pudo generar el desafío.")
  return { ...data, challenge: new Uint8Array(Buffer.from(challenge, "base64url")) }
}

function options(started: Awaited<ReturnType<typeof start>>) {
  if (!started.credentials.length) throw new Error("Sin credencial.")
  return generateAuthenticationOptions({
    rpID: config.rpID, challenge: started.challenge, allowCredentials: started.credentials,
    userVerification: "required", timeout: 60_000,
  })
}

export async function registerOptions(code: string) {
  const ctx = await context("registration")
  if (typeof code !== "string" || code.length > 64) throw new Error("Código inválido.")
  const request = await start(ctx, "registration", code.trim())
  return generateRegistrationOptions({
    rpID: config.rpID, rpName: config.rpName, challenge: request.challenge,
    userID: new TextEncoder().encode(handle(ctx)), userName: ctx.state.username,
    userDisplayName: ctx.state.username, attestationType: "none", timeout: 60_000,
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    excludeCredentials: request.credentials,
  })
}

export async function loginOptions() {
  return options(await start(await context("authentication"), "authentication"))
}

function pending(ctx: Context, kind: Kind, id: string | null, credential: unknown) {
  return rpc<Pending | null>("admin_pending_proof", {
    p_token: ctx.token, p_kind: kind, p_id: id,
    p_credential: typeof credential === "string" && credential.length <= 1400 ? credential : null,
  })
}

function finish(ctx: Context, kind: Kind, id: string | null, row: Pending, result: object, next: string | null = null) {
  return rpc<Completion<Result>>("admin_finish_proof", {
    p_token: ctx.token, p_kind: kind, p_id: id, p_challenge: row.challenge, p_result: result, p_next: next,
  })
}

async function discard(ctx: Context, id: string | null, challenge: string | null, failed: boolean) {
  return rpc<boolean>("admin_discard_proof", {
    p_token: ctx.token, p_id: id, p_challenge: challenge, p_failed: failed,
  })
}

export async function cancelAdminProof(id: string | null, challenge: string | null, failed: boolean) {
  const ctx = await context("authentication")
  if (id !== null ? !uuid.test(id) : !challenge || !/^[\w-]{43}$/.test(challenge)) return invalid
  return await discard(ctx, id, challenge, failed === true) ? { ok: true as const } : invalid
}

export async function registerDevice(response: RegistrationResponseJSON) {
  const ctx = await context("registration")
  const row = await pending(ctx, "registration", null, null)
  if (!row) return false
  try {
    if (!response?.id || response.id !== response.rawId || response.type !== "public-key" ||
        JSON.stringify(response).length > 65536) throw new Error()
    const client = JSON.parse(Buffer.from(response.response.clientDataJSON, "base64url").toString("utf8"))
    if (client.crossOrigin || client.topOrigin) throw new Error()
    const { verified, registrationInfo: info } = await verifyRegistrationResponse({
      response, expectedChallenge: row.challenge, expectedOrigin: config.origin, expectedRPID: config.rpID,
      requireUserVerification: true,
    })
    if (!verified || !info?.userVerified || info.credential.id !== response.id) throw new Error()
    const { credential } = info
    return (await finish(ctx, "registration", null, row, {
      credential: credential.id, publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter, transports: credential.transports ?? [],
      deviceType: info.credentialDeviceType, backedUp: info.credentialBackedUp,
    })).ok
  } catch {
    await discard(ctx, null, row.challenge, true)
    return false
  }
}

export async function verifyLogin(response: AuthenticationResponseJSON) {
  const ctx = await context("authentication")
  const row = await pending(ctx, "authentication", null, response?.id)
  if (!row) return false
  const counter = await verifyAssertion({ response, id: "" }, row, handle(ctx))
  if (counter === null) {
    await discard(ctx, null, row.challenge, true)
    return false
  }
  return rotateAdminToken(true, async next => (await finish(ctx, "authentication", null, row, {
    credential: row.credential, previous: Number(row.counter), counter,
  }, next)).ok)
}

export async function prepareAdminProof(kind: AdminKind,
  build: (actor: string) => Promise<{payload: Record<string, unknown>; file: File | null}>,
): Promise<Preparation> {
  const ctx = await context(kind)
  const { payload, file } = await build(ctx.state.user_id)
  const review = await rpc<{ summary: string[]; revision: string }>("admin_review", {
    p_token: ctx.token, p_kind: kind, p_data: payload,
  })
  const op = bindOperation({
    userId: ctx.state.user_id, sessionId: ctx.state.sessionId, operation: kind,
    payload: { data: payload, adminSession: ctx.state.sessionId, revision: review.revision },
  })
  const started = await start(ctx, kind, undefined, op, file)
  return { ok: true, id: op.id, summary: review.summary, expiresAt: started.expiresAt, options: await options(started) }
}

export async function finishAdminProof(kind: AdminKind, proof: Assertion): Promise<Completion<Result>> {
  const ctx = await context(kind)
  if (typeof proof?.id !== "string" || !uuid.test(proof.id)) return invalid
  const row = await pending(ctx, kind, proof.id, proof.response?.id)
  if (!row || row.payload?.adminSession !== ctx.state.sessionId || row.challenge !== operationChallenge({
    id: proof.id, userId: ctx.state.user_id, sessionId: ctx.state.sessionId, operation: kind,
    nonce: row.nonce, payload: row.payload,
  })) return invalid
  const counter = await verifyAssertion(proof, row, handle(ctx))
  if (counter === null) {
    await discard(ctx, proof.id, null, true)
    return invalid
  }
  let undo: (() => Promise<void>) | undefined
  if (kind === "admin.avatar") {
    try {
      undo = await uploadAuthorizedFile(kind, row.payload.data.attachment, Buffer.from(row.file ?? "", "base64"))
    } catch {
      await discard(ctx, proof.id, null, false)
      return { ok: false, message: "No se pudo comprobar o guardar la fotografía." }
    }
  }
  const result = await finish(ctx, kind, proof.id, row, {
    credential: row.credential, previous: Number(row.counter), counter,
  })
  if (result.ok) return result
  await undo?.()
  return invalid
}
