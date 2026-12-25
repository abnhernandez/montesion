"use server"

import { cancelOperation } from "./operations"

export async function cancelBiometricOperation(id: string) {
  return cancelOperation(id)
}

export async function reportOperationFailure(id: string) {
  return cancelOperation(id, "denied")
}
