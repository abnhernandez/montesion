"use server"

import { notifySupport } from "@/lib/admin-notifications"
import { revalidatePath } from "next/cache"
import { eventInput } from "@/lib/eventosAdmin"
import { reviewInput } from "@/lib/resenasAdmin"
import { areaInput } from "@/lib/configuracionAdmin"
import { adminProfileInput } from "@/lib/perfilAdmin"
import { accountInput, temporaryPassword } from "@/lib/usuariosAdmin"
import { prepareAdminProof, finishAdminProof, cancelAdminProof, loginOptions, registerOptions, registerDevice, verifyLogin } from "./admin-proofs"
import type { RegistrationResponseJSON, AuthenticationResponseJSON } from "@simplewebauthn/server"
import { deleteAdminSession } from "@/lib/session"
import { adminKinds, type AdminKind, type Assertion } from "./operation-types"

async function validated(kind: AdminKind, form: FormData, actor: string) {
  if (kind.startsWith("admin.event.")) return eventInput(kind, form)
  if (kind.startsWith("admin.review.")) return reviewInput(kind, form)
  if (["admin.profile","admin.password","admin.avatar"].includes(kind)) return adminProfileInput(kind, form, actor)
  if (["admin.link","admin.unlink","admin.create","admin.manage","admin.activate","admin.revoke_all","admin.enroll","admin.revoke"].includes(kind)) return accountInput(kind, form)
  return areaInput(kind, form)
}

export async function prepareAdmin(kind: AdminKind, form: FormData) {
  if (!adminKinds.includes(kind)) throw new Error("Operación inválida.")
  if (!(form instanceof FormData)) throw new Error("Formulario inválido.")
  try {
    return await prepareAdminProof(kind, async (actor) => {
      const payload = await validated(kind, form, actor)
      const file = kind === "admin.avatar" ? form.get("avatar") : null
      return { payload, file: file instanceof File ? file : null }
    })
  } catch (error) {
    return { ok: false as const, message: error instanceof Error && error.constructor === Error
      ? error.message : "No se pudo preparar la operación. Revisa tus permisos." }
  }
}

export async function finishAdmin(kind: AdminKind, proof: Assertion) {
  if (!adminKinds.includes(kind)) throw new Error("Operación inválida.")
  const result = await finishAdminProof(kind, proof)
  if (!result.ok) return result
  notifySupport(kind)
  if (kind === "admin.password") await deleteAdminSession()
  revalidatePath("/admin", "layout")
  revalidatePath("/perfil")
  revalidatePath("/login/admin")
  if (kind.startsWith("admin.event.")) revalidatePath("/eventos")
  if (kind.startsWith("admin.review.")) revalidatePath("/")
  return { ...result, value: result.value?.seed ? temporaryPassword(result.value.seed) : result.value?.code ?? null }
}

export async function startAdminRegistration(code: string) {
  return registerOptions(code)
}

export async function finishAdminRegistration(response: RegistrationResponseJSON) {
  const registered = await registerDevice(response)
  if (registered) notifySupport("registration")
  return registered
}

export async function startAdminAuthentication() {
  return loginOptions()
}

export async function finishAdminAuthentication(response: AuthenticationResponseJSON) {
  return verifyLogin(response)
}

export async function cancelAdminChallenge(challenge: string, failed: boolean) {
  return cancelAdminProof(null, challenge, failed)
}

export async function cancelAdminOperation(id: string, failed: boolean) {
  return cancelAdminProof(id, null, failed)
}
