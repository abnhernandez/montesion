
import "server-only"

import { createClient } from "@supabase/supabase-js"

export function createAdminDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) {
    throw new Error(
      "[SUPABASE ADMIN] Falta NEXT_PUBLIC_SUPABASE_URL"
    )
  }

  if (!serviceRoleKey) {
    throw new Error(
      "[SUPABASE ADMIN] Falta SUPABASE_SERVICE_ROLE_KEY"
    )
  }

  if (
    serviceRoleKey === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    serviceRoleKey === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    serviceRoleKey.startsWith("sb_publishable_")
  ) {
    throw new Error(
      "[SUPABASE ADMIN] Se está utilizando una clave pública."
    )
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}