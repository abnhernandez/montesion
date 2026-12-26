"use client"

import type { AccessRequest } from "@/components/automatic-access"
import { beginAuthentication, finishAuthentication, reportBiometricFailure } from "@/lib/biometric"
import { cancelBiometricOperation, reportOperationFailure } from "./cancel-action"
import type { Assertion, Completion, Preparation } from "./operation-types"

function blocked(lockedUntil: number) {
  return {
    ok: false as const,
    message: "Acceso temporalmente bloqueado.",
    retryAfter: Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000)),
  }
}

export async function memberAccess(
  authenticate = finishAuthentication,
): Promise<AccessRequest<true>> {
  const start = await beginAuthentication()
  if (!start.success) return { ok: false, message: start.message, retryAfter: "retryAfter" in start ? start.retryAfter : undefined }
  return {
    ok: true,
    options: start.options,
    finish: async response => {
      const result = await authenticate(response)
      if (result.success) return { ok: true, value: true }
      if ("message" in result) return { ok: false, message: result.message }
      if (result.locked) return blocked(result.lockedUntil)
      return { ok: false, message: "No se pudo confirmar tu identidad." }
    },
    cancel: async denied => {
      if (!denied) return
      const result = await reportBiometricFailure("authentication")
      if ("locked" in result && result.locked) return blocked(result.lockedUntil)
    },
  }
}

export async function readAccess<T>(
  preparation: Promise<Preparation>,
  finish: (proof: Assertion) => Promise<Completion<T>>,
): Promise<AccessRequest<T>> {
  const operation = await preparation
  if (!operation.ok) return operation
  const { id, options } = operation
  return {
    ok: true,
    options,
    finish: response => finish({ id, response }),
    cancel: denied => denied ? reportOperationFailure(id) : cancelBiometricOperation(id),
  }
}
