"use client"

export type AttendanceLocation = {
  latitude: number
  longitude: number
  accuracy: number
}

export async function getAuthorizedAttendanceLocation(): Promise<AttendanceLocation | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.permissions ||
    !navigator.geolocation
  ) {
    return null
  }

  try {
    const permission = await navigator.permissions.query({
      name: "geolocation",
    })

    // Nunca solicitar un permiso nuevo.
    if (permission.state !== "granted") {
      return null
    }

    return await new Promise<AttendanceLocation | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          resolve({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
          })
        },
        () => resolve(null),
        {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 60000,
        },
      )
    })
  } catch {
    return null
  }
}