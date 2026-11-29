"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  onBack: () => void;
};

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[20px] w-[20px] fill-none stroke-current" strokeWidth="1.8">
      {hidden ? (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 10.7a2 2 0 002.7 2.7M9.7 5.2A11.8 11.8 0 0112 5c5.5 0 9 7 9 7a16 16 0 01-2.1 3.1M6.2 6.2C4.2 7.6 3 10 3 12c0 0 3.5 7 9 7a9.8 9.8 0 004-.8" />
        </>
      ) : (
        <>
          <path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      )}
    </svg>
  );
}

export default function RegisterUser({ onBack }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const confirmationHasError = Boolean(confirmPassword && password !== confirmPassword);

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/login?mode=confirmed")}`,
        },
      });

      if (error) {
        setError(
          error.message.toLowerCase().includes("already registered")
            ? "Este correo ya tiene una cuenta."
            : "No se pudo crear la cuenta. Inténtalo nuevamente."
        );
        return;
      }

      if (data.session) {
        router.replace("/");
        router.refresh();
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
      <section
        aria-labelledby="register-success-title"
        className="py-2 text-center"
      >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--auth-accent-soft)] text-[var(--auth-accent)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8 fill-none stroke-current" strokeWidth="1.8">
            <rect x="3" y="5" width="18" height="14" rx="3" />
            <path d="M4 7l8 6 8-6" />
          </svg>
        </div>
        <h2 id="register-success-title" className="text-2xl font-semibold tracking-tight text-[var(--auth-text)]">
          Revisa tu correo
        </h2>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[var(--auth-muted)]">
          Hemos enviado un enlace de confirmación a <strong className="font-semibold text-[var(--auth-text)]">{email}</strong>. Confirma tu dirección para activar tu cuenta.
        </p>
        <button type="button" onClick={onBack} className="auth-button mt-7">
          Volver al acceso
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Crear cuenta" className="w-full">
      <form
        onSubmit={handleSubmit}
        aria-busy={loading}
        className="space-y-4"
      >
        <div>
          <label className="auth-label" htmlFor="register-name">Nombre completo</label>
          <input
            id="register-name"
            name="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            placeholder="Tu nombre"
            className="auth-input"
          />
        </div>

        <div>
          <label className="auth-label" htmlFor="register-email">Correo electrónico</label>
          <input
            id="register-email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            inputMode="email"
            placeholder="nombre@correo.com"
            className="auth-input"
          />
        </div>

        <div>
          <label className="auth-label" htmlFor="register-password">Contraseña</label>
          <div className="relative">
            <input
              id="register-password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              aria-describedby="password-help"
              className="auth-input pr-14"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={showPassword}
              className="auth-password-toggle absolute right-1 top-1/2 -translate-y-1/2"
            >
              <EyeIcon hidden={showPassword} />
            </button>
          </div>
          <p id="password-help" className="mt-2 px-1 text-xs text-[var(--auth-muted)]">Usa al menos 8 caracteres.</p>
        </div>

        <div>
          <label className="auth-label" htmlFor="register-confirm">Confirmar contraseña</label>
          <input
            id="register-confirm"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Repite tu contraseña"
            aria-invalid={confirmationHasError}
            aria-describedby={confirmationHasError ? "register-confirm-error" : undefined}
            className={`auth-input ${confirmationHasError ? "border-red-600 focus-visible:border-red-600" : ""} ${confirmPassword && !confirmationHasError ? "border-emerald-600" : ""}`}
          />
          {confirmationHasError && (
            <p id="register-confirm-error" className="mt-2 px-1 text-xs font-medium text-[var(--auth-danger)]">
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
            <span className="flex items-center justify-center gap-3" aria-live="polite">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
              Creando cuenta...
            </span>
          ) : (
            "Crear cuenta"
          )}
        </button>

        <p className="text-center text-sm text-[var(--auth-muted)]">
          ¿Ya tienes cuenta?{" "}
          <button type="button" onClick={onBack} className="auth-link font-semibold">
            Iniciar sesión
          </button>
        </p>
      </form>
    </section>
  );
}