"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import {
  ArrowUpRight,
  ArrowLeft,
  Smartphone,
  Tablet,
  Monitor,
  Laptop,
  MapPin,
  Globe2,
  Fingerprint,
  Check,
  CalendarDays,
} from "lucide-react"

import BiometricConfirmButton from "@/components/biometric-confirm-button"
import { prepareAttendanceReport, finishAttendanceReport, type AttendanceRecord, type AttendanceSummary } from "@/lib/asistencia-actions"

function hasLocation(registro: AttendanceRecord) {
  return (
    typeof registro.latitude === "number" &&
    typeof registro.longitude === "number" &&
    Number.isFinite(registro.latitude) &&
    Number.isFinite(registro.longitude) &&
    Math.abs(registro.latitude) <= 90 &&
    Math.abs(registro.longitude) <= 180
  )
}

function hasDevice(registro: AttendanceRecord) {
  return Boolean(
    registro.device_type ||
    registro.device_brand ||
    registro.device_model ||
    registro.operating_system ||
    registro.browser
  )
}

function getDeviceIcon(type: string | null | undefined) {
  switch (type?.toLowerCase()) {
    case "mobile":
    case "smartphone":
      return <Smartphone size={23} strokeWidth={1.5} />

    case "tablet":
      return <Tablet size={23} strokeWidth={1.5} />

    case "laptop":
      return <Laptop size={23} strokeWidth={1.5} />

    case "desktop":
      return <Monitor size={23} strokeWidth={1.5} />

    default:
      return <Fingerprint size={23} strokeWidth={1.5} />
  }
}

function getDeviceType(type: string | null | undefined) {
  switch (type?.toLowerCase()) {
    case "mobile":
    case "smartphone":
      return "Teléfono móvil"

    case "tablet":
      return "Tablet"

    case "desktop":
      return "Computadora"

    case "laptop":
      return "Laptop"

    case "smarttv":
      return "Smart TV"

    default:
      return type || "Dispositivo no identificado"
  }
}

function getDeviceName(registro: AttendanceRecord) {
  const brand = registro.device_brand?.trim()
  const model = registro.device_model?.trim()

  if (brand && model) {
    return model.toLowerCase().startsWith(brand.toLowerCase())
      ? model
      : `${brand} ${model}`
  }

  return brand || model || getDeviceType(registro.device_type)
}

function formatDate(value: string | null | undefined) {
  if (!value) return null

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return null

  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Mexico_City",
  }).format(date)
}

// ─── Sistema visual ──────────────────────────────────

const UI = {
  label:
    "text-[10px] font-medium uppercase tracking-[0.16em] text-neutral-500",

  border:
    "border-neutral-200 dark:border-neutral-800",

  secondary:
    "text-neutral-500 dark:text-neutral-400",

  focus:
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500 focus-visible:ring-offset-4 dark:focus-visible:ring-offset-black",
} as const

// ─── Estadística ─────────────────────────────────────

function Metric({
  label,
  value,
  description,
}: {
  label: string
  value: number
  description: string
}) {
  return (
    <div className="min-w-0 px-4 py-6 sm:px-6">
      <p className={UI.label}>
        {label}
      </p>

      <p className="mt-3 text-3xl font-semibold tracking-[-0.07em] tabular-nums sm:text-4xl">
        {value.toLocaleString("es-MX")}
      </p>

      <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">
        {description}
      </p>
    </div>
  )
}

// ─── Registro individual ─────────────────────────────

