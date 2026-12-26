import "server-only"

function webAuthnSite() {
  const productionDomain = process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
    : undefined
  let origin = process.env.WEBAUTHN_ORIGIN?.trim()
  let rpID = process.env.WEBAUTHN_RP_ID?.trim().toLowerCase()

  // Solo la configuración del servidor puede identificar el sitio. Los dominios
  // de vista previa y las cabeceras de la petición no son orígenes de confianza.
  if (productionDomain) {
    if (!origin || /^https?:\/\/localhost(:\d+)?\/?$/i.test(origin)) {
      origin = `https://${productionDomain}`
    }
    if (rpID === "localhost") rpID = undefined
  }

  if (!origin || !URL.canParse(origin)) return null
  const url = new URL(origin)
  const local = url.hostname === "localhost" && process.env.NODE_ENV !== "production"
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null

  rpID ||= url.hostname
  if (rpID !== url.hostname && !url.hostname.endsWith("." + rpID)) return null
  if (rpID === "vercel.app" || (!local && !rpID.includes("."))) return null

  // El navegador firma el origen sin barra final ni puerto predeterminado.
  return { origin: url.origin, rpID }
}

const site = webAuthnSite()

export const BIOMETRIC_CONFIG = {
  rpName: process.env.WEBAUTHN_RP_NAME?.trim() || "Monte Sion Atzompa",
  rpID: site?.rpID ?? "",
  origin: site?.origin ?? "",

  maxAttempts: 3,
  lockDuration: 60_000,
  challengeDuration: 120_000,
} as const
