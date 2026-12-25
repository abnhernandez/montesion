
"use client"


export const CHURCH_COORDS = {
  lat: 17.077605,
  lng: -96.762161,
} as const

export type TravelMode =
  | "driving"
  | "two-wheeler"
  | "walking"
  | "transit"

// Configuración de rendimiento
const CONFIG = {
  accuracy: 500,
  locationTimeout: 5000,
  locationCache: 120000,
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
export function getCurrentLocation(): Promise<GeolocationPosition | null> {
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

export function openSavedRoute(travelMode: TravelMode, origin: { lat: number; lng: number }) {
  navigateToMaps(buildRouteUrl(travelMode, origin))
}
