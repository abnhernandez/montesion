
"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"

import { createSupabaseServerClient } from "@/lib/supabase/server"

export async function signOut() {
  const supabase = await createSupabaseServerClient()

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

  revalidatePath("/", "layout")

  redirect("/login")
}