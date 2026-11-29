
"use client";

import { useState, useTransition } from "react";
import { markLessonCompleted } from "@/app/iglesias/[churchSlug]/escuela/[courseId]/[moduleId]/[lessonId]/actions";

type Props = {
  lessonId: string;
  returnPath: string;
  initialCompleted: boolean;
};

export default function LessonCompleteButton({
  lessonId,
  returnPath,
  initialCompleted,
}: Props) {
  const [completed, setCompleted] = useState(initialCompleted);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handleComplete() {
    setError("");

    startTransition(async () => {
      try {
        await markLessonCompleted(lessonId, returnPath);
        setCompleted(true);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Ocurrió un error."
        );
      }
    });
  }

  return (
    <div className="space-y-3">

      <button
        type="button"
        onClick={handleComplete}
        disabled={completed || isPending}
        className={`w-full rounded-full px-6 py-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:focus-visible:outline-amber-400 ${
          completed
            ? "cursor-default bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400"
            : "bg-black dark:bg-white dark:text-black text-white hover:bg-zinc-800 dark:hover:bg-zinc-200"
        }`}
      >
        {isPending
          ? "Guardando progreso..."
          : completed
            ? "✓ Lección completada"
            : "✓ Marcar como completada"}
      </button>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {completed && (
        <p className="text-center text-sm text-amber-600 dark:text-amber-400">
          ¡Excelente! Has completado esta lección.
        </p>
      )}

    </div>
  );
}