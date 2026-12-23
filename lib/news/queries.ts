import "server-only"

import { createSupabaseServerClient } from "@/lib/supabase/server"
import type { News } from "@/lib/news/types"

export async function getPublishedNews(): Promise<News[]> {
  const supabase = await createSupabaseServerClient()

  const { data, error } = await supabase
    .from("noticias")
    .select(`
      id,
      title,
      slug,
      description,
      image_url,
      category,
      created_at
    `)
    .eq("is_published", true)
    .order("created_at", { ascending: false })

  if (error) {
    console.error("[news] Error fetching news:", error.message)

    throw new Error("No fue posible cargar las noticias.")
  }

  return data ?? []
}