"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Fingerprint, LoaderCircle } from "lucide-react"
import { startRegistration } from "@simplewebauthn/browser"
import {
  startAdminRegistration, finishAdminRegistration, startAdminAuthentication,
  finishAdminAuthentication, cancelAdminChallenge,
} from "@/lib/biometric/admin-actions"
import AdminConfirmButton from "./admin-confirm-button"
import AutomaticAccess, { type AccessRequest } from "./automatic-access"
import { adminLogout } from "@/lib/logoutAdmin"
import type { AdminDevice } from "@/lib/session"

type Mode = "first" | "additional"

async function adminAccess(): Promise<AccessRequest<true>> {
  const options = await startAdminAuthentication()
  return {
    ok: true,
    options,
    finish: async response => await finishAdminAuthentication(response)
      ? { ok: true, value: true }
      : { ok: false, message: "No se pudo verificar el dispositivo." },
    cancel: denied => cancelAdminChallenge(options.challenge, denied),
  }
}

export function AdminAuthentication() {
  return <AutomaticAccess prepare={adminAccess}
    onVerified={() => window.location.replace("/login/admin")}
    exit={<form action={adminLogout}><button className="underline">Cancelar y cerrar sesión</button></form>} />
}

export function AdminDeviceButton({ mode, size = 24, className = "" }: {
  mode: Mode; size?: number; className?: string
}) {
  const router = useRouter()
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  async function verify() {
    if (busy) return
    setBusy(true)
    setMessage("")
    let challenge = ""
    try {
      if (!window.isSecureContext || !window.PublicKeyCredential) {
        setMessage("Usa un navegador compatible con WebAuthn en una conexión segura.")
        return
      }
      const options = await startAdminRegistration(code)
      challenge = options.challenge
      const response = await startRegistration({ optionsJSON: options })
      if (!await finishAdminRegistration(response)) throw new Error()
      setCode("")
      router.refresh()
    } catch (error) {
      if (challenge) await cancelAdminChallenge(challenge, error instanceof Error && error.name === "NotAllowedError").catch(() => null)
      setMessage("No se completó la verificación. Revisa el código o el dispositivo. Tras varios intentos, espera un minuto.")
      router.refresh()
    } finally {
      setBusy(false)
    }
  }
  return <div className="space-y-3">
    {mode === "first" && <label className="auth-label">Código de activación
      <input value={code} onChange={e => setCode(e.target.value)} type="password" autoComplete="one-time-code"
        maxLength={64} required className="auth-input mt-2" />
    </label>}
    <button type="button" onClick={verify} disabled={busy || (mode === "first" && !code.trim())}
      className={mode === "additional" ? "rounded-full bg-zinc-100 dark:bg-zinc-800 " + className : "auth-button"}>
      {busy ? <LoaderCircle aria-hidden size={size} className="animate-spin" /> : <Fingerprint aria-hidden size={size} />}
      <span className={mode === "additional" ? "sr-only" : ""}>
        {mode === "first" ? "Registrar y verificar dispositivo" : "Registrar otro dispositivo"}
      </span>
    </button>
    {message && <p role="alert" className="max-w-56 text-sm text-red-600">{message}</p>}
  </div>
}

export function ChangeInitialPassword() {
  return <form onSubmit={e => e.preventDefault()} className="space-y-4">
    <p className="text-sm">Elige una contraseña de al menos 12 caracteres y hasta 72 bytes. Al guardarla, vuelve a iniciar sesión.</p>
    <label className="auth-label">Contraseña actual<input className="auth-input" name="password_actual" type="password" autoComplete="current-password" required /></label>
    <label className="auth-label">Nueva contraseña<input className="auth-input" name="password_nueva" type="password" autoComplete="new-password" minLength={12} required /></label>
    <label className="auth-label">Confirmar contraseña<input className="auth-input" name="password_confirmar" type="password" autoComplete="new-password" minLength={12} required /></label>
    <AdminConfirmButton operation="admin.password" label="Actualizar contraseña" />
  </form>
}

export function AdminDevices({ devices }: { devices: AdminDevice[] }) {
  const router = useRouter()
  return <div className="mt-4 space-y-3">
    {devices.map(device => <div key={device.id} className="rounded-2xl bg-white p-4 text-sm dark:bg-zinc-900">
      <p className="font-semibold">{device.current ? "Dispositivo de esta sesión" : "Dispositivo registrado"}</p>
      <p className="my-2 break-all text-xs text-zinc-500">{device.id}</p>
      <p className="mb-3">Alta el {new Date(device.createdAt).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}</p>
      {devices.length === 1 && <p className="mb-3 text-xs">Al revocar tu último dispositivo necesitarás otro código de activación.</p>}
      <AdminConfirmButton operation="admin.revoke" label="Revocar dispositivo" className="bg-red-50 text-red-800"
        data={{ device_id: device.id }} onSuccess={() => device.current ? window.location.replace("/login/admin") : router.refresh()} />
    </div>)}
  </div>
}
