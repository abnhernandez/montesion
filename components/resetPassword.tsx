"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react"

import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  LoaderCircle,
  LockKeyhole,
  MailCheck,
  ShieldAlert,
} from "lucide-react"

import { startAuthentication } from "@simplewebauthn/browser"

import {
  getPasswordRecoveryStatus,
  confirmPasswordRecoveryEmail,
  beginPasswordReset,
  finishPasswordReset,
  reportRecoveryBiometricFailure,
  cancelPasswordRecovery,
} from "@/lib/password-recovery-actions"

type Props = {
  onBack: () => void
  onRestart: () => void
}

type RecoveryStatus = Awaited<ReturnType<typeof getPasswordRecoveryStatus>>

const buttonClass =
  "flex h-13 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-all hover:opacity-85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"

const fieldClass =
  "flex h-13 items-center gap-3 rounded-2xl border border-black/10 px-4 transition-colors focus-within:border-foreground/50 dark:border-white/10"

const inputClass =
  "h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--auth-muted)] disabled:opacity-60"

export default function ResetPassword({ onBack, onRestart }: Props) {
  const [status, setStatus] = useState<RecoveryStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState("")
  const [warning, setWarning] = useState("")
  const [remaining, setRemaining] = useState(0)
  const processing = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const current = await getPasswordRecoveryStatus()
      setStatus(current)
      setRemaining(Math.max(0, Math.ceil((current.lockedUntil - Date.now()) / 1000)))
      return current
    } catch {
      setStatus(null)
      setMessage("No se pudo consultar la recuperación.")
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  const locked = status?.locked ?? false
  const lockedUntil = status?.lockedUntil ?? 0

  useEffect(() => {
    if (!locked || !lockedUntil || completed) return

    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000))
      setRemaining(seconds)
      if (seconds === 0) {
        window.clearInterval(timer)
        void refresh()
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [locked, lockedUntil, completed, refresh])

  async function confirmEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (processing.current || status?.stage !== "email") return

    const form = event.currentTarget
    const formData = new FormData(form)

    processing.current = true
    setBusy(true)
    setMessage("")

    try {
      const result = await confirmPasswordRecoveryEmail(formData)
      if (!result.success) {
        setMessage(result.message)
      } else {
        form.reset()
      }
    } catch {
      setMessage("No se pudo confirmar el correo.")
    } finally {
      await refresh()
      processing.current = false
      setBusy(false)
    }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (
      processing.current ||
      status?.stage !== "biometric" ||
      locked ||
      completed
    ) return

    const form = event.currentTarget
    const formData = new FormData(form)
    const password = formData.get("password")
    const confirmation = formData.get("confirmPassword")

    if (typeof password !== "string" || password.length < 8 || password !== confirmation) {
      setMessage("Revisa que ambas contraseñas coincidan.")
      return
    }

    if (!window.isSecureContext || !window.PublicKeyCredential) {
      setMessage("Este navegador no permite la verificación WebAuthn.")
      return
    }

    processing.current = true
    setBusy(true)
    setMessage("")

    let changed = false

    try {
      const options = await beginPasswordReset(formData)

      const response = await startAuthentication({
        optionsJSON: options,
      }).catch(async (error: unknown) => {
        if (error instanceof Error && error.name === "NotAllowedError") {
          await reportRecoveryBiometricFailure()
        }
        throw error
      })

      const result = await finishPasswordReset(response, formData)

      if (!result.success) {
        setMessage(result.message)
        return
      }

      changed = true
      form.reset()
      setShowPassword(false)
      setWarning(result.warning ?? "")
      setCompleted(true)
    } catch (error) {
      setMessage(
        error instanceof Error && error.name === "NotAllowedError"
          ? "Verificación cancelada o no autorizada."
          : "No se pudo completar el restablecimiento.",
      )
    } finally {
      if (!changed) await refresh()
      processing.current = false
      setBusy(false)
    }
  }

  async function cancel(next: () => void) {
    if (processing.current) return

    processing.current = true
    setBusy(true)
    setMessage("")

    try {
      await cancelPasswordRecovery()
      next()
    } catch {
      setMessage("No se pudo cerrar la recuperación. Inténtalo nuevamente.")
    } finally {
      processing.current = false
      setBusy(false)
    }
  }

  const stage = status?.stage
  const Icon = loading || busy
    ? LoaderCircle
    : completed
      ? CheckCircle2
      : locked
        ? LockKeyhole
        : stage === "biometric"
          ? Fingerprint
          : stage === "unavailable" || stage === "expired"
            ? ShieldAlert
            : MailCheck

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <div className={`flex size-20 items-center justify-center rounded-full ${
          completed
            ? "bg-emerald-500/10 text-emerald-500"
            : locked
              ? "bg-red-500/10 text-red-500"
              : "bg-zinc-500/10"
        }`}>
          <Icon
            size={36}
            strokeWidth={1.5}
            className={loading || busy ? "animate-spin" : ""}
          />
        </div>

        <h2 className="text-lg font-semibold tracking-tight">
          {completed
            ? "Contraseña actualizada"
            : locked
              ? "Acceso bloqueado"
              : stage === "email"
                ? "Confirma tu correo"
                : stage === "biometric"
                  ? "Autoriza el cambio"
                  : stage === "unavailable"
                    ? "Recuperación no disponible"
                    : stage === "expired"
                      ? "La solicitud ha expirado"
                      : "Recuperación segura"}
        </h2>
      </div>

      {completed ? (
        <div className="space-y-4 text-center">
          <p className="text-sm text-[var(--auth-muted)]">
            Inicia sesión con tu nueva contraseña y completa la verificación biométrica.
          </p>
          {warning && (
            <p role="alert" className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
              {warning}
            </p>
          )}
          <button type="button" className={buttonClass} onClick={onBack}>
            Iniciar sesión <ArrowRight size={17} />
          </button>
        </div>
      ) : locked ? (
        <div className="space-y-2 text-center">
          <p className="text-4xl font-light tabular-nums text-red-500">
            {String(Math.floor(remaining / 60)).padStart(2, "0")}
            :
            {String(remaining % 60).padStart(2, "0")}
          </p>
          <p className="text-xs text-[var(--auth-muted)]">
            Tiempo para volver a intentarlo
          </p>
        </div>
      ) : stage === "email" ? (
        <form onSubmit={confirmEmail} className="space-y-4" aria-busy={busy}>
          <p className="text-center text-sm text-[var(--auth-muted)]">
            Si el correo está registrado, recibirás un código para continuar.
          </p>
          <label htmlFor="reset-code" className="block text-sm font-medium">
            Código de recuperación
          </label>
          <input
            id="reset-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            minLength={6}
            maxLength={10}
            pattern="[0-9]{6,10}"
            required
            disabled={busy}
            placeholder="Código del correo"
            className="h-13 w-full rounded-2xl border border-black/10 bg-transparent px-4 text-center text-sm tracking-widest outline-none focus:border-foreground/50 dark:border-white/10"
          />
          <button type="submit" disabled={busy} className={buttonClass}>
            {busy ? "Comprobando..." : "Confirmar código"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void cancel(onRestart)}
            className="w-full text-xs underline underline-offset-4 disabled:opacity-40"
          >
            Solicitar otro código
          </button>
        </form>
      ) : stage === "biometric" ? (
        <form onSubmit={resetPassword} className="space-y-4" aria-busy={busy}>
          <p className="text-center text-sm text-[var(--auth-muted)]">
            El cambio solo se aplicará después de verificar la seguridad de tu dispositivo.
          </p>

          <div className="space-y-2">
            <label htmlFor="new-password" className="text-sm font-medium">
              Nueva contraseña
            </label>
            <div className={fieldClass}>
              <LockKeyhole size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
              <input
                id="new-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                maxLength={4096}
                placeholder="Al menos 8 caracteres"
                required
                disabled={busy}
                className={inputClass}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--auth-muted)]"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="confirm-new-password" className="text-sm font-medium">
              Confirmar contraseña
            </label>
            <div className={fieldClass}>
              <LockKeyhole size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
              <input
                id="confirm-new-password"
                name="confirmPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                maxLength={4096}
                placeholder="Repite la contraseña"
                required
                disabled={busy}
                className={inputClass}
              />
            </div>
          </div>

          <button type="submit" disabled={busy} className={buttonClass}>
            <Fingerprint size={19} strokeWidth={1.7} />
            {busy ? "Verificando..." : "Autorizar con biometría"}
          </button>
        </form>
      ) : stage === "unavailable" ? (
        <p className="text-center text-sm leading-relaxed text-[var(--auth-muted)]">
          No hay una credencial biométrica registrada para completar esta recuperación.
          Contacta con el equipo responsable de las cuentas.
        </p>
      ) : stage === "expired" ? (
        <button
          type="button"
          disabled={busy}
          className={buttonClass}
          onClick={() => void cancel(onRestart)}
        >
          Iniciar otra recuperación
        </button>
      ) : !loading && (
        <button
          type="button"
          onClick={() => { setLoading(true); void refresh() }}
          className="w-full text-sm underline underline-offset-4"
        >
          Volver a intentar
        </button>
      )}

      {message && !completed && !locked && (
        <p role="alert" className="rounded-xl bg-red-500/5 p-3 text-xs leading-relaxed text-red-600 dark:text-red-400">
          {message}
        </p>
      )}

      {!completed && (
        <div className="border-t border-black/5 pt-5 text-center dark:border-white/5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void cancel(onBack)}
            className="text-sm font-medium underline-offset-4 hover:underline disabled:opacity-40"
          >
            Cancelar y volver al login
          </button>
        </div>
      )}
    </div>
  )
}
