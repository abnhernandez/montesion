
"use client"

import { useState } from "react"
import {
  ArrowRight,
  Check,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react"

import { confirmarAsistencia } from "@/lib/asistencia-actions"

export default function AttendanceButton({
  initialConfirmed = false,
}: {
  initialConfirmed?: boolean
}) {
  const [confirmed, setConfirmed] = useState(initialConfirmed)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function handleConfirm() {
    if (confirmed || loading) return

    setLoading(true)
    setError("")

    try {
      const result = await confirmarAsistencia()

      if (result.ok) {
        setConfirmed(true)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible confirmar tu asistencia.",
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={handleConfirm}
        disabled={confirmed || loading}
        className={`group flex min-h-14 w-full items-center justify-center gap-3 rounded-sm px-7 py-4 text-sm font-bold tracking-[0.12em] transition-all ${
          confirmed
            ? "bg-emerald-700 text-white"
            : "bg-amber-500 text-stone-950 hover:bg-amber-400"
        } disabled:cursor-default`}
      >
        {loading ? (
          <LoaderCircle size={19} className="animate-spin" />
        ) : confirmed ? (
          <Check size={19} />
        ) : (
          <ArrowRight size={19} />
        )}

        {loading
          ? "CONFIRMANDO..."
          : confirmed
            ? "ASISTENCIA CONFIRMADA"
            : "CONFIRMAR ASISTENCIA"}
      </button>

      {confirmed && (
        <div
          role="status"
          className="mt-4 flex items-start gap-3 rounded-sm border border-emerald-800/20 bg-emerald-50 p-4 text-emerald-950"
        >
          <ShieldCheck className="mt-0.5 shrink-0" size={21} />

          <div>
            <p className="font-bold">
              Tu asistencia está confirmada.
            </p>

            <p className="mt-1 text-sm leading-6">
              Ya formas parte de esta noche. ¡Nos vemos en Monte Sion!
            </p>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <p className="mt-3 text-center text-xs leading-5 text-stone-500">
        Sin formularios, sin registros y sin datos personales.
      </p>
    </div>
  )
}