"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function enrollCourse(
  courseId: string,
  churchSlug: string
) {
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.rpc(
    "enroll_in_course",
    {
      p_course_id: courseId,
    }
  );

  if (error) {
    return {
      ok: false,
      message: "No fue posible realizar tu inscripción.",
    };
  }

  revalidatePath(
    `/iglesias/${churchSlug}/escuela`
  );

  revalidatePath(
    `/iglesias/${churchSlug}/escuela/${courseId}`
  );

  return {
    ok: true,
    message: "Te has inscrito correctamente.",
  };
}