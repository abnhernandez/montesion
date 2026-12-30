"use client"

import { useRef, useState, type FormEvent } from "react"

import {
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  LoaderCircle,
  Mail,
  UserRound,
  LockKeyhole,
} from "lucide-react"

import {
  registerAccount,
  confirmRegistration,
  resendRegistrationCode,
} from "@/lib/register-actions"

import BiometricEnrollment from "@/components/biometric-enrollment"

type RegisterUserProps = {
  pendingEmail?: string
  onBack: () => void
  onPasswordVerified: () => void
}

type Step = "register" | "confirm" | "enroll"

const fieldClass =
  "flex h-13 items-center gap-3 rounded-2xl border border-black/10 px-4 transition-colors focus-within:border-foreground/50 dark:border-white/10"

const inputClass =
  "h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--auth-muted)] disabled:opacity-60"

const buttonClass =
  "flex h-13 w-full items-center justify-center gap-2.5 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-all hover:opacity-85 active:scale-[0.98] disabled:cursor-wait disabled:opacity-50"

export default function RegisterUser({
  pendingEmail = "",
  onBack,
  onPasswordVerified,
}: RegisterUserProps) {
  const [step, setStep] = useState<Step>(pendingEmail ? "confirm" : "register")
  const [email, setEmail] = useState(pendingEmail)
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const processing = useRef(false)

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (processing.current) return

    const form = event.currentTarget
    const formData = new FormData(form)

    processing.current = true
    setPending(true)
    setError("")
    setMessage("")

    try {
      const result = await registerAccount(formData)

      if (!result.success) {
        setError(result.message)
        return
      }

      form.reset()
      setShowPassword(false)
      setEmail(result.email)
      setStep("confirm")
    } catch {
      setError("No se pudo completar el registro.")
    } finally {
      processing.current = false
      setPending(false)
    }
  }

  async function handleConfirmation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (processing.current) return

    const form = event.currentTarget
    const formData = new FormData(form)

    processing.current = true
    setPending(true)
    setError("")
    setMessage("")

    try {
      const result = await confirmRegistration(formData)

      if (!result.success) {
        setError(result.message)
        return
      }

      form.reset()
      setShowPassword(false)

      if (result.next === "verify") {
        onPasswordVerified()
        return
      }

      setStep("enroll")
    } catch {
      setError("No se pudo confirmar el correo.")
    } finally {
      processing.current = false
      setPending(false)
    }
  }

  async function resendCode() {
    if (processing.current) return

    processing.current = true
    setPending(true)
    setError("")
    setMessage("")

    try {
      const formData = new FormData()
      formData.set("email", email)

      const result = await resendRegistrationCode(formData)

      if (!result.success) {
        setError(result.message)
        return
      }

      setMessage("Si hay un registro pendiente, recibirás otro código.")
    } catch {
      setError("No se pudo solicitar otro código.")
    } finally {
      processing.current = false
      setPending(false)
    }
  }

  const passwordToggleLabel = showPassword
    ? "Ocultar contraseña"
    : "Mostrar contraseña"

  const passwordToggle = (
    <button
      type="button"
      disabled={pending}
      onClick={() => setShowPassword((current) => !current)}
      aria-label={passwordToggleLabel}
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--auth-muted)] hover:bg-black/5 dark:hover:bg-white/10"
    >
      {showPassword ? (
        <EyeOff size={18} strokeWidth={1.7} />
      ) : (
        <Eye size={18} strokeWidth={1.7} />
      )}
    </button>
  )

  if (step === "enroll") {
    return (
      <BiometricEnrollment onEnrolled={onPasswordVerified} />
    )
  }

  return (
    <div className="w-full">
      <div
        className="mb-6 flex gap-1.5"
        aria-label={step === "register"
          ? "Paso 1 de 3: crear cuenta"
          : "Paso 2 de 3: confirmar correo"}
      >
        <span className="h-1 flex-1 rounded-full bg-foreground" />
        <span className={`h-1 flex-1 rounded-full ${step === "confirm"
          ? "bg-foreground"
          : "bg-zinc-500/15"}`} />
        <span className="h-1 flex-1 rounded-full bg-zinc-500/15" />
      </div>

      {step === "register" ? (
        <form onSubmit={handleRegister} className="space-y-4" aria-busy={pending}>

          <div className="space-y-2">
            <label htmlFor="register-name" className="text-sm font-medium">Nombre</label>

            <div className={fieldClass}>
              <UserRound size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
              <input
                id="register-name"
                name="name"
                autoComplete="name"
                maxLength={100}
                placeholder="Tu nombre completo"
                required
                disabled={pending}
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="register-email" className="text-sm font-medium">Correo electrónico</label>

            <div className={fieldClass}>
              <Mail size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                placeholder="correo@ejemplo.com"
                required
                disabled={pending}
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="register-password" className="text-sm font-medium">Contraseña</label>

            <div className={fieldClass}>
              <LockKeyhole size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
              <input
                id="register-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                maxLength={4096}
                placeholder="Al menos 8 caracteres"
                required
                disabled={pending}
                className={inputClass}
              />
              {passwordToggle}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="register-confirm-password" className="text-sm font-medium">Confirmar contraseña</label>

            <div className={fieldClass}>
              <LockKeyhole size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
              <input
                id="register-confirm-password"
                name="confirmPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                maxLength={4096}
                placeholder="Repite la contraseña"
                required
                disabled={pending}
                className={inputClass}
              />
            </div>
          </div>

          <button type="submit" disabled={pending} className={buttonClass}>
            {pending ? (
              <><LoaderCircle size={17} className="animate-spin" /> Creando cuenta...</>
            ) : (
              <>Continuar <ArrowRight size={17} strokeWidth={1.8} /></>
            )}
          </button>

        </form>
      ) : (
        <form onSubmit={handleConfirmation} className="space-y-4" aria-busy={pending}>
          <input type="hidden" name="email" value={email} />

          <div className="rounded-2xl bg-zinc-500/10 p-4 text-sm leading-relaxed">
            <p className="font-medium">Revisa tu correo y la carpeta de spam</p>
            <p className="mt-1 text-xs text-[var(--auth-muted)]">
              Si tu registro está pendiente, busca el último código en <span className="break-all">{email}</span>.
              Si ya confirmaste tu cuenta, inicia sesión.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="register-code" className="text-sm font-medium">Código de confirmación</label>

            <input
              id="register-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              minLength={6}
              maxLength={10}
              pattern="[0-9]{6,10}"
              placeholder="Código recibido"
              required
              disabled={pending}
              className="h-13 w-full rounded-2xl border border-black/10 bg-transparent px-4 text-center text-sm tracking-widest outline-none focus:border-foreground/50 dark:border-white/10"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="confirm-email-password" className="text-sm font-medium">Tu contraseña</label>

            <div className={fieldClass}>
              <LockKeyhole size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
              <input
                id="confirm-email-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                maxLength={4096}
                placeholder="Vuelve a introducirla"
                required
                disabled={pending}
                className={inputClass}
              />
              {passwordToggle}
            </div>
          </div>

          <button type="submit" disabled={pending} className={buttonClass}>
            {pending ? (
              <><LoaderCircle size={17} className="animate-spin" /> Verificando...</>
            ) : (
              <>Confirmar correo <ArrowRight size={17} strokeWidth={1.8} /></>
            )}
          </button>

          <button
            type="button"
            disabled={pending}
            onClick={resendCode}
            className="w-full text-xs underline underline-offset-4 disabled:opacity-40"
          >
            Reenviar código
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-500/5 p-3 text-xs leading-relaxed text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="mt-4 text-xs text-[var(--auth-muted)]">
          {message}
        </p>
      )}

      <div className="mt-5 flex items-center justify-center gap-2 text-xs text-[var(--auth-muted)]">
        <Fingerprint size={16} strokeWidth={1.7} />
        Configuración biométrica obligatoria
      </div>

      <div className="mt-6 border-t border-black/5 pt-5 text-center dark:border-white/5">
        <button
          type="button"
          disabled={pending}
          onClick={onBack}
          className="text-sm font-medium underline-offset-4 hover:underline disabled:opacity-40"
        >
          Volver al inicio de sesión
        </button>
      </div>
    </div>
  )
}
