
"use client"

import { useEffect, useState } from "react"

const TARGET_DATE = new Date("2026-12-26T20:00:00-06:00").getTime()

function getRemainingTime() {
  const difference = Math.max(0, TARGET_DATE - Date.now())

  return {
    days: Math.floor(difference / 86400000),
    hours: Math.floor((difference / 3600000) % 24),
    minutes: Math.floor((difference / 60000) % 60),
    seconds: Math.floor((difference / 1000) % 60),
    finished: difference <= 0,
  }
}

export default function EventCountdown() {
  // La hora inicial debe ser idéntica en el servidor y al hidratar la página.
  const [time, setTime] = useState<ReturnType<typeof getRemainingTime> | null>(null)

  useEffect(() => {
    const initial = window.setTimeout(() => setTime(getRemainingTime()), 0)
    const interval = window.setInterval(() => {
      setTime(getRemainingTime())
    }, 1000)

    return () => {
      window.clearTimeout(initial)
      window.clearInterval(interval)
    }
  }, [])

  const units = [
    { label: "DÍAS", value: time?.days },
    { label: "HORAS", value: time?.hours },
    { label: "MINUTOS", value: time?.minutes },
    { label: "SEGUNDOS", value: time?.seconds },
  ]

  return (
    <div className="mx-auto mt-12 grid max-w-3xl grid-cols-4 gap-3 sm:gap-8">
      {units.map((unit) => (
        <div key={unit.label} className="text-center">
          <p className="font-serif text-4xl font-bold tracking-tight text-white sm:text-6xl md:text-7xl">
            {unit.value === undefined ? "––" : String(unit.value).padStart(2, "0")}
          </p>

          <p className="mt-3 text-[9px] font-bold tracking-[0.2em] text-white/50 sm:text-xs">
            {unit.label}
          </p>
        </div>
      ))}
    </div>
  )
}
