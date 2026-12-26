"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Fingerprint, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react"
import { startAuthentication } from "@simplewebauthn/browser"

import {
  getBiometricStatus,
  beginAuthentication,
  finishAuthentication,
  reportBiometricFailure,
} from "@/lib/biometric"

import { signOut } from "@/lib/profile-actions"
import BiometricEnrollment from "@/components/biometric-enrollment"

type Security = Awaited<ReturnType<typeof getBiometricStatus>>
type Props = { onVerified: () => void }
type Phase = "loading" | "ready" | "verifying" | "success" | "error"

export default function BiometricLogin({ onVerified }: Props) {
  const [security, setSecurity] = useState<Security | null>(null)
  const [phase, setPhase] = useState<Phase>("loading")
  const [remaining, setRemaining] = useState(0)
  const [message, setMessage] = useState("")

  const processing = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const result = await getBiometricStatus()

      setSecurity(result)
      setRemaining(
        Math.max(0, Math.ceil((result.lockedUntil - Date.now()) / 1000)),
      )

      return result
    } catch {
      setSecurity(null)
      setMessage("No se pudo consultar el estado de seguridad.")
      return null
    }
  }, [])

  const load = useCallback(async () => {
    setPhase("loading")
    const result = await refresh()
    setPhase(result ? "ready" : "error")
  }, [refresh])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const locked = security?.locked ?? false
  const lockedUntil = security?.lockedUntil ?? 0

  useEffect(() => {
    if (!locked || !lockedUntil) return

    const timer = window.setInterval(() => {
      const seconds = Math.max(
        0,
        Math.ceil((lockedUntil - Date.now()) / 1000),
      )

      setRemaining(seconds)

      if (seconds === 0) {
        window.clearInterval(timer)
        void refresh()
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [locked, lockedUntil, refresh])

  async function verifyIdentity() {
    if (
      processing.current ||
      phase === "success" ||
      !security?.registered ||
      locked
    ) return

    processing.current = true
    setPhase("verifying")
    setMessage("")

    let verified = false

    try {
      // La sesión ya autorizada por el servidor puede continuar.
      // Una sesión nueva no tendrá este permiso.
      const current = await refresh()

      if (!current || current.locked || !current.registered) return

      if (current.verified) {
        verified = true
        setPhase("success")
        onVerified()
        return
      }

      if (!window.isSecureContext || !window.PublicKeyCredential) {
        throw new Error("WebAuthn no disponible.")
      }

      const start = await beginAuthentication()
      if (!start.success) {
        setMessage(start.message)
        return
      }

      const response = await startAuthentication({
        optionsJSON: start.options,
      }).catch(async (error: unknown) => {
        if (error instanceof Error && error.name === "NotAllowedError") {
          await reportBiometricFailure("authentication")
        }
        throw error
      })

      const result = await finishAuthentication(response)

      if (!result.success) {
        setMessage("message" in result ? result.message : "No se pudo confirmar tu identidad.")
        return
      }

      verified = true
      setPhase("success")

      onVerified()
    } catch (error) {
      setMessage(
        error instanceof Error && error.name === "NotAllowedError"
          ? "Verificación cancelada o no autorizada."
          : "No se pudo completar la verificación.",
      )
    } finally {
      if (!verified) {
        await refresh()
        setPhase("ready")
      }
      processing.current = false
    }
  }

  const loading = phase === "loading"
  const verifying = phase === "verifying"
  const success = phase === "success"

  // Un registro interrumpido (o una cuenta anterior sin credencial)
  // debe completar antes el alta, no obtener acceso normal.
  if (!loading && security && !security.registered) {
    return (
      <BiometricEnrollment
        onEnrolled={() => {
          setMessage("")
          void load()
        }}
      />
    )
  }

  const Icon = loading || verifying
    ? LoaderCircle
    : locked
      ? LockKeyhole
      : success
        ? ShieldCheck
        : Fingerprint

  return (
    <div className="flex flex-col items-center py-5 text-center">
      <div className={`flex size-24 items-center justify-center rounded-full transition-colors duration-300 ${
        locked
          ? "bg-red-500/10 text-red-500"
          : success
            ? "bg-emerald-500/10 text-emerald-500"
            : "bg-zinc-500/10 text-current"
      }`}>
        <Icon
          size={44}
          strokeWidth={1.5}
          className={loading || verifying ? "animate-spin" : ""}
        />
      </div>

      <h2 className="mt-6 text-lg font-semibold tracking-tight">
        {locked
          ? "Acceso bloqueado"
          : success || security?.verified
            ? "Identidad verificada"
            : "Verificación de seguridad"}
      </h2>

      {locked && (
        <div className="mt-5">
          <p className="text-4xl font-light tabular-nums text-red-500">
            {String(Math.floor(remaining / 60)).padStart(2, "0")}
            :
            {String(remaining % 60).padStart(2, "0")}
          </p>

          <p className="mt-2 text-xs text-[var(--auth-muted)]">
            Tiempo para volver a intentarlo
          </p>
        </div>
      )}

      {message && !locked && (
        <p className="mt-4 text-xs text-red-500" role="alert">{message}</p>
      )}

      {security?.registered && (
        <button
          type="button"
          onClick={verifyIdentity}
          disabled={locked || loading || verifying || success}
          className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {verifying
            ? "Verificando..."
            : locked
              ? "Temporalmente bloqueado"
              : success
                ? "Acceso confirmado"
                : security.verified
                  ? "Continuar"
                  : "Verificar identidad"}
        </button>
      )}

      {!security && !loading && (
        <button
          type="button"
          onClick={() => {
            setMessage("")
            void load()
          }}
          className="mt-6 text-sm underline"
        >
          Volver a intentar
        </button>
      )}

      {!success && (
        <form action={signOut} className="mt-6">
          <button
            type="submit"
            disabled={verifying}
            className="text-xs text-[var(--auth-muted)] hover:opacity-70 disabled:opacity-40"
          >
            Cancelar inicio de sesión
          </button>
        </form>
      )}
    </div>
  )
}
