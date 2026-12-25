
"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  Eye,
  EyeOff,
  LockKeyhole,
  UserRound,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";

import {
  adminLogin,
  type LoginState,
} from "@/lib/loginAdmin";

type AdminLoginProps = {
  redirectTo?: string;
  title?: string;
  subtitle?: string;
};

const initialState: LoginState = {
  error: null,
  success: false,
};

export default function AdminLogin({
  redirectTo = "/admin",
  title = "Acceso administrativo",
  subtitle = "Ingresa tus credenciales para continuar.",
}: AdminLoginProps) {
  const router = useRouter();

  const [mostrarPassword, setMostrarPassword] =
    useState(false);

  const [state, formAction, pending] = useActionState(
    adminLogin,
    initialState
  );

  // Redirigir después de iniciar sesión correctamente
  useEffect(() => {
    if (state.success) {
      router.replace(redirectTo);
      router.refresh();
    }
  }, [state.success, redirectTo, router]);

  return (
    <section className="auth-layout">
      <header className="auth-header">
        <p className="mb-3 text-sm font-medium tracking-wide text-[var(--auth-muted)]">
          Monte Sion Atzompa
        </p>
        <h1 className="text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[2.5rem]">
          {title}
        </h1>
        <p className="mt-3 text-base leading-6 text-[var(--auth-muted)]">{subtitle}</p>
      </header>

      <div className="auth-panel p-5 sm:p-7">
        <form action={formAction} aria-busy={pending || state.success} className="space-y-5">
        <div>
          <label
            htmlFor="admin-usuario"
            className="auth-label"
          >
            Usuario
          </label>

          <div className="relative">
            <UserRound
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--auth-muted)]"
            />
            <input
              id="admin-usuario"
              name="usuario"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Nombre de usuario"
              minLength={3}
              maxLength={40}
              pattern="[a-z0-9._\-]{3,40}"
              title="Utiliza letras minúsculas, números, puntos, guiones o guiones bajos."
              required
              disabled={pending || state.success}
              className="auth-input pl-12"
            />
          </div>
        </div>

        {/* CAMPO CONTRASEÑA */}
        <div>
          <label
            htmlFor="admin-password"
            className="auth-label"
          >
            Contraseña
          </label>

          <div className="relative">
            <LockKeyhole
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--auth-muted)]"
            />

            <input
              id="admin-password"
              name="password"
              type={mostrarPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Introduce tu contraseña"
              minLength={1}
              maxLength={1024}
              required
              disabled={pending || state.success}
              className="auth-input pl-12 pr-14"
            />

            <button
              type="button"
              onClick={() =>
                setMostrarPassword((actual) => !actual)
              }
              aria-label={
                mostrarPassword
                  ? "Ocultar contraseña"
                  : "Mostrar contraseña"
              }
              aria-pressed={mostrarPassword}
              disabled={pending || state.success}
              className="auth-password-toggle absolute right-1 top-1/2 -translate-y-1/2"
            >
              {mostrarPassword ? (
                <EyeOff size={19} />
              ) : (
                <Eye size={19} />
              )}
            </button>
          </div>
        </div>

        {state.error && (
          <div
            role="alert"
            className="auth-error"
          >
            {state.error}
          </div>
        )}

        <button
          type="submit"
          disabled={pending || state.success}
          className="auth-button"
        >
          {pending || state.success ? (
            <>
              <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {state.success
                ? "REDIRIGIENDO..."
                : "VERIFICANDO..."}
            </>
          ) : (
            <>Iniciar sesión <ArrowRight size={18} aria-hidden="true" /></>
          )}
        </button>
        </form>
        <p className="mt-5 text-center text-xs text-[var(--auth-muted)]">
          Acceso restringido al personal autorizado.
        </p>
      </div>
    </section>
  );
}
