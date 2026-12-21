
"use client"

import { useId, useRef, useState } from "react"

import {
  CarFront,
  Bike,
  Footprints,
  BusFront,
  Navigation,
  ArrowRight,
  LoaderCircle,
  Check,
  AlertCircle,
  type LucideIcon,
} from "lucide-react"

import {
  openRouteToChurch,
  type TravelMode,
} from "@/lib/rutas-client"

const transports = [
  {
    id: "driving",
    label: "Automóvil",
    icon: CarFront,
  },
  {
    id: "two-wheeler",
    label: "Motocicleta",
    icon: Bike,
  },
  {
    id: "walking",
    label: "A pie",
    icon: Footprints,
  },
  {
    id: "transit",
    label: "Transporte público",
    icon: BusFront,
  },
] satisfies {
  id: TravelMode
  label: string
  icon: LucideIcon
}[]

export default function RouteSelector() {
  const groupId = useId()

  const [mode, setMode] = useState<TravelMode>("driving")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const pending = useRef(false)

  async function handleNavigation() {
    if (pending.current) return

    pending.current = true
    setLoading(true)
    setError("")

    try {
      const result = await openRouteToChurch({
        travelMode: mode,
        saveUserLocation: true,
        accuracyThresholdMeters: 500,
      })

      if (result.errorMessage) {
        setError(result.errorMessage)
      }
    } catch {
      setError(
        "No pudimos obtener tu ubicación. Inténtalo nuevamente."
      )
    } finally {
      pending.current = false
      setLoading(false)
    }
  }

  return (
    <div className="w-full min-w-0 space-y-5">

      {/* Medio de transporte */}
      <fieldset disabled={loading} className="min-w-0">
        <legend className="mb-4 text-sm font-medium text-stone-700">
          ¿Cómo te trasladas?
        </legend>

        <div className="grid grid-cols-2 gap-2.5">
          {transports.map(({ id, label, icon: Icon }) => {
            const selected = mode === id

            return (
              <label
                key={id}
                className={`
                  group relative flex min-h-[64px]
                  min-w-0 items-center gap-2.5
                  rounded-lg border px-3 py-3
                  sm:gap-3 sm:px-4

                  transition-[background-color,border-color,box-shadow]
                  duration-200 ease-out

                  focus-within:ring-2
                  focus-within:ring-stone-500/60
                  focus-within:ring-offset-2
                  focus-within:ring-offset-[#f4f0e8]

                  motion-reduce:transition-none

                  ${
                    loading
                      ? "cursor-wait opacity-60"
                      : "cursor-pointer"
                  }

                  ${
                    selected
                      ? `
                        border-[#a3947d]
                        bg-[#e8e1d5]
                        text-stone-900
                      `
                      : `
                        border-stone-300/70
                        bg-[#f8f5ef]
                        text-stone-600
                        ${
                          !loading
                            ? "hover:border-stone-400 hover:bg-[#efebe3]"
                            : ""
                        }
                      `
                  }
                `}
              >
                <input
                  type="radio"
                  name={groupId}
                  value={id}
                  checked={selected}
                  onChange={() => {
                    setMode(id)
                    setError("")
                  }}
                  className="sr-only"
                />

                <Icon
                  size={20}
                  strokeWidth={1.65}
                  aria-hidden="true"
                  className={`
                    shrink-0
                    transition-colors duration-200
                    ${
                      selected
                        ? "text-stone-800"
                        : "text-stone-500"
                    }
                  `}
                />

                <span
                  className="
                    min-w-0 flex-1 break-words
                    text-xs font-medium leading-snug
                    sm:text-[13px]
                  "
                >
                  {label}
                </span>

                <Check
                  size={14}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className={`
                    shrink-0 text-[#786447]
                    transition-opacity duration-200
                    motion-reduce:transition-none
                    ${selected ? "opacity-100" : "opacity-0"}
                  `}
                />
              </label>
            )
          })}
        </div>
      </fieldset>

      {/* Única acción de navegación */}
      <button
        type="button"
        onClick={handleNavigation}
        disabled={loading}
        aria-busy={loading}
        className="
          group relative grid min-h-[52px] w-full
          grid-cols-[20px_minmax(0,1fr)_20px]
          items-center gap-3

          rounded-lg border border-transparent
          bg-[#29241e] px-4 py-3.5
          text-sm font-medium text-[#f6f1e9]

          shadow-sm shadow-stone-900/10

          transition-[background-color,box-shadow,border-color]
          duration-200 ease-out

          enabled:hover:bg-[#3b332a]
          enabled:hover:shadow-md
          enabled:active:bg-[#211c17]

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-stone-500
          focus-visible:ring-offset-2
          focus-visible:ring-offset-[#f4f0e8]

          disabled:cursor-wait
          disabled:opacity-75

          motion-reduce:transition-none
        "
      >
        {loading ? (
          <LoaderCircle
            size={19}
            strokeWidth={1.7}
            className="motion-safe:animate-spin"
            aria-hidden="true"
          />
        ) : (
          <Navigation
            size={19}
            strokeWidth={1.7}
            aria-hidden="true"
          />
        )}

        <span className="text-center leading-snug">
          {loading ? "Preparando tu ruta…" : "Cómo llegar"}
        </span>

        <ArrowRight
          size={18}
          strokeWidth={1.7}
          aria-hidden="true"
          className={`
            transition-[transform,opacity]
            duration-200 ease-out
            motion-reduce:transition-none
            ${
              loading
                ? "opacity-0"
                : `
                  opacity-80
                  group-hover:opacity-100
                  motion-safe:group-hover:translate-x-0.5
                `
            }
          `}
        />
      </button>

      {/* Estado accesible */}
      <span role="status" className="sr-only">
        {loading ? "Obteniendo ubicación y preparando ruta." : ""}
      </span>

      {/* Feedback de error */}
      {error && (
        <div
          role="alert"
          className="
            flex items-start gap-2.5
            rounded-lg border border-red-900/10
            bg-red-900/[0.035]
            px-3.5 py-3
            text-xs leading-relaxed text-red-800
          "
        >
          <AlertCircle
            size={16}
            strokeWidth={1.7}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />

          <p>{error}</p>
        </div>
      )}

    </div>
  )
}