"use client"

import { useRef, useState, type FormEvent } from "react"
import { ArrowRight, Mail, LoaderCircle, Fingerprint } from "lucide-react"

import { requestPasswordRecovery } from "@/lib/password-recovery-actions"

type Props = {
  onBack: () => void
  onRecoveryRequested: () => void
}

export default function ForgotPassword({
  onBack,
  onRecoveryRequested,
}: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const processing = useRef(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (processing.current) return

    const form = event.currentTarget
    const formData = new FormData(form)

    processing.current = true
    setPending(true)
    setError("")

    try {
      const result = await requestPasswordRecovery(formData)

      if (!result.success) {
        setError(result.message)
        return
      }

      form.reset()
      onRecoveryRequested()
    } catch {
      setError("No se pudo iniciar la recuperación.")
    } finally {
      processing.current = false
      setPending(false)
    }
  }

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} className="space-y-5" aria-busy={pending}>
        <div className="space-y-2">
          <label htmlFor="recovery-email" className="text-sm font-medium">
            Correo electrónico
          </label>
          <div className="flex h-13 items-center gap-3 rounded-2xl border border-black/10 px-4 transition-colors focus-within:border-foreground/50 dark:border-white/10">
            <Mail size={19} strokeWidth={1.7} className="shrink-0 text-[var(--auth-muted)]" />
            <input
              id="recovery-email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              required
              disabled={pending}
              placeholder="correo@ejemplo.com"
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--auth-muted)] disabled:opacity-60"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-red-500/5 p-3 text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-all hover:opacity-85 active:scale-[0.98] disabled:cursor-wait disabled:opacity-50"
        >
          {pending ? (
            <><LoaderCircle size={18} className="animate-spin" /> Enviando...</>
          ) : (
            <>Enviar código <ArrowRight size={17} strokeWidth={1.8} /></>
          )}
        </button>
      </form>

      <div className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-[var(--auth-muted)]">
        <Fingerprint size={17} strokeWidth={1.7} className="mt-0.5 shrink-0" />
        <p>
          Para restablecer tu contraseña necesitarás confirmar tu correo
          y verificar la credencial de seguridad que ya registraste.
        </p>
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