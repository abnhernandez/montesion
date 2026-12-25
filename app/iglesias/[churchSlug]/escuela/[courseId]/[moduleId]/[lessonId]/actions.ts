"use server"

import { revalidatePath } from "next/cache"
import { finishOperation, prepareOperation } from "@/lib/biometric/operations"
import type { Assertion } from "@/lib/biometric/operation-types"

export async function prepareLesson(lessonId: string) {
  return prepareOperation("lesson.complete", async ({ supabase }) => {
    const { data } = await supabase.from("course_lessons").select("id")
      .eq("id", lessonId).eq("status", "published").maybeSingle()
    return data ? { payload: { id: data.id } } : { ok: false, message: "No tienes acceso a esta lección." }
  })
}

export async function finishLesson(proof: Assertion) {
  const result = await finishOperation("lesson.complete", proof)
  if (result.ok) revalidatePath("/iglesias/[churchSlug]/escuela", "layout")
  return result
}
