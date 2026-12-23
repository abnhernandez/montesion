"use client"

import { UAParser } from "ua-parser-js"

export type AttendanceDevice = {
  device_type: string | null
  device_brand: string | null
  device_model: string | null
  operating_system: string | null
  browser: string | null
}

export async function getAttendanceDevice(): Promise<AttendanceDevice | null> {
  if (typeof navigator === "undefined") {
    return null
  }

  try {
    const parser = new UAParser(navigator.userAgent)
    const result = parser.getResult()

    return {
      device_type: result.device.type ?? null,
      device_brand: result.device.vendor ?? null,
      device_model: result.device.model ?? null,
      operating_system: result.os.name ?? null,
      browser: result.browser.name ?? null,
    }
  } catch {
    return null
  }
}