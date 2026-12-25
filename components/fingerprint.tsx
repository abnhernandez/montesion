
"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import {
  Fingerprint,
  LoaderCircle,
} from "lucide-react"

import { AdminDeviceButton } from "./admin-device"
import AdminConfirmButton from "./admin-confirm-button"
import { useRouter } from "next/navigation"
import { startRegistration } from "@simplewebauthn/browser"

import {
  getBiometricStatus,
  beginRegistration,
  finishRegistration,
  reportBiometricFailure,
} from "@/lib/biometric"

type Security = Awaited<
  ReturnType<typeof getBiometricStatus>
>

type FingerprintProps = {
  className?: string
  size?: number
  onSuccess?: () => void
  onError?: (message: string) => void
}

export default function FingerprintButton(props: FingerprintProps & { admin?: { enrollAllowed: boolean } }) {
  const router = useRouter()
  if (!props.admin) return <MemberFingerprint {...props} />
  if (props.admin.enrollAllowed) return <AdminDeviceButton mode="additional" size={props.size} className={props.className} />
  return <AdminConfirmButton operation="admin.enroll" label="Agregar dispositivo" onSuccess={() => router.refresh()} />
}

function MemberFingerprint({
  className = "",
  size = 24,
  onSuccess,
  onError,
}: FingerprintProps) {
  const [security, setSecurity] =
    useState<Security | null>(null)

  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [remaining, setRemaining] = useState(0)
  const [message, setMessage] = useState("")

  const processing = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const result = await getBiometricStatus()

      setSecurity(result)

      setRemaining(
        Math.max(
          0,
          Math.ceil(
            (result.lockedUntil - Date.now()) / 1000
          )
        )
      )

      return result
    } catch {
      setSecurity(null)
      setMessage("No se pudo consultar la seguridad.")

      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  const lockedUntil = security?.lockedUntil ?? 0
  const locked = security?.locked ?? false
  const registered = security?.registered ?? false

  // Sincronizar el bloqueo con el servidor.

  useEffect(() => {
    if (!lockedUntil || !locked) return

    const timer = window.setInterval(() => {
      const seconds = Math.max(
        0,
        Math.ceil(
          (lockedUntil - Date.now()) / 1000
        )
      )

      setRemaining(seconds)

      if (seconds === 0) {
        window.clearInterval(timer)
        void refresh()
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [lockedUntil, locked, refresh])

  async function handleRegistration() {
    if (
      processing.current ||
      loading ||
      locked ||
      registered
    ) {
      return
    }

    processing.current = true

    setBusy(true)
    setMessage("")

    try {
      if (
        !window.isSecureContext ||
        !window.PublicKeyCredential
      ) {
        throw new Error(
          "WebAuthn no está disponible."
        )
      }

      // Consultar nuevamente el estado real.

      const current = await refresh()

      if (!current) {
        throw new Error(
          "No se pudo consultar la seguridad."
        )
      }

      if (current.locked || current.registered) {
        return
      }

      // Generar desafío desde el servidor.

      const options = await beginRegistration()

      // Abrir la interfaz nativa del dispositivo.

      const response = await startRegistration({
        optionsJSON: options,
      }).catch(async (error: unknown) => {
        if (
          error instanceof Error &&
          error.name === "NotAllowedError"
        ) {
          await reportBiometricFailure(
            "registration"
          )
        }

        throw error
      })

      // Verificar y almacenar la credencial.

      const result = await finishRegistration(
        response
      )

      if (!result.success) {
        throw new Error(
          "No se pudo registrar la credencial."
        )
      }

      setMessage("Credencial registrada.")

      onSuccess?.()
    } catch (error) {
      const text =
        error instanceof Error &&
        error.name === "NotAllowedError"
          ? "Operación cancelada o no autorizada."
          : "No se pudo configurar el acceso."

      setMessage(text)

      onError?.(text)
    } finally {
      await refresh()

      setBusy(false)
      processing.current = false
    }
  }

  const disabled =
    loading ||
    busy ||
    locked ||
    registered

  const label = loading
    ? "Consultando seguridad"
    : busy
      ? "Configurando acceso"
      : locked
        ? `Bloqueado durante ${remaining} segundos`
        : registered
          ? "Credencial registrada"
          : message || "Agregar huella"

  return (
    <>
      <button
        type="button"
        onClick={handleRegistration}
        disabled={disabled}
        title={label}
        aria-label={label}
        aria-busy={loading || busy}
        className={`
          inline-flex
          size-11
          shrink-0
          items-center
          justify-center
          rounded-full
          outline-none
          transition-all
          duration-300
          active:scale-90
          focus-visible:ring-2
          focus-visible:ring-blue-500/50
          disabled:cursor-default

          ${
            locked
              ? "text-red-500"
              : registered
                ? "text-emerald-500"
                : loading || busy
                  ? "text-zinc-400"
                  : "cursor-pointer text-zinc-600 hover:bg-zinc-500/10 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          }

          ${className}
        `}
      >
        {loading || busy ? (
          <LoaderCircle
            size={size}
            strokeWidth={1.7}
            className="animate-spin"
            aria-hidden="true"
          />
        ) : (
          <Fingerprint
            size={size}
            strokeWidth={1.7}
            aria-hidden="true"
          />
        )}
      </button>

      <span
        className="sr-only"
        role="status"
        aria-live="polite"
      >
        {message}
      </span>
    </>
  )
}
