
"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  onBack: () => void;
};

export default function ForgotPassword({ onBack }: Props) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const supabase = createSupabaseBrowserClient();

      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/login?mode=reset")}`,
        }
      );

      if (error) {
        setError("No se pudo enviar el correo. Inténtalo nuevamente.");
        return;
      }

      setSent(true);

    } catch {
      setError("Ocurrió un error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-5">
        <h2 className="text-2xl font-semibold tracking-tight">Revisa tu correo</h2>
        <p className="text-sm leading-6 text-[var(--auth-muted)]" role="status" aria-live="polite">
          Si existe una cuenta asociada a {email}, recibirás
          instrucciones para restablecer tu contraseña.
        </p>
        <button type="button" onClick={onBack} className="auth-button">
          Volver al acceso
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={loading} className="space-y-5">

      <div>
        <label htmlFor="recovery-email" className="auth-label">
          Correo electrónico
        </label>

        <input
          id="recovery-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="nombre@correo.com"
          className="auth-input"
        />
      </div>

      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || !email.trim()}
        className="auth-button"
      >
        {loading ? "Enviando..." : "Enviar instrucciones"}
      </button>

      <p className="text-center text-sm text-[var(--auth-muted)]">
        <button type="button" onClick={onBack} className="auth-link min-h-11 px-3">
          Volver al acceso
        </button>
      </p>

    </form>
  );
}