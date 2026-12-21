
"use client"

import { guardarUbicacionUsuario } from "@/lib/rutas-actions"

export const CHURCH_COORDS = {
  lat: 17.077605,
  lng: -96.762161,
} as const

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

// Configuración de rendimiento
const CONFIG = {
  accuracy: 500,
  locationTimeout: 5000,
  locationCache: 120000,
  saveTimeout: 1200,
} as const

// Construcción centralizada de la ruta
function buildRouteUrl(
  travelMode: TravelMode = "driving",
  origin?: {
    lat: number
    lng: number
  },
) {
  const params = new URLSearchParams({
    api: "1",
    destination: `${CHURCH_COORDS.lat},${CHURCH_COORDS.lng}`,
    travelmode: travelMode,
    dir_action: "navigate",
  })

  if (origin) {
    params.set("origin", `${origin.lat},${origin.lng}`)
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`
}

// Redirección directa, sin ventanas emergentes
function navigateToMaps(url: string) {
  window.location.assign(url)
}

// Ruta sin coordenadas de origen
export function openDestinationOnlyRoute(
  travelMode: TravelMode = "driving",
) {
  navigateToMaps(buildRouteUrl(travelMode))
}

// Geolocalización rápida
function getCurrentLocation(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null)
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      () => resolve(null),
      {
        enableHighAccuracy: false,
        timeout: CONFIG.locationTimeout,
        maximumAge: CONFIG.locationCache,
      },
    )
  })
}

// Guardado con tiempo de espera limitado
async function saveLocation(
  latitude: number,
  longitude: number,
): Promise<boolean> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined

  try {
    return await Promise.race([
      guardarUbicacionUsuario({
        userLat: latitude,
        userLng: longitude,
      })
        .then(() => true)
        .catch(() => false),

      new Promise<boolean>((resolve) => {
        timeoutId = setTimeout(
          () => resolve(false),
          CONFIG.saveTimeout,
        )
      }),
    ])
  } catch {
    return false
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
    }
  }
}

// Acción principal
export async function openRouteToChurch(
  options: OpenRouteToChurchOptions = {},
): Promise<OpenRouteToChurchResult> {
  const {
    accuracyThresholdMeters = CONFIG.accuracy,
    saveUserLocation = false,
    travelMode = "driving",
  } = options

  let savedLocation = false

  try {
    const position = await getCurrentLocation()

    // Si no hay ubicación, Google Maps gestiona el origen
    if (!position) {
      openDestinationOnlyRoute(travelMode)

      return {
        opened: true,
        savedLocation: false,
        errorMessage: null,
      }
    }

    const {
      latitude,
      longitude,
      accuracy,
    } = position.coords

    // Si la precisión es insuficiente, no bloqueamos la ruta
    if (accuracy > accuracyThresholdMeters) {
      openDestinationOnlyRoute(travelMode)

      return {
        opened: true,
        savedLocation: false,
        errorMessage: null,
      }
    }

    const routeUrl = buildRouteUrl(travelMode, {
      lat: latitude,
      lng: longitude,
    })

    // Guardado opcional con espera limitada
    if (saveUserLocation) {
      savedLocation = await saveLocation(
        latitude,
        longitude,
      )
    }

    // Navegación directa en la misma pestaña
    navigateToMaps(routeUrl)

    return {
      opened: true,
      savedLocation,
      errorMessage: null,
    }
  } catch {
    // Último recurso: abrir el destino sin origen
    try {
      openDestinationOnlyRoute(travelMode)

      return {
        opened: true,
        savedLocation,
        errorMessage: null,
      }
    } catch {
      return {
        opened: false,
        savedLocation,
        errorMessage:
          "No pudimos abrir la ruta. Inténtalo nuevamente.",
      }
    }
  }
}