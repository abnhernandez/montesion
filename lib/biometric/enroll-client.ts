"use client"

import { startRegistration } from "@simplewebauthn/browser"
import { beginRegistration, finishRegistration, reportBiometricFailure } from "@/lib/biometric"

export async function enrollMemberDevice() {
  if (!window.isSecureContext || !window.PublicKeyCredential) {
    return { success: false as const, message: "Abre el sitio por HTTPS en un navegador compatible con claves de seguridad." }
  }

  const start = await beginRegistration()
  if (!start.success) return start

  let response
  try {
    response = await startRegistration({ optionsJSON: start.options })
  } catch (error) {
    const name = error instanceof Error ? error.name : ""
    if (name === "NotAllowedError") {
      await reportBiometricFailure("registration")
      return { success: false as const, message: "Operación cancelada o no autorizada." }
    }
    if (name === "SecurityError") {
      return { success: false as const, message: "El navegador no permite crear una clave en esta dirección. Abre el sitio oficial en tu navegador." }
    }
    return { success: false as const, message: "El dispositivo no pudo crear la clave. Comprueba que tengas activado el bloqueo de pantalla." }
  }

  return finishRegistration(response)
}
