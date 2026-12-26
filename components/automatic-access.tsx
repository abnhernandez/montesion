"use client"

import { useEffect, useEffectEvent, useLayoutEffect, useState, type ReactNode } from "react"
import { startAuthentication, WebAuthnAbortService } from "@simplewebauthn/browser"
import type { Assertion, Failure, Prepared } from "@/lib/biometric/operation-types"

type Result<T> = Failure | { ok: true; value: T }

export type AccessRequest<T> = Failure | {
  ok: true
  options: Prepared["options"]
  finish: (response: Assertion["response"]) => Promise<Result<T>>
  cancel: (denied: boolean) => Promise<Failure | { ok: true } | void>
}

export function RetryAccess({ seconds = 0, retry }: { seconds?: number; retry: () => void }) {
  const [remaining, setRemaining] = useState(seconds)
  useEffect(() => {
    if (!seconds) return
    const until = Date.now() + seconds * 1000
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000))
      setRemaining(left)
      if (!left) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [seconds])
  return <button type="button" disabled={remaining > 0} onClick={retry}
    className="rounded-full border px-6 py-3 font-medium disabled:opacity-60">
    {remaining ? `Reintentar en ${remaining} s` : "Reintentar"}
  </button>
}

type Props<T> = {
  prepare: () => Promise<AccessRequest<T>>
  children?: (value: T) => ReactNode
  onVerified?: () => void
  exit?: ReactNode
  lockAfter?: number
}

// Solo para iniciar sesión o abrir una vista. Las escrituras conservan su
// revisión explícita en BiometricConfirmButton.
export default function AutomaticAccess<T>({ prepare, children, onVerified, exit, lockAfter }: Props<T>) {
  const [result, setResult] = useState<Result<T> | null>(null)
  const [attempt, setAttempt] = useState(0)
  const request = useEffectEvent(prepare)
  const verified = useEffectEvent(() => onVerified?.())
  const isView = !!children

  // Next.js conserva páginas ocultas. Quitar el resultado antes de que
  // la vista pueda volver a pintarse al navegar con Atrás.
  useLayoutEffect(() => () => setResult(null), [])

  useEffect(() => {
    let active = true
    let started = false
    let prompting = false
    let granted = false
    let timer: number

    function lock() {
      granted = false
      window.clearTimeout(timer)
      setResult(null)
      setAttempt(n => n + 1)
    }

    async function open() {
      if (!active || started || document.hidden) return
      started = true
      if (!window.isSecureContext || !window.PublicKeyCredential) {
        setResult({ ok: false, message: "Abre el sitio por HTTPS en un navegador compatible con claves de seguridad." })
        return
      }

      try {
        const challenge = await request()
        if (!active || document.hidden) {
          if (active) started = false
          if (challenge.ok) await challenge.cancel(false)
          return
        }
        if (!challenge.ok) return setResult(challenge)

        let response: Assertion["response"]
        try {
          prompting = true
          response = await startAuthentication({ optionsJSON: challenge.options })
        } catch (error) {
          const denied = active && error instanceof Error && error.name === "NotAllowedError"
          const cancelled = await challenge.cancel(denied)
          if (active) setResult(cancelled && !cancelled.ok ? cancelled
            : { ok: false, message: "No se completó la verificación del dispositivo." })
          return
        } finally {
          prompting = false
        }
        if (!active) return
        const access = await challenge.finish(response)
        if (!active) return
        if (!access.ok) return setResult(access)
        if (document.hidden && isView) return lock()
        granted = true
        setResult(access)
        if (lockAfter) timer = window.setTimeout(lock, lockAfter)
        verified()
      } catch {
        if (active) setResult({ ok: false, message: "No se pudo comprobar el acceso. Revisa tu conexión e inténtalo de nuevo." })
      }
    }

    function visibility() {
      // El aviso nativo puede ocultar la pestaña durante la verificación.
      if (document.hidden && granted && lockAfter) lock()
      else if (!document.hidden) void open()
    }

    // No lanzar diálogos durante la precarga ni el montaje de prueba de React.
    timer = window.setTimeout(open, 0)
    document.addEventListener("visibilitychange", visibility)
    window.addEventListener("pagehide", lock)
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", visibility)
      window.removeEventListener("pagehide", lock)
      if (prompting) WebAuthnAbortService.cancelCeremony()
    }
  }, [attempt, lockAfter, isView])

  if (!result) return null
  if (result.ok) return children ? <div data-access-ready>{children(result.value)}</div> : null

  return (
    <section data-access-ready className="mx-auto flex min-h-[60svh] max-w-sm flex-col items-center justify-center gap-4 px-5 text-center text-sm">
      <p role="alert">{result.message}</p>
      {result.loginRequired
        ? <a href="/login" className="underline">Iniciar sesión</a>
        : <RetryAccess seconds={result.retryAfter} retry={() => {
            setResult(null)
            setAttempt(n => n + 1)
          }} />}
      {exit}
    </section>
  )
}
