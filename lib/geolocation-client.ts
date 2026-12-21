
"use client"

export type GetPositionFromWatchOptions = {
  enableHighAccuracy?: boolean
  timeout?: number
  maximumAge?: number
  requiredAccuracyMeters?: number
}

export function getPositionFromWatch(
  options: GetPositionFromWatchOptions = {},
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      reject(
        new Error("Tu navegador no permite acceder a la ubicación."),
      )
      return
    }

    const {
      enableHighAccuracy = true,
      timeout = 15000,
      maximumAge = 0,
      requiredAccuracyMeters,
    } = options

    let watchId: number | null = null
    let settled = false

    const finish = (
      callback: (value: any) => void,
      value: any,
    ) => {
      if (settled) return

      settled = true

      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId)
      }

      callback(value)
    }

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        const accuracy = position.coords.accuracy

        if (
          typeof requiredAccuracyMeters === "number" &&
          accuracy > requiredAccuracyMeters
        ) {
          return
        }

        finish(resolve, position)
      },
      (error) => {
        finish(
          reject,
          new Error(
            error.code === error.PERMISSION_DENIED
              ? "Necesitamos tu permiso para acceder a tu ubicación."
              : error.code === error.POSITION_UNAVAILABLE
                ? "No fue posible determinar tu ubicación."
                : "Se agotó el tiempo para obtener tu ubicación.",
          ),
        )
      },
      {
        enableHighAccuracy,
        timeout,
        maximumAge,
      },
    )

    window.setTimeout(() => {
      if (!settled) {
        finish(
          reject,
          new Error(
            "No se pudo obtener una ubicación con la precisión solicitada.",
          ),
        )
      }
    }, timeout)
  })
}