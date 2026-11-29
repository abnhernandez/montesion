"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  onRegister: () => void;
  onForgotPassword: () => void;
};

function getSafeDestination(value: string | null) {
  return value?.startsWith("/") && !value.startsWith("//") && !value.includes("\\")
    ? value
    : "/";
}

export default function LoginForm({ onRegister, onForgotPassword }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        if (signInError.message === "Invalid login credentials") {
          setError("Correo electrónico o contraseña incorrectos.");
        } else if (signInError.message.toLowerCase().includes("email not confirmed")) {
          setError("Confirma tu correo electrónico antes de ingresar.");
        } else {
          setError("No se pudo iniciar sesión. Inténtalo nuevamente.");
        }
        return;
      }

      const destination = getSafeDestination(
        new URLSearchParams(window.location.search).get("next"),
      );
      router.replace(destination);
      router.refresh();
    } catch {
      setError("Ocurrió un error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleSubmit} aria-busy={loading} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="auth-label">
            Correo electrónico
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError("");
            }}
            placeholder="nombre@correo.com"
            className="auth-input"
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label htmlFor="login-password" className="auth-label mb-0">
              Contraseña
            </label>
            <button type="button" onClick={onForgotPassword} className="auth-link text-xs">
              ¿La olvidaste?
            </button>
          </div>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              placeholder="Tu contraseña"
              className="auth-input pr-14"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={showPassword}
              className="auth-password-toggle absolute right-1 top-1/2 -translate-y-1/2"
            >
              {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading || !email.trim() || !password} className="auth-button">
          {loading && <LoaderCircle size={19} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {loading ? "Verificando..." : "Iniciar sesión"}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-[var(--auth-muted)]">
        ¿Aún no tienes cuenta?{" "}
        <button type="button" onClick={onRegister} className="auth-link">
          Crear cuenta
        </button>
      </p>
    </div>
  );
}
