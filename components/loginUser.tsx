"use client"

import {
  useRef,
  useState,
  type FormEvent,
} from "react"

import {
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from "lucide-react"

import {
  signInWithCredentials,
} from "@/lib/login-actions"

type LoginFormProps = {
  onRegister: (pendingEmail?: string) => void
  onForgotPassword: () => void
  onPasswordVerified: () => void
}

export default function LoginForm({
  onRegister,
  onForgotPassword,
  onPasswordVerified,
}: LoginFormProps) {
  const [showPassword, setShowPassword] =
    useState(false)

  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  const processing = useRef(false)

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (processing.current) return

    const form = event.currentTarget
    const formData = new FormData(form)

    processing.current = true
    setPending(true)
    setError("")

    try {
      const result = await signInWithCredentials(
        formData,
      )

      if (!result.success) {
        if (result.confirmationRequired) {
          const email = String(formData.get("email")).trim()
          form.reset()
          onRegister(email)
          return
        }
        setError(result.message)
        return
      }

      // Eliminar las credenciales del formulario.
      form.reset()
      setShowPassword(false)

      // Primer factor completado.
      // Activar la etapa biométrica del componente padre.
      onPasswordVerified()

    } catch {
      setError(
        "No se pudo completar el acceso. Inténtalo nuevamente.",
      )
    } finally {
      processing.current = false
      setPending(false)
    }
  }

  return (
    <div className="w-full">

      <form
        onSubmit={handleSubmit}
        className="space-y-5"
        aria-busy={pending}
      >

        {/* EMAIL */}

        <div className="space-y-2">

          <label
            htmlFor="login-email"
            className="text-sm font-medium"
          >
            Correo electrónico
          </label>

          <div className="group flex h-13 items-center gap-3 rounded-2xl border border-black/10 px-4 transition-colors focus-within:border-foreground/50 dark:border-white/10">

            <Mail
              size={19}
              strokeWidth={1.7}
              className="shrink-0 text-[var(--auth-muted)]"
            />

            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              placeholder="correo@ejemplo.com"
              required
              disabled={pending}
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--auth-muted)] disabled:opacity-60"
            />

          </div>

        </div>

        {/* PASSWORD */}

        <div className="space-y-2">

          <label
            htmlFor="login-password"
            className="text-sm font-medium"
          >
            Contraseña
          </label>

          <div className="group flex h-13 items-center gap-3 rounded-2xl border border-black/10 px-4 transition-colors focus-within:border-foreground/50 dark:border-white/10">

            <LockKeyhole
              size={19}
              strokeWidth={1.7}
              className="shrink-0 text-[var(--auth-muted)]"
            />

            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Tu contraseña"
              maxLength={4096}
              required
              disabled={pending}
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--auth-muted)] disabled:opacity-60"
            />

            <button
              type="button"
              disabled={pending}
              onClick={() =>
                setShowPassword((current) => !current)
              }
              aria-label={
                showPassword
                  ? "Ocultar contraseña"
                  : "Mostrar contraseña"
              }
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--auth-muted)] transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            >
              {showPassword ? (
                <EyeOff size={18} strokeWidth={1.7} />
              ) : (
                <Eye size={18} strokeWidth={1.7} />
              )}
            </button>

          </div>

        </div>

        {/* PASSWORD RECOVERY */}

        <div className="flex justify-end">

          <button
            type="button"
            disabled={pending}
            onClick={onForgotPassword}
            className="text-xs font-medium underline-offset-4 transition-opacity hover:underline disabled:opacity-50"
          >
            ¿Olvidaste tu contraseña?
          </button>

        </div>

        {/* ERROR */}

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-500/10 bg-red-500/5 px-4 py-3 text-xs leading-relaxed text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}

        {/* SUBMIT */}

        <button
          type="submit"
          disabled={pending}
          className="flex h-13 w-full items-center justify-center gap-2.5 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-all duration-200 hover:opacity-85 active:scale-[0.98] disabled:cursor-wait disabled:opacity-50"
        >

          {pending ? (
            <>
              <LoaderCircle
                size={18}
                className="animate-spin"
              />

              Verificando credenciales...
            </>
          ) : (
            <>
              Continuar

              <ArrowRight
                size={17}
                strokeWidth={1.8}
              />
            </>
          )}

        </button>

        {/* SECURITY */}

        <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--auth-muted)]">

          <Fingerprint
            size={15}
            strokeWidth={1.7}
          />

          Verificación de seguridad en dos pasos

        </div>

      </form>

      {/* REGISTER */}

      <div className="mt-7 border-t border-black/5 pt-6 text-center dark:border-white/5">

        <p className="text-sm text-[var(--auth-muted)]">
          ¿No tienes una cuenta?{" "}

          <button
            type="button"
            disabled={pending}
            onClick={() => onRegister()}
            className="font-semibold text-foreground underline-offset-4 hover:underline disabled:opacity-50"
          >
            Regístrate
          </button>

        </p>

      </div>

    </div>
  )
}
