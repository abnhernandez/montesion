
"use server"

import { prepareOperation, finishOperation } from "@/lib/biometric/operations"
import type { Assertion } from "@/lib/biometric/operation-types"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"

import { createAdminDb } from "@/lib/supabase/admin"
import { createSupabaseServerClient } from "@/lib/supabase/server"

export async function signOut() {
  const supabase = await createSupabaseServerClient()

  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  const { error } = await supabase.auth.signOut({
    scope: "local",
  })

  if (error) {
    console.error("[PROFILE] Sign out failed", {
      code: error.code,
      message: error.message,
    })

    throw new Error("No se pudo cerrar la sesión.")
  }

  if (claims?.sub && typeof claims.session_id === "string") {
    const { error: revokeError } = await createAdminDb().from("biometric_verified_sessions")
      .delete().eq("user_id", claims.sub).eq("session_id", claims.session_id)
    if (revokeError) console.error("[PROFILE] Session cleanup", revokeError.code)
  }
  revalidatePath("/", "layout")

  redirect("/login")
}
type PersonalKind = "profile.confirm" | "profile.update" | "camp.cancel" | "velada.cancel"

function checkKind(kind: PersonalKind) {
  if (!["profile.confirm", "profile.update", "camp.cancel", "velada.cancel"].includes(kind)) {
    throw new Error("Operación inválida.")
  }
}

export async function preparePersonal(kind: PersonalKind, input: string) {
  checkKind(kind)
  return prepareOperation(kind, async () => {
    if (kind === "profile.confirm") return { payload: {} }
    if (kind === "profile.update") {
      const name = input.trim().replace(/\s+/g, " ")
      if (name.length < 2 || name.length > 120 || /\p{C}/u.test(name)) {
        return { ok: false, message: "Escribe un nombre de 2 a 120 caracteres." }
      }
      return { payload: { name } }
    }
    return { payload: { id: input } }
  })
}

export async function finishPersonal(kind: PersonalKind, proof: Assertion) {
  checkKind(kind)
  const result = await finishOperation(kind, proof)
  if (result.ok) revalidatePath("/perfil")
  return result
}
