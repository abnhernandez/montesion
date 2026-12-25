
"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"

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

export default function AuthContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const requestedMode = searchParams.get("mode")

  const [mode, setMode] = useState<AuthMode>(() => {
    if (
      requestedMode === "forgot" ||
      requestedMode === "reset" ||
      requestedMode === "logout" ||
      requestedMode === "verify"
    ) {
      return requestedMode
    }

    return "login"
  })

  const content = AUTH_CONTENT[mode]
  const isLogin = mode === "login"

  function backToLogin() {
    setMode("login")
    router.replace("/login")
  }

  function openPasswordReset() {
    setMode("reset")
    router.replace("/login?mode=reset")
  }

  function restartPasswordRecovery() {
    setMode("forgot")
    router.replace("/login?mode=forgot")
  }

  function requestBiometricVerification() {
    setMode("verify")
    router.replace("/login?mode=verify")
  }

  function completeAuthentication() {
    window.location.replace("/perfil")
  }

  return (
    <main className="auth-screen">
      <div className="auth-layout">

        <header className="auth-header">
          <p className="mb-3 text-sm font-medium tracking-wide text-[var(--auth-muted)]">
            Monte Sion Atzompa
          </p>

          <h1 className="max-w-sm text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[2.5rem]">
            {content.title}
          </h1>

          <p className="mt-3 max-w-sm text-base leading-6 text-[var(--auth-muted)]">
            {content.description}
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
              onRegister={() => setMode("register")}
              onForgotPassword={restartPasswordRecovery}
              onPasswordVerified={
                requestBiometricVerification
              }
            />
          )}

          {mode === "register" && (
                <RegisterUser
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

          {mode === "verify" && (
            <BiometricLogin
              onVerified={completeAuthentication}
            />
          )}

        </section>

        <p className="mt-6 pb-2 text-center text-xs text-[var(--auth-muted)]">
          Plataforma de formación bíblica
        </p>

      </div>
    </main>
  )
}

