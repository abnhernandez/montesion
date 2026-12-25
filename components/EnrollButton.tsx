"use client"

import BiometricConfirmButton from "./biometric-confirm-button"
import { prepareCourse, finishCourse } from "@/lib/enrollCourse"

type Props = { courseId: string; churchSlug: string; cancel?: boolean }

export default function EnrollButton({ courseId, churchSlug, cancel }: Props) {
  const kind = cancel ? "course.cancel" : "course.enroll"
  return <BiometricConfirmButton
    label={cancel ? "Cancelar mi inscripción" : "Inscribirme al curso"}
    prepare={() => prepareCourse(kind, courseId, churchSlug)}
    finish={(proof) => finishCourse(kind, proof)}
  />
}
