"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

import LoginForm from "@/components/loginUser";
import RegisterUser from "@/components/registerUser";
import ForgotPassword from "@/components/forgotPassword";
import ResetPassword from "@/components/resetPassword";
import SessionExpired from "@/components/sessionExpired";

type AuthMode = "login" | "register" | "forgot" | "reset" | "logout";

function AuthContent() {
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<AuthMode>(() => {
    const requestedMode = searchParams.get("mode");
    return requestedMode === "reset" || requestedMode === "logout" ? requestedMode : "login";
  });

  const isLogin = mode === "login";
  const titles: Record<AuthMode, string> = {
    login: "Bienvenido de nuevo",
    register: "Crea tu cuenta",
    forgot: "Recupera tu contraseña",
    reset: "Elige una contraseña nueva",
    logout: "Cerrar sesión",
  };
  const descriptions: Record<AuthMode, string> = {
    login: "Continúa tu formación y crecimiento espiritual.",
    register: "Empieza tu camino de aprendizaje.",
    forgot: "Te enviaremos un enlace para restablecerla.",
    reset: "Usa al menos 8 caracteres.",
    logout: "Confirma que quieres salir de tu cuenta.",
  };

  return (
    <main className="auth-screen">
      <div className="auth-layout">
        <header className="auth-header">
          <p className="mb-3 text-sm font-medium tracking-wide text-[var(--auth-muted)]">
            Monte Sion Atzompa
          </p>
          <h1 className="max-w-sm text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[2.5rem]">
            {titles[mode]}
          </h1>
          <p className="mt-3 max-w-sm text-base leading-6 text-[var(--auth-muted)]">
            {descriptions[mode]}
          </p>
        </header>

        <section className="auth-panel p-5 sm:p-7" aria-label="Acceso a tu cuenta">
          {searchParams.get("mode") === "confirmed" && isLogin && (
            <p className="mb-5 rounded-2xl border border-emerald-700/20 bg-emerald-700/[0.07] px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300" role="status">
              Correo confirmado. Ya puedes iniciar sesión.
            </p>
          )}

          {searchParams.get("mode") === "signedout" && isLogin && (
            <p className="mb-5 rounded-2xl bg-black/[0.04] px-4 py-3 text-sm text-[var(--auth-muted)] dark:bg-white/[0.05]" role="status">
              Has cerrado sesión.
            </p>
          )}

          {searchParams.get("error") === "auth" && isLogin && (
            <p className="mb-5 auth-error" role="alert">
              No se pudo completar el acceso. Inténtalo de nuevo.
            </p>
          )}

          {mode === "login" && (
            <LoginForm
              onRegister={() => setMode("register")}
              onForgotPassword={() => setMode("forgot")}
            />
          )}
          {mode === "register" && <RegisterUser onBack={() => setMode("login")} />}
          {mode === "forgot" && <ForgotPassword onBack={() => setMode("login")} />}
          {mode === "reset" && <ResetPassword onBack={() => setMode("login")} />}
          {mode === "logout" && <SessionExpired onBack={() => setMode("login")} />}

        </section>

        <p className="mt-6 pb-2 text-center text-xs text-[var(--auth-muted)]">
          Plataforma de formación bíblica
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="auth-screen min-h-screen" />}>
      <AuthContent />
    </Suspense>
  );
}
