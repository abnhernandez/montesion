"use client"

import { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { startAuthentication } from "@simplewebauthn/browser"
import { Check, Fingerprint, LoaderCircle } from "lucide-react"
import { cancelBiometricOperation, reportOperationFailure } from "@/lib/biometric/cancel-action"
import type { Assertion, Completion, Failure, Preparation, Prepared } from "@/lib/biometric/operation-types"

type Props<T> = {
  label: string
  prepare: () => Promise<Preparation>
  finish: (proof: Assertion) => Promise<Completion<T>>
  onSuccess?: (value: T, message: string) => void
  onBusy?: (busy: boolean) => void
  cancelProof?: (id: string, failed: boolean) => Promise<{ ok: true } | Failure>
  disabled?: boolean
  className?: string
}

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
const primary = "bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"

export default function BiometricConfirmButton<T = null>({
  label, prepare, finish, onSuccess, onBusy, disabled, cancelProof, className = primary,
}: Props<T>) {
  const heading = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const running = useRef(false)
  const [operation, setOperation] = useState<Prepared | null>(null)
  const [phase, setPhase] = useState<"ready" | "preparing" | "review" | "signing" | "success">("ready")
  const [failure, setFailure] = useState<Failure | null>(null)
  const [message, setMessage] = useState("")
  const [seconds, setSeconds] = useState(0)
  const busy = phase === "preparing" || phase === "signing"

  useEffect(() => {
    const modal = dialog.current
    if (!operation || !modal) return
    modal.showModal()
    return () => modal.close()
  }, [operation])

  useEffect(() => {
    if (!failure?.retryAfter) return
    const until = performance.now() + failure.retryAfter * 1000
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((until - performance.now()) / 1000))
      setSeconds(left)
      if (!left) {
        setFailure(null)
        window.clearInterval(timer)
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [failure])

  useEffect(() => {
    if (!operation || phase !== "review") return
    const timer = window.setTimeout(() => {
      if (running.current) return
      setOperation(null)
      setPhase("ready")
      setFailure({ ok: false, message: "La autorización venció. Solicita una nueva." })
      onBusy?.(false)
    }, Math.max(0, Date.parse(operation.expiresAt) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [operation, phase, onBusy])

  function fail(result: Failure) {
    setOperation(null)
    setSeconds(result.retryAfter ?? 0)
    setFailure(result)
    setPhase("ready")
    onBusy?.(false)
  }

  async function begin() {
    if (running.current || operation || disabled || seconds > 0) return
    running.current = true
    onBusy?.(true)
    setPhase("preparing")
    setFailure(null)
    setMessage("")
    try {
      if (!window.isSecureContext || !window.PublicKeyCredential) {
        return fail({ ok: false, message: "Necesitas un dispositivo compatible con WebAuthn y una conexión segura." })
      }
      const result = await prepare()
      if (!result.ok) return fail(result)
      setOperation(result)
      setPhase("review")
    } catch {
      fail({ ok: false, message: "No se pudo preparar la operación. Inténtalo de nuevo." })
    } finally {
      running.current = false
    }
  }

  function discard(id: string, denied = false) {
    if (cancelProof) return cancelProof(id, denied)
    return denied ? reportOperationFailure(id) : cancelBiometricOperation(id)
  }

  async function cancel() {
    if (!operation || running.current) return
    running.current = true
    setPhase("signing")
    try {
      const result = await discard(operation.id)
      if (!result.ok) return fail(result)
      setOperation(null)
      setPhase("ready")
      setMessage("Operación cancelada.")
      onBusy?.(false)
    } catch {
      fail({ ok: false, message: "No se pudo confirmar la cancelación. El desafío vencerá automáticamente." })
    } finally {
      running.current = false
    }
  }

  async function confirm() {
    if (running.current || !operation) return
    running.current = true
    setPhase("signing")
    try {
      let response: Assertion["response"]
      try {
        response = await startAuthentication({ optionsJSON: operation.options })
      } catch (error) {
        const result = await discard(operation.id, error instanceof Error && error.name === "NotAllowedError")
        return fail(result.ok ? { ok: false, message: "Se canceló la verificación del dispositivo." } : result)
      }
      const result = await finish({ id: operation.id, response })
      if (!result.ok) return fail(result)
      setOperation(null)
      setMessage(result.message)
      setPhase("success")
      onBusy?.(false)
      onSuccess?.(result.value, result.message)
    } catch {
      fail({ ok: false, message: "Se interrumpió la conexión. Consulta el estado antes de reintentar." })
    } finally {
      running.current = false
    }
  }

  return (
    <div className="min-w-0 space-y-2">
      <button type="button" onClick={begin} aria-haspopup="dialog" aria-busy={busy}
        disabled={disabled || busy || !!operation || seconds > 0}
        className={`${button} ${className}`}>
        {busy ? <LoaderCircle aria-hidden size={19} className="motion-safe:animate-spin" />
          : phase === "success" ? <Check aria-hidden size={19} /> : <Fingerprint aria-hidden size={20} />}
        {seconds ? `Reintentar en ${seconds} s` : busy ? "Verificando…" : label}
      </button>
      {failure && <p role="alert" className="text-sm text-red-700 dark:text-red-300">
        {failure.message} {failure.loginRequired &&
          <Link href="/login" className="font-semibold underline">Iniciar sesión</Link>}
      </p>}
      <p role="status" className="text-sm empty:hidden">{message}</p>
      <dialog ref={dialog} aria-labelledby={heading}
        onCancel={(event) => { event.preventDefault(); void cancel() }}
        className="fixed inset-0 m-auto max-h-[88dvh] w-[min(92vw,26rem)] overflow-y-auto rounded-3xl bg-white p-6 text-left text-zinc-900 shadow-xl backdrop:bg-black/55 dark:bg-zinc-900 dark:text-zinc-100">
        <h2 id={heading} className="text-xl font-semibold tracking-tight">Revisa la operación</h2>
        <ul className="my-5 space-y-2 text-sm leading-6 whitespace-pre-wrap wrap-anywhere">
          {operation?.summary.map((line, index) => <li key={index}>{line}</li>)}
        </ul>
        <p className="mb-5 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
          Autoriza solo si reconoces estos datos. Esta verificación sirve para una sola operación y vence en 90 segundos.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={button} disabled={busy} onClick={cancel}>Cancelar</button>
          <button type="button" className={`${button} ${primary}`} disabled={busy} onClick={confirm}>
            {busy ? <LoaderCircle aria-hidden size={18} className="motion-safe:animate-spin" /> : <Fingerprint aria-hidden size={19} />}
            {busy ? "Verificando…" : "Autorizar"}
          </button>
        </div>
      </dialog>
    </div>
  )
}
