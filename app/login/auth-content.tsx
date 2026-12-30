
"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"

import LoginForm from "@/components/loginUser"
import RegisterUser from "@/components/registerUser"
import ForgotPassword from "@/components/forgotPassword"
import ResetPassword from "@/components/resetPassword"
import SessionExpired from "@/components/sessionExpired"
import BiometricLogin from "@/components/biometric-login"

type AuthMode =
  | "login"
  | "register"
  | "forgot"
  | "reset"
  | "logout"
  | "verify"

const AUTH_CONTENT: Record<
  AuthMode,
  {
    title: string
    description: string
  }
> = {
  login: {
    title: "Bienvenido de nuevo",
    description:
      "Accede a tu cuenta de miembro con tu correo y contraseña.",
  },

  register: {
    title: "Crea tu cuenta",
    description:
      "Empieza tu camino de aprendizaje.",
  },

  forgot: {
    title: "Recupera tu contraseña",
    description:
      "Si tu correo está registrado, recibirás un código para restablecerla.",
  },

  reset: {
    title: "Elige una contraseña nueva",
    description: "Usa al menos 8 caracteres.",
  },

  logout: {
    title: "Cerrar sesión",
    description:
      "Confirma que quieres salir de tu cuenta.",
  },

  verify: {
    title: "Confirma tu identidad",
    description:
      "Utiliza la seguridad de tu dispositivo para continuar.",
  },
}

export default function AuthContent({ next }: { next?: string }) {
  const searchParams = useSearchParams()
  const [pendingEmail, setPendingEmail] = useState("")

  const requestedMode = searchParams.get("mode")

  const mode = requestedMode && Object.hasOwn(AUTH_CONTENT, requestedMode)
    ? requestedMode as AuthMode
    : "login"

  const content = mode === "register" && pendingEmail
    ? { title: "Confirma tu correo", description: "Tu registro está pendiente de confirmación." }
    : AUTH_CONTENT[mode]
  const isLogin = mode === "login"

  function setMode(mode: AuthMode) {
    const params = new URLSearchParams()
    if (mode !== "login") params.set("mode", mode)
    if (next) params.set("next", next)
    window.history.replaceState(null, "", params.size ? "/login?" + params : "/login")
  }

  const backToLogin = () => setMode("login")
  const openPasswordReset = () => setMode("reset")
  const restartPasswordRecovery = () => setMode("forgot")
  const requestBiometricVerification = () => setMode("verify")

  function completeAuthentication() {
    window.location.replace(next ?? "/perfil")
  }

  if (mode === "verify") {
    return <BiometricLogin onVerified={completeAuthentication} />
  }

  return (
    <main className="auth-screen">
      <div className="auth-layout">

        <header className="auth-header">
          {next ? (
            <a href={next} className="mb-4 flex w-fit items-center gap-2 text-sm font-medium text-[var(--auth-accent)]">
              <ArrowLeft size={16} /> Volver a la comunidad
            </a>
          ) : (
            <p className="mb-3 text-sm font-medium tracking-wide text-[var(--auth-muted)]">
              Monte Sion Atzompa
            </p>
          )}

          <h1 className="max-w-sm text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[2.5rem]">
            {content.title}
          </h1>

          <p className="mt-3 max-w-sm text-base leading-6 text-[var(--auth-muted)]">
            {next && (isLogin || mode === "register")
              ? "Al terminar, volverás a la comunidad de Monte Sion para continuar."
              : content.description}
          </p>
        </header>

        <section
          className="auth-panel p-5 sm:p-7"
          aria-label="Acceso a tu cuenta"
        >

          {isLogin && requestedMode === "confirmed" && (
            <p
              className="mb-5 rounded-2xl border border-emerald-700/20 bg-emerald-700/[0.07] px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
              role="status"
            >
              Correo confirmado. Ya puedes iniciar sesión.
            </p>
          )}

          {isLogin && requestedMode === "signedout" && (
            <p
              className="mb-5 rounded-2xl bg-black/[0.04] px-4 py-3 text-sm text-[var(--auth-muted)] dark:bg-white/[0.05]"
              role="status"
            >
              Has cerrado sesión.
            </p>
          )}

          {isLogin && searchParams.get("error") === "auth" && (
            <p
              className="mb-5 auth-error"
              role="alert"
            >
              No se pudo completar el acceso.
              Inténtalo de nuevo.
            </p>
          )}

          {mode === "login" && (
            <LoginForm
              onRegister={(email = "") => {
                setPendingEmail(email)
                setMode("register")
              }}
              onForgotPassword={restartPasswordRecovery}
              onPasswordVerified={requestBiometricVerification}
            />
          )}

          {mode === "register" && (
            <RegisterUser
              pendingEmail={pendingEmail}
              onBack={backToLogin}
              onPasswordVerified={requestBiometricVerification}
            />
          )}

          {mode === "forgot" && (
            <ForgotPassword
              onBack={backToLogin}
              onRecoveryRequested={openPasswordReset}
            />
          )}

          {mode === "reset" && (
            <ResetPassword
              onBack={backToLogin}
              onRestart={restartPasswordRecovery}
            />
          )}

          {mode === "logout" && (
            <SessionExpired onBack={backToLogin} />
          )}

        </section>

        <p className="mt-6 pb-2 text-center text-xs text-[var(--auth-muted)]">
          {next ? "Monte Sion Atzompa" : "Plataforma de formación bíblica"}
        </p>

      </div>
    </main>
  )
}

