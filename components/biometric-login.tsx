"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { getBiometricStatus } from "@/lib/biometric"
import { memberAccess } from "@/lib/biometric/access-client"
import { signOut } from "@/lib/profile-actions"
import AutomaticAccess, { RetryAccess } from "./automatic-access"
import BiometricEnrollment from "./biometric-enrollment"

type Security = Awaited<ReturnType<typeof getBiometricStatus>>

function CancelLogin() {
  return (
    <form action={signOut}>
      <button type="submit" className="text-sm underline">Cancelar inicio de sesión</button>
    </form>
  )
}

export default function BiometricLogin({ onVerified }: { onVerified: () => void }) {
  const [security, setSecurity] = useState<Security | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const verified = useEffectEvent(onVerified)

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const status = await getBiometricStatus()
        if (!active) return
        if (status.verified && !status.locked) verified()
        else setSecurity(status)
      } catch {
        if (active) setFailed(true)
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [attempt])

  function reload() {
    setSecurity(null)
    setFailed(false)
    setAttempt(n => n + 1)
  }

  if (security?.registered && !security.locked) {
    return <AutomaticAccess prepare={() => memberAccess()} onVerified={onVerified} exit={<CancelLogin />} />
  }
  if (!security && !failed) return null

  return (
    <main className="auth-screen">
      <section className="auth-panel w-full max-w-md space-y-5 p-7 text-center">
        {security && !security.registered
          ? <BiometricEnrollment onEnrolled={reload} />
          : <>
              <p role="alert">{security?.locked
                ? "Acceso temporalmente bloqueado."
                : "No se pudo consultar el estado de seguridad."}</p>
              <RetryAccess seconds={security?.retryAfter} retry={reload} />
              <CancelLogin />
            </>}
      </section>
    </main>
  )
}
