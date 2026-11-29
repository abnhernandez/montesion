
"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function markLessonCompleted(
  lessonId: string,
  returnPath: string
) {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Debes iniciar sesión.");
  }

  // Verificar que la lección sea accesible
  const { data: lesson, error: lessonError } = await supabase
    .from("course_lessons")
    .select("id")
    .eq("id", lessonId)
    .eq("status", "published")
    .maybeSingle();

  if (lessonError || !lesson) {
    throw new Error("No tienes acceso a esta lección.");
  }

  // Guardar progreso
  const { error } = await supabase
    .from("lesson_progress")
    .upsert(
      {
        user_id: user.id,
        lesson_id: lessonId,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "user_id,lesson_id",
      }
    );

  if (error) {
    throw new Error("No se pudo guardar tu progreso.");
  }

  revalidatePath(returnPath);

  return { success: true };
}