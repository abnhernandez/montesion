import "server-only"

function emailAddress(raw: string) {
  const email = raw.trim().toLowerCase()
  if (!email) return null
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_{|}~-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ||
      email.includes("..") || email.startsWith(".") || email.includes(".@"))
    throw new Error("Revisa la dirección de correo.")
  return email
}

export function supportEmail() {
  try {
    return emailAddress(process.env.MONTE_SION_SUPPORT_EMAIL ?? "")
  } catch {
    console.error("[admin] MONTE_SION_SUPPORT_EMAIL no es válido.")
    return null
  }
}

export function optionalAdminEmail(value: FormDataEntryValue | null) {
  if (value !== null && typeof value !== "string") throw new Error("Correo inválido.")
  const email = emailAddress(value ?? "")
  if (email && email === supportEmail()) throw new Error("El correo de soporte es de uso institucional.")
  return email
}
