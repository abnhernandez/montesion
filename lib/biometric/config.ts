import "server-only"

export const BIOMETRIC_CONFIG = {
  rpName: process.env.WEBAUTHN_RP_NAME!,
  rpID: process.env.WEBAUTHN_RP_ID!,
  origin: process.env.WEBAUTHN_ORIGIN!,

  maxAttempts: 3,
  lockDuration: 60_000,
  challengeDuration: 120_000,
} as const