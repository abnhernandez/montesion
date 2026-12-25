
"use client"

import { useId, useState } from "react"

import {
  CarFront,
  Bike,
  Footprints,
  BusFront,
  Check,
  type LucideIcon,
} from "lucide-react"

import {
  openDestinationOnlyRoute, getCurrentLocation, openSavedRoute,
  type TravelMode,
} from "@/lib/rutas-client"

import { prepareLocation, finishLocation } from "@/lib/rutas-actions"
import BiometricConfirmButton from "../biometric-confirm-button"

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
                  className="min-w-0 flex-1 break-words text-xs font-medium leading-snug sm:text-[13px]"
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

      <button type="button" disabled={loading} onClick={() => openDestinationOnlyRoute(mode)}
        className="w-full rounded-lg bg-[#29241e] p-4 text-sm font-medium text-[#f6f1e9]">
        Cómo llegar sin guardar ubicación
      </button>
      <BiometricConfirmButton label="Guardar mi ubicación y abrir la ruta"
        className="w-full border border-stone-500 text-stone-800"
        onBusy={setLoading}
        prepare={async () => {
          const position = await getCurrentLocation()
          if (!position) return { ok: false, message: "Permite el acceso a tu ubicación o abre la ruta sin guardar." }
          const { latitude, longitude, accuracy } = position.coords
          return prepareLocation(latitude, longitude, accuracy)
        }}
        finish={finishLocation}
        onSuccess={origin => openSavedRoute(mode, origin)}
      />
    </div>
  )
}
