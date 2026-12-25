import "server-only"

import { createHash, randomBytes, randomUUID } from "node:crypto"
import type { MemberKind, OperationKind } from "./operation-types"

export type OperationPayload = {
  data: Record<string, unknown>
  adminSession: string | null
  revision: string
}

type Binding = {
  id: string
  userId: string
  sessionId: string
  operation: OperationKind
  payload: OperationPayload
  nonce: string
}

// Propiedades ordenadas por UTF-16 en todos los niveles. Los arrays conservan
// el orden. Rechazar valores no JSON antes de que el transporte pueda alterarlos.
export function canonicalJSON(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value)
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value)
  if (Array.isArray(value)) return "[" + value.map(canonicalJSON).join(",") + "]"
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const record = value as Record<string, unknown>
    return "{" + Object.keys(record).sort().map(key =>
      JSON.stringify(key) + ":" + canonicalJSON(record[key])).join(",") + "}"
  }
  throw new TypeError("La operación contiene un valor no serializable.")
}

export function operationChallenge(input: Binding) {
  return createHash("sha256")
    .update(canonicalJSON({ domain: "monte-sion/operation/v1", ...input }), "utf8")
    .digest("base64url")
}

export function bindOperation(input: Omit<Binding, "id" | "nonce">) {
  const binding = { ...input, id: randomUUID(), nonce: randomBytes(32).toString("base64url") }
  return { ...binding, challenge: operationChallenge(binding) }
}

export const businessRpc = {
  "profile.confirm": "biometric_commit_profile_confirmation",
  "profile.update": "biometric_commit_profile_update",
  "course.enroll": "biometric_commit_course_enrollment",
  "course.cancel": "biometric_commit_course_cancel",
  "lesson.complete": "biometric_commit_lesson_complete",
  "attendance.read": "biometric_commit_attendance_read",
  "camp.ticket": "biometric_commit_camp_ticket",
  "camp.checkin": "biometric_commit_camp_checkin",
  "velada.cancel": "biometric_commit_velada_cancel",
  "camp.cancel": "biometric_commit_camp_cancel",
  "camp.register": "biometric_commit_camp_registration",
  "velada.register": "biometric_commit_velada_registration",
  "route.save": "biometric_commit_route",
} as const satisfies Record<MemberKind, string>
