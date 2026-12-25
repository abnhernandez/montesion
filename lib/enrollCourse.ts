"use server"

import { revalidatePath } from "next/cache"
import { finishOperation, prepareOperation } from "@/lib/biometric/operations"
import type { Assertion } from "@/lib/biometric/operation-types"

type CourseKind = "course.enroll" | "course.cancel"

export async function prepareCourse(kind: CourseKind, id: string, church: string) {
  if (kind !== "course.enroll" && kind !== "course.cancel") throw new Error("Operación inválida.")
  return prepareOperation(kind, async ({ supabase }) => {
    const { data } = await supabase.from("courses").select("id, churches!inner(slug)")
      .eq("id", id).eq("status", "published").eq("churches.slug", church).maybeSingle()
    return data ? { payload: { id: data.id, church } } :
      { ok: false, message: "No tienes acceso a este curso." }
  })
}

export async function finishCourse(kind: CourseKind, proof: Assertion) {
  if (kind !== "course.enroll" && kind !== "course.cancel") throw new Error("Operación inválida.")
  const result = await finishOperation(kind, proof)
  if (result.ok) revalidatePath("/iglesias/[churchSlug]/escuela", "layout")
  return result
}
