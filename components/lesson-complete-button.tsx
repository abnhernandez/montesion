"use client"

import BiometricConfirmButton from "./biometric-confirm-button"
import { prepareLesson, finishLesson } from "@/app/iglesias/[churchSlug]/escuela/[courseId]/[moduleId]/[lessonId]/actions"

export default function LessonCompleteButton({ lessonId, initialCompleted }: {
  lessonId: string
  initialCompleted: boolean
}) {
  if (initialCompleted) return <p role="status" className="text-center text-sm text-amber-600 dark:text-amber-400">
    ¡Excelente! Has completado esta lección.
  </p>
  return <BiometricConfirmButton label="Marcar como completada"
    prepare={() => prepareLesson(lessonId)} finish={finishLesson} />
}
