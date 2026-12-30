import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/server"

export const adminKinds = [
  "admin.profile", "admin.password", "admin.avatar", "admin.create", "admin.manage",
  "admin.activate", "admin.revoke_all", "admin.enroll", "admin.revoke",
  "admin.area", "admin.transfer", "admin.accept", "admin.link", "admin.unlink",
  "admin.event.create", "admin.event.edit", "admin.event.delete",
  "admin.review.save", "admin.review.delete", "admin.review.visibility",
] as const

export type AdminKind = typeof adminKinds[number]

export type OperationKind = AdminKind | MemberKind | "community.moderate"
export type MemberKind =
  | "profile.confirm" | "profile.update"
  | "course.enroll" | "course.cancel" | "lesson.complete"
  | "camp.ticket" | "camp.register" | "velada.register" | "route.save"
  | "attendance.read" | "camp.checkin" | "velada.cancel" | "camp.cancel"

export type Failure = {
  ok: false
  message: string
  retryAfter?: number
  loginRequired?: boolean
  issues?: Record<string, string | undefined>
}

export type Prepared = {
  ok: true
  id: string
  summary: string[]
  options: PublicKeyCredentialRequestOptionsJSON
  expiresAt: string
}

export type Preparation = Prepared | Failure

export type Assertion = {
  id: string
  response: AuthenticationResponseJSON
}

export type Completion<T = null> = Failure | {
  ok: true
  message: string
  value: T
}
