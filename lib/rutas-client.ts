
"use client"

import { guardarUbicacionUsuario } from "@/lib/rutas-actions"
import { getPositionFromWatch } from "@/lib/geolocation-client"

export const CHURCH_COORDS = {
  lat: 17.077605,
  lng: -96.762161,
}

export type TravelMode =
  | "driving"
  | "two-wheeler"
  | "walking"
  | "transit"

export type OpenRouteToChurchOptions = {
  accuracyThresholdMeters?: number
  saveUserLocation?: boolean
  travelMode?: TravelMode
}

export type OpenRouteToChurchResult = {
  opened: boolean
  savedLocation: boolean
  errorMessage: string | null
}

function buildDestinationOnlyUrl() {
  const params = new URLSearchParams({
    api: "1",
    destination: `${CHURCH_COORDS.lat},${CHURCH_COORDS.lng}`,
  })

  return `https://www.google.com/maps/dir/?${params.toString()}`
}

export function openDestinationOnlyRoute() {
  window.open(
    buildDestinationOnlyUrl(),
    "_blank",
    "noopener,noreferrer",
  )
}

export async function openRouteToChurch(
  options: OpenRouteToChurchOptions = {},
): Promise<OpenRouteToChurchResult> {
  const {
    accuracyThresholdMeters = 150,
    saveUserLocation = false,
    travelMode = "driving",
  } = options

  let navigationWindow: Window | null = null

  try {
    if (!navigator.geolocation) {
      throw new Error("Tu navegador no soporta geolocalización.")
    }

    // Abrimos durante la interacción del usuario.
    navigationWindow = window.open("about:blank", "_blank")

    if (!navigationWindow) {
      throw new Error(
        "Permite las ventanas emergentes para continuar.",
      )
    }

    navigationWindow.opener = null

    const position = await getPositionFromWatch({
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
      requiredAccuracyMeters: accuracyThresholdMeters,
    })

    const { latitude, longitude, accuracy } = position.coords

    if (accuracy > accuracyThresholdMeters) {
      throw new Error(
        "Houston, tenemos un problema.",
      )
    }

    let savedLocation = false
    let saveError: string | null = null

    if (saveUserLocation) {
      try {
        await guardarUbicacionUsuario({
          userLat: latitude,
          userLng: longitude,
        })

        savedLocation = true
      } catch {
        saveError =
          "Houston, tenemos un problema."
      }
    }

    const params = new URLSearchParams({
      api: "1",
      origin: `${latitude},${longitude}`,
      destination: `${CHURCH_COORDS.lat},${CHURCH_COORDS.lng}`,
      travelmode: travelMode,
    })

    navigationWindow.location.replace(
      `https://www.google.com/maps/dir/?${params.toString()}`,
    )

    return {
      opened: true,
      savedLocation,
      errorMessage: saveError,
    }
  } catch (error) {
    navigationWindow?.close()

    return {
      opened: false,
      savedLocation: false,
      errorMessage:
        error instanceof Error
          ? error.message
          : "Ocurrió un error inesperado.",
    }
  }
}