function AttendanceItem({
  registro,
  index,
}: {
  registro: AttendanceRecord
  index: number
}) {

  const deviceAvailable = hasDevice(registro)
  const locationAvailable = hasLocation(registro)

  const capturedAt = formatDate(
    registro.location_captured_at
  )

  const deviceName = getDeviceName(registro)

  const mapsUrl = locationAvailable
    ? `https://www.google.com/maps/search/?${new URLSearchParams({
        api: "1",
        query: `${registro.latitude},${registro.longitude}`,
      }).toString()}`
    : null

  return (
    <article
      className="
        group border-b border-neutral-200 py-6
        dark:border-neutral-800
        sm:py-7
      "
    >
      {/* Identificación del registro */}

      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-[10px] tracking-wider text-neutral-500 tabular-nums">
          REG-{String(index + 1).padStart(6, "0")}
        </span>

        <span
          className="
            inline-flex items-center gap-1.5
            text-[10px] font-medium
            text-emerald-700 dark:text-emerald-400
          "
        >
          <Check size={12} strokeWidth={2} />

          Confirmado
        </span>
      </div>

      {/* Información principal */}

      <div className="mt-5 flex items-start gap-4">
        <div
          className="
            flex size-12 shrink-0 items-center
            justify-center rounded-2xl
            bg-neutral-100 text-neutral-600
            dark:bg-neutral-900 dark:text-neutral-400
          "
        >
          {getDeviceIcon(registro.device_type)}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold tracking-tight">
            {deviceAvailable
              ? deviceName
              : "Dispositivo no identificado"}
          </h3>

          <p className="mt-1 text-xs text-neutral-500">
            {deviceAvailable
              ? getDeviceType(registro.device_type)
              : "Información no disponible"}
          </p>

          {deviceAvailable && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {registro.operating_system && (
                <span
                  className="
                    rounded-md bg-neutral-100
                    px-2.5 py-1 text-[11px]
                    text-neutral-600
                    dark:bg-neutral-900
                    dark:text-neutral-400
                  "
                >
                  {registro.operating_system}
                </span>
              )}

              {registro.browser && (
                <span
                  className="
                    inline-flex items-center gap-1.5
                    rounded-md bg-neutral-100
                    px-2.5 py-1 text-[11px]
                    text-neutral-600
                    dark:bg-neutral-900
                    dark:text-neutral-400
                  "
                >
                  <Globe2 size={11} />

                  {registro.browser}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Información geográfica */}

      <div
        className="
          mt-5 rounded-xl border border-neutral-200
          px-4 py-4
          dark:border-neutral-800
        "
      >
        <div className="flex items-start gap-3">
          <MapPin
            size={17}
            strokeWidth={1.6}
            className="mt-0.5 shrink-0 text-neutral-500"
          />

          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium">
              Ubicación aproximada
            </p>

            {locationAvailable ? (
              <>
                <p className="mt-2 break-all font-mono text-[11px] tabular-nums text-neutral-500">
                  {registro.latitude?.toFixed(2)}
                  {", "}
                  {registro.longitude?.toFixed(2)}
                </p>

                {typeof registro.location_accuracy === "number" &&
                  Number.isFinite(registro.location_accuracy) &&
                  registro.location_accuracy >= 0 && (
                    <p className="mt-1 text-[11px] text-neutral-500">
                      Margen estimado: ±
                      {Math.round(
                        registro.location_accuracy
                      ).toLocaleString("es-MX")}{" "}
                      m
                    </p>
                  )}

                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`
                      mt-3 inline-flex items-center gap-1.5
                      rounded-sm text-xs font-medium
                      text-neutral-700 hover:text-black
                      dark:text-neutral-300 dark:hover:text-white
                      ${UI.focus}
                    `}
                  >
                    Ver en Google Maps

                    <ArrowUpRight
                      size={13}
                      strokeWidth={1.7}
                    />
                  </a>
                )}
              </>
            ) : (
              <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
                No hay información de ubicación disponible.
              </p>
            )}
          </div>
        </div>

        {capturedAt && locationAvailable && (
          <div
            className="
              mt-4 flex items-center gap-2
              border-t border-neutral-100 pt-3
              dark:border-neutral-900
            "
          >
            <CalendarDays
              size={13}
              strokeWidth={1.5}
              className="shrink-0 text-neutral-500"
            />

            <p className="text-[10px] text-neutral-500">
              Ubicación registrada: {capturedAt}
            </p>
          </div>
        )}
      </div>
    </article>
  )
}

// ─── Estado vacío ────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <div
        className="
          flex size-14 items-center justify-center
          rounded-2xl bg-neutral-100
          dark:bg-neutral-900
        "
      >
        <Fingerprint
          size={27}
          strokeWidth={1.4}
          className="text-neutral-500"
        />
      </div>

      <p className="mt-5 text-sm font-medium">
        Aún no hay asistencias confirmadas.
      </p>

      <p className="mt-2 max-w-xs text-xs leading-relaxed text-neutral-500">
        Los registros aparecerán automáticamente en esta
        página al volver a cargarla después de que los
        visitantes confirmen su asistencia.
      </p>
    </div>
  )
}

// ─── Página principal ────────────────────────────────

