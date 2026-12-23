
"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import {
  startRegistration,
  startAuthentication,
} from "@simplewebauthn/browser"

import {
  getBiometricStatus,
  beginRegistration,
  finishRegistration,
  beginAuthentication,
  finishAuthentication,
  reportBiometricFailure,
} from "@/lib/biometric"

type Security = {
  registered: boolean
  locked: boolean
  lockedUntil: number
  attempts: number
}

export default function BiometricPage() {
  const [security, setSecurity] = useState<Security | null>(null)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  const [message, setMessage] = useState("")
  const [remaining, setRemaining] = useState(0)

  const processing = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const result = await getBiometricStatus()

      setSecurity(result)

      setRemaining(
        Math.max(
          0,
          Math.ceil((result.lockedUntil - Date.now()) / 1000)
        )
      )
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo consultar la seguridad."
      )
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const lockedUntil = security?.lockedUntil ?? 0

  useEffect(() => {
    if (!lockedUntil) return

    const timer = window.setInterval(() => {
      const seconds = Math.max(
        0,
        Math.ceil((lockedUntil - Date.now()) / 1000)
      )

      setRemaining(seconds)

      if (seconds === 0) {
        window.clearInterval(timer)
        setMessage("")
        void refresh()
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [lockedUntil, refresh])

  const locked = security?.locked ?? false

  async function handleBiometric() {
    if (!security || locked || processing.current) return

    processing.current = true
    setBusy(true)
    setMessage("")
    setSuccess(false)

    const purpose = security.registered
      ? "authentication"
      : "registration"

    try {
      if (!window.isSecureContext || !window.PublicKeyCredential) {
        throw new Error("WebAuthn no está disponible.")
      }

      if (purpose === "registration") {
        const options = await beginRegistration()

        const response = await startRegistration({
          optionsJSON: options,
        }).catch(async (error: unknown) => {
          if (error instanceof Error && error.name === "NotAllowedError") {
            await reportBiometricFailure("registration")
          }

          throw error
        })

        await finishRegistration(response)

        setMessage("Credencial vinculada correctamente.")
      } else {
        const options = await beginAuthentication()

        const response = await startAuthentication({
          optionsJSON: options,
        }).catch(async (error: unknown) => {
          if (error instanceof Error && error.name === "NotAllowedError") {
            await reportBiometricFailure("authentication")
          }

          throw error
        })

        const result = await finishAuthentication(response)

        if (!result.success) {
          setMessage("No se pudo verificar tu identidad.")
          return
        }

        setSuccess(true)
        setMessage("Identidad verificada correctamente.")
      }
    } catch (error) {
      setMessage(
        error instanceof Error && error.name === "NotAllowedError"
          ? "Operación cancelada o no autorizada."
          : error instanceof Error
            ? error.message
            : "No se pudo completar la operación."
      )
    } finally {
      await refresh()
      setBusy(false)
      processing.current = false
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#f5f6fa] px-5 dark:bg-[#09090b]">

      <div
        className={`pointer-events-none absolute left-1/2 top-1/3 size-80 -translate-x-1/2 rounded-full blur-[110px] transition-colors duration-700 ${
          locked
            ? "bg-red-500/15"
            : success
              ? "bg-emerald-500/15"
              : "bg-blue-500/15"
        }`}
      />

      <section className="relative w-full max-w-sm rounded-[36px] border border-white/70 bg-white/75 p-8 text-center shadow-[0_20px_80px_-30px_rgba(0,0,0,0.15)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">

        <div
          className={`mx-auto mb-8 flex size-28 items-center justify-center rounded-[36px] transition-all duration-500 ${
            locked
              ? "bg-red-500/10 text-red-500"
              : success
                ? "bg-emerald-500/10 text-emerald-500"
                : "bg-blue-500/10 text-blue-600"
          } ${busy ? "animate-pulse" : ""}`}
        >
          <svg
            width="56"
            height="56"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {locked ? (
              <>
                <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                <path d="M12 8v4M12 16h.01" />
              </>
            ) : success ? (
              <path d="m5 12 4 4L19 6" />
            ) : (
              <>
                <path d="M2 12a10 10 0 0 1 18-6" />
                <path d="M2 16h.01" />
                <path d="M21.8 8.9A10 10 0 0 1 22 12v2" />
                <path d="M5 19.5C6 16 6 13 6 12a6 6 0 0 1 12 0v2" />
                <path d="M8.5 22c.5-1.5 1.5-5 1.5-10a2 2 0 0 1 4 0c0 1 0 3-.5 5" />
                <path d="M14 21h.01" />
                <path d="M17 21c.5-1 1-3 1-4" />
              </>
            )}
          </svg>
        </div>

        <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-zinc-400">
          Secure identity
        </span>

        <h1 className="mt-3 text-[28px] font-semibold tracking-tight text-zinc-900 dark:text-white">
          {locked
            ? "Acceso bloqueado"
            : success
              ? "Identidad verificada"
              : security?.registered
                ? "Verifica tu identidad"
                : "Configura tu acceso"}
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
          {locked
            ? "Tu cuenta está protegida temporalmente por seguridad."
            : "Utiliza la seguridad de tu dispositivo para confirmar tu identidad."}
        </p>

        {locked && (
          <div className="mt-8">
            <div className="text-5xl font-light tabular-nums tracking-tighter text-red-500">
              {String(Math.floor(remaining / 60)).padStart(2, "0")}
              :
              {String(remaining % 60).padStart(2, "0")}
            </div>

            <p className="mt-2 text-xs text-zinc-400">
              Tiempo para volver a intentarlo
            </p>

            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-red-500/10">
              <div
                className="h-full rounded-full bg-red-500 transition-all duration-1000"
                style={{
                  width: `${Math.min(100, remaining / 60 * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {!locked && !success && security && (
          <div className="mt-6 flex justify-center gap-2">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className={`h-1.5 w-8 rounded-full transition-colors ${
                  index < security.attempts
                    ? "bg-red-500"
                    : "bg-zinc-200 dark:bg-zinc-800"
                }`}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleBiometric}
          disabled={!security || busy || locked || success}
          className={`mt-8 flex h-14 w-full items-center justify-center gap-3 rounded-full text-sm font-medium transition-all duration-300 active:scale-[0.97] disabled:cursor-not-allowed ${
            locked
              ? "bg-zinc-100 text-zinc-400 dark:bg-zinc-800"
              : success
                ? "bg-emerald-600 text-white"
                : "bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
          }`}
        >
          {busy && (
            <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          )}

          {!security
            ? "Comprobando seguridad..."
            : locked
              ? "Temporalmente bloqueado"
              : busy
                ? "Esperando verificación..."
                : success
                  ? "Identidad confirmada"
                  : security.registered
                    ? "Verificar mi identidad"
                    : "Configurar biometría"}
        </button>

        {message && !locked && (
          <p
            role="status"
            className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400"
          >
            {message}
          </p>
        )}

        <div className="mt-8 flex items-center justify-center gap-2 text-[11px] text-zinc-400">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-emerald-500"
          >
            <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
            <path d="m9 12 2 2 4-4" />
          </svg>

          Protección del lado del servidor
        </div>

      </section>
    </main>
  )
}