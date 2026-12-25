"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react"

import {
  Fingerprint,
  LoaderCircle,
  MailCheck,
  LockKeyhole,
} from "lucide-react"

import { startRegistration } from "@simplewebauthn/browser"

import {
  getBiometricStatus,
  beginRegistration,
  finishRegistration,
  reportBiometricFailure,
} from "@/lib/biometric"

import {
  requestEnrollmentCode,
  confirmEnrollmentCode,
} from "@/lib/register-actions"

import { signOut } from "@/lib/profile-actions"

type Security = Awaited<ReturnType<typeof getBiometricStatus>>

type Props = {
  onEnrolled: () => void
}

const buttonClass =
  "flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"

export default function BiometricEnrollment({
  onEnrolled,
}: Props) {
  const [security, setSecurity] = useState<Security | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [message, setMessage] = useState("")
  const [remaining, setRemaining] = useState(0)

  const processing = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const status = await getBiometricStatus()

      setSecurity(status)
      setRemaining(
        Math.max(0, Math.ceil((status.lockedUntil - Date.now()) / 1000)),
      )

      return status
    } catch {
      setSecurity(null)
      setMessage("No se pudo consultar la seguridad.")
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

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

  async function sendCode() {
    if (processing.current || locked || !security || security.registered) return

    processing.current = true
    setBusy(true)
    setMessage("")

    try {
      const result = await requestEnrollmentCode()

      if (!result.success) {
        setMessage(result.message)
        return
      }

      setCodeSent(true)
      setMessage("Consulta tu correo electrónico.")
    } catch {
      setMessage("No se pudo enviar el código.")
    } finally {
      processing.current = false
      setBusy(false)
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (processing.current || locked) return

    const formData = new FormData(event.currentTarget)

    processing.current = true
    setBusy(true)
    setMessage("")

    try {
      const result = await confirmEnrollmentCode(formData)

      if (!result.success) {
        setMessage(result.message)
        return
      }

      if (result.next === "verify") {
        onEnrolled()
        return
      }

      setCodeSent(false)
      await refresh()
    } catch {
      setMessage("No se pudo confirmar el código.")
    } finally {
      setBusy(false)
      processing.current = false
    }
  }

  async function enroll() {
    if (
      processing.current ||
      !security?.enrollmentAllowed ||
      security.registered ||
      locked
    ) return

    processing.current = true
    setBusy(true)
    setMessage("")

    let completed = false

    try {
      if (!window.isSecureContext || !window.PublicKeyCredential) {
        throw new Error("Este navegador no permite WebAuthn.")
      }

      const options = await beginRegistration()

      const response = await startRegistration({
        optionsJSON: options,
      }).catch(async (error: unknown) => {
        if (error instanceof Error && error.name === "NotAllowedError") {
          await reportBiometricFailure("registration")
        }

        throw error
      })

      const result = await finishRegistration(response)

      if (!result.success) {
        setMessage("No se pudo registrar la credencial.")
        return
      }

      completed = true

      // Registrar no concede acceso. La siguiente pantalla utiliza
      // beginAuthentication y finishAuthentication como segundo factor.
      onEnrolled()
    } catch (error) {
      setMessage(
        error instanceof Error && error.name === "NotAllowedError"
          ? "Operación cancelada o no autorizada."
          : "No se pudo configurar la credencial de seguridad.",
      )
    } finally {
      if (!completed) await refresh()

      setBusy(false)
      processing.current = false
    }
  }

  const Icon = loading || busy
    ? LoaderCircle
    : locked
      ? LockKeyhole
      : security?.enrollmentAllowed || security?.registered
        ? Fingerprint
        : MailCheck

  return (
    <div className="space-y-5 py-3 text-center">
      <div className="mx-auto flex size-20 items-center justify-center rounded-full bg-zinc-500/10">
        <Icon
          size={36}
          strokeWidth={1.5}
          className={
            loading || busy
              ? "animate-spin"
              : locked
                ? "text-red-500"
                : "text-current"
          }
        />
      </div>

      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          {locked
            ? "Acceso bloqueado"
            : security?.registered
              ? "Credencial configurada"
              : "Configura tu acceso biométrico"}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-[var(--auth-muted)]">
          {locked
            ? "Espera antes de volver a intentarlo."
            : security?.registered
              ? "Continúa para verificar tu identidad."
              : security?.enrollmentAllowed
                ? "Vincula la seguridad de tu dispositivo con tu cuenta."
                : "Confirma el correo para autorizar el alta de tu credencial."}
        </p>
      </div>

      {locked && (
        <p className="text-4xl font-light tabular-nums text-red-500">
          {String(Math.floor(remaining / 60)).padStart(2, "0")}
          :
          {String(remaining % 60).padStart(2, "0")}
        </p>
      )}

      {!locked && !loading && security?.registered && (
        <button type="button" className={buttonClass} onClick={onEnrolled}>
          Verificar identidad
        </button>
      )}

      {!locked && !loading && security?.enrollmentAllowed && !security.registered && (
        <button
          type="button"
          onClick={enroll}
          disabled={busy}
          className={buttonClass}
        >
          <Fingerprint size={18} strokeWidth={1.7} />
          {busy ? "Configurando..." : "Configurar acceso"}
        </button>
      )}

      {!locked && !loading && security && !security.registered &&
        !security.enrollmentAllowed && (
          codeSent ? (
            <form onSubmit={verifyCode} className="space-y-3">
              <label htmlFor="enrollment-code" className="sr-only">
                Código de confirmación
              </label>
              <input
                id="enrollment-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                minLength={6}
                maxLength={10}
                pattern="[0-9]{6,10}"
                placeholder="Código del correo"
                required
                disabled={busy}
                className="h-12 w-full rounded-2xl border border-black/10 bg-transparent px-4 text-center text-sm tracking-widest outline-none focus:border-foreground/50 dark:border-white/10"
              />

              <button type="submit" className={buttonClass} disabled={busy}>
                Confirmar código
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={sendCode}
                className="text-xs underline underline-offset-4 disabled:opacity-40"
              >
                Reenviar código
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={sendCode}
              className={buttonClass}
              disabled={busy}
            >
              Enviar código al correo
            </button>
          )
        )}

      {!security && !loading && (
        <button
          type="button"
          onClick={() => {
            setLoading(true)
            setMessage("")
            void refresh()
          }}
          className="text-sm underline underline-offset-4"
        >
          Volver a intentar
        </button>
      )}

      {message && !locked && (
        <p role="status" className="text-xs leading-relaxed text-[var(--auth-muted)]">
          {message}
        </p>
      )}

      <form action={signOut}>
        <button
          type="submit"
          disabled={busy}
          className="text-xs text-[var(--auth-muted)] disabled:opacity-40"
        >
          Cancelar configuración
        </button>
      </form>
    </div>
  )
}
