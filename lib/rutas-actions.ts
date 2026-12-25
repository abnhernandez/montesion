"use server"

import { normalizarCoordenadas } from "@/lib/coordenadas"
import { prepareOperation, finishOperation } from "@/lib/biometric/operations"
import type { Assertion } from "@/lib/biometric/operation-types"

export async function prepareLocation(lat: number, lng: number, accuracy: number) {
  return prepareOperation("route.save", async () => {
    if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 500)
      return { ok: false, message: "La ubicación no es suficientemente precisa." }
    return { payload: { ...normalizarCoordenadas({ lat, lng }), accuracy } }
  })
}

export async function finishLocation(proof: Assertion) {
  return finishOperation<{ lat: number; lng: number }>("route.save", proof)
}
