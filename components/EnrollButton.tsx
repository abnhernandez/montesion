"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { enrollCourse } from "@/lib/enrollCourse";

type Props = {
  courseId: string;
  churchSlug: string;
};

export default function EnrollButton({
  courseId,
  churchSlug,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handleEnroll() {
    setError("");

    startTransition(async () => {
      try {
        const result = await enrollCourse(
          courseId,
          churchSlug
        );

        if (!result.ok) {
          setError(result.message);
          return;
        }

        router.refresh();
      } catch {
        setError("Ocurrió un error. Inténtalo nuevamente.");
      }
    });
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={handleEnroll}
        disabled={pending}
        className="inline-flex min-h-12 w-auto gap-2 rounded-xl bg-white
        px-6 py-3 text-sm font-semibold text-black
        transition hover:opacity-50
        disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            Inscribiendo...
          </>
        ) : (
          <>
            Inscribirme al curso
            <ArrowRight size={18} />
          </>
        )}
      </button>

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}