export default function AttendanceReport() {
  const [report, setReport] = useState<AttendanceSummary | null>(null)
  useEffect(() => {
    if (!report) return
    const lock = () => setReport(null)
    const hidden = () => { if (document.hidden) lock() }
    const timeout = window.setTimeout(lock, 5 * 60 * 1000)
    window.addEventListener("pagehide", lock)
    document.addEventListener("visibilitychange", hidden)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener("pagehide", lock)
      document.removeEventListener("visibilitychange", hidden)
    }
  }, [report])
  if (!report) return (
    <main className="mx-auto max-w-xl space-y-5 p-8">
      <h1 className="text-2xl font-semibold">Asistencias de Cielos Abiertos</h1>
      <p>El informe está bloqueado. Verifica tu identidad para ver los registros.</p>
      <BiometricConfirmButton label="Desbloquear con WebAuthn" prepare={prepareAttendanceReport}
        finish={finishAttendanceReport} onSuccess={setReport} />
    </main>
  )
  const { total, registros } = report

  const devicesCount = registros.filter(hasDevice).length
  const locationsCount = registros.filter(hasLocation).length

  const withoutMetadata = registros.filter(
    (registro) =>
      !hasDevice(registro) && !hasLocation(registro)
  ).length

  return (
    <main
      className="
        min-h-screen bg-white text-black antialiased
        dark:bg-black dark:text-white
      "
    >
      <div className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-10 sm:py-16">

        {/* IDENTIDAD */}

        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="size-2 rounded-full bg-black dark:bg-white" />

            <span className="text-xs font-semibold tracking-[0.2em]">
              MONTE SION
            </span>
          </div>

          <span className="font-mono text-[10px] tracking-wider text-neutral-500">
            CA—2026
          </span>
        </header>

        {/* TÍTULO */}

        <section className="mt-16 sm:mt-24">
          <p className={UI.label}>
            Cielos Abiertos / Registro general
          </p>

          <h1
            className="
              mt-4 text-5xl font-semibold
              tracking-[-0.075em]
              sm:text-6xl
            "
          >
            Asistencias
            <span className="text-neutral-400 dark:text-neutral-600">
              .
            </span>
          </h1>

          <p className="mt-4 max-w-md text-sm leading-relaxed text-neutral-500">
            Consulta las confirmaciones y la información
            disponible de los visitantes del evento.
          </p>
        </section>

        {/* CONTADOR PRINCIPAL */}

        <section className="mt-14 sm:mt-20">
          <div className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-emerald-500" />

            <p className={UI.label}>
              Total de confirmaciones
            </p>
          </div>

          <div
            className="
              mt-4 text-[clamp(6rem,20vw,12rem)]
              font-semibold leading-[0.85]
              tracking-[-0.09em] tabular-nums
            "
          >
            {total.toLocaleString("es-MX")}
          </div>

          <p className="mt-6 text-xs text-neutral-500">
            Confirmaciones registradas para Cielos Abiertos 2026
          </p>
        </section>

        {/* MÉTRICAS SECUNDARIAS */}

        <section
          aria-label="Estadísticas de los registros cargados"
          className="
            mt-10 grid grid-cols-3
            divide-x divide-neutral-200
            rounded-2xl border border-neutral-200
            dark:divide-neutral-800
            dark:border-neutral-800
          "
        >
          <Metric
            label="Dispositivos"
            value={devicesCount}
            description="Con información"
          />

          <Metric
            label="Ubicaciones"
            value={locationsCount}
            description="Con coordenadas"
          />

          <Metric
            label="Sin datos"
            value={withoutMetadata}
            description="Solo confirmación"
          />
        </section>

        {/* LISTADO */}

        <section className="mt-16 sm:mt-24">
          <div
            className="
              flex items-center justify-between gap-4
              border-b border-neutral-200 pb-4
              dark:border-neutral-800
            "
          >
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Registro de asistentes
              </h2>

              <p className="mt-1 text-[11px] text-neutral-500">
                Información disponible por confirmación
              </p>
            </div>

            <span className="shrink-0 font-mono text-[10px] text-neutral-500">
              {registros.length.toLocaleString("es-MX")} REG.
            </span>
          </div>

          {registros.length < total && (
            <p className="mt-4 text-xs leading-relaxed text-neutral-500">
              Mostrando {registros.length.toLocaleString("es-MX")}{" "}
              de {total.toLocaleString("es-MX")} confirmaciones.
              Las métricas secundarias corresponden únicamente
              a los registros cargados.
            </p>
          )}

          {registros.length > 0 ? (
            <div>
              {registros.map((registro, index) => (
                <AttendanceItem
                  key={registro.id}
                  registro={registro}
                  index={index}
                />
              ))}
            </div>
          ) : (
            <EmptyState />
          )}
        </section>

        {/* PRIVACIDAD */}

        <section
          className="
            mt-10 rounded-xl bg-neutral-50
            px-5 py-4 dark:bg-neutral-950
          "
        >
          <div className="flex items-start gap-3">
            <Fingerprint
              size={17}
              strokeWidth={1.5}
              className="mt-0.5 shrink-0 text-neutral-500"
            />

            <div>
              <p className="text-xs font-medium">
                Información de acceso restringido
              </p>

              <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
                Los datos del dispositivo y la ubicación son
                opcionales. Su disponibilidad depende de las
                autorizaciones del visitante y de las
                capacidades de su navegador.
              </p>
            </div>
          </div>
        </section>

        {/* PIE */}

        <footer
          className="
            mt-16 flex flex-wrap items-center
            justify-between gap-4
            border-t border-neutral-200 pt-5
            dark:border-neutral-800
          "
        >
          <span className="font-mono text-[10px] tracking-wider text-neutral-500">
            MONTE SION © 2026
          </span>

          <Link
            href="/velada"
            className={`
              inline-flex items-center gap-2
              rounded-sm text-xs text-neutral-500
              transition-colors hover:text-black
              dark:hover:text-white
              ${UI.focus}
            `}
          >
            <ArrowLeft size={13} />

            Cielos Abiertos
          </Link>
        </footer>

      </div>
    </main>
  )
}
