
"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  onBack: () => void;
};

function EyeIcon({ hidden }: { hidden: boolean }) {
  return hidden ? (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.7a2 2 0 002.7 2.7M9.9 4.2A10.8 10.8 0 0112 4c5.5 0 9 5.5 9 8a9.7 9.7 0 01-2.1 3.3M6.2 6.3A11.4 11.4 0 003 12c0 2.5 3.5 8 9 8a9.8 9.8 0 004.1-.9" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export default function ResetPassword({ onBack }: Props) {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const passwordsMatch = confirmation.length > 0 && password === confirmation;
  const confirmationHasError = confirmation.length > 0 && password !== confirmation;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        setError("El enlace ha caducado. Solicita uno nuevo.");
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        setError("No se pudo actualizar la contraseña.");
        return;
      }

      setSuccess(true);
    } catch {
      setError("Ocurrió un error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center text-center">
        {/* iOS-inspired spatial glass success state */}
        <div className="mb-5 grid h-16 w-16 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/15 text-emerald-600 shadow-[0_12px_32px_rgba(16,185,129,0.18)] backdrop-blur-xl dark:text-emerald-300">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 12l4 4L19 7" />
          </svg>
        </div>

        <h2 className="text-2xl font-semibold tracking-tight text-[var(--auth-text)]">
          Contraseña actualizada
        </h2>
        <p className="mt-3 max-w-xs text-sm leading-6 text-[var(--auth-muted)]">
          Tu contraseña se ha cambiado correctamente. Ya puedes ingresar con tus nuevos datos.
        </p>

        <button
          type="button"
          onClick={async () => {
            const supabase = createSupabaseBrowserClient();
            await supabase.auth.signOut();
            router.replace("/login");
            router.refresh();
          }}
          className="auth-button mt-7"
        >
          Ir al inicio de sesión
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={loading} className="space-y-5" noValidate>
      <div>
        <label htmlFor="new-password" className="auth-label">
          Nueva contraseña
        </label>
        <div className="relative">
          <svg viewBox="0 0 24 24" aria-hidden="true"           className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--auth-muted)]" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="5" y="10" width="14" height="10" rx="3" />
            <path strokeLinecap="round" d="M8 10V7a4 4 0 018 0v3" />
          </svg>
          <input
            id="new-password"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 8 caracteres"
            aria-invalid={Boolean(error && password.length < 8)}
            aria-describedby="password-hint"
            className="auth-input pl-12 pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            className="auth-password-toggle absolute right-1 top-1/2 -translate-y-1/2"
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
          >
            <EyeIcon hidden={showPassword} />
          </button>
        </div>
        <p id="password-hint" className="mt-2 px-1 text-xs text-[var(--auth-muted)]">
          Usa al menos 8 caracteres.
        </p>
      </div>

      <div>
        <label htmlFor="confirm-new-password" className="auth-label">
          Confirmar nueva contraseña
        </label>
        <div className="relative">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--auth-muted)]" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="5" y="10" width="14" height="10" rx="3" />
            <path strokeLinecap="round" d="M8 10V7a4 4 0 018 0v3" />
          </svg>
          <input
            id="confirm-new-password"
            type={showConfirmation ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="Repite tu contraseña"
            aria-invalid={confirmationHasError}
            aria-describedby={confirmationHasError ? "confirmation-error" : undefined}
            className={`auth-input pl-12 pr-12 ${
              confirmationHasError
                ? "border-red-600 focus-visible:border-red-600"
                : passwordsMatch ? "border-emerald-600" : ""
            }`}
          />
          <button
            type="button"
            onClick={() => setShowConfirmation((visible) => !visible)}
            className="auth-password-toggle absolute right-1 top-1/2 -translate-y-1/2"
            aria-label={showConfirmation ? "Ocultar confirmación" : "Mostrar confirmación"}
            aria-pressed={showConfirmation}
          >
            <EyeIcon hidden={showConfirmation} />
          </button>
        </div>
        {confirmationHasError && (
          <p id="confirmation-error" className="mt-2 px-1 text-xs font-medium text-[var(--auth-danger)]">
            Las contraseñas no coinciden.
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="auth-button"
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2" role="status">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/35 border-t-current motion-reduce:animate-none" />
            Actualizando...
          </span>
        ) : (
          "Guardar nueva contraseña"
        )}
      </button>

      <p className="text-center">
        <button
          type="button"
          onClick={onBack}
          className="auth-back min-h-11 px-4 py-2 text-sm"
        >
          Volver al acceso
        </button>
      </p>
    </form>
  );
}