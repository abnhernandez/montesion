"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import {
  Search,
  RefreshCw,
  Download,
  Users,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  X,
  ClipboardList,
  Smartphone,
  Monitor,
  Tablet,
  MapPin,
  Globe2,
  ExternalLink,
  ShieldCheck,
} from "lucide-react"

type Registro = {
  id: string | number
  evento_id?: string
  device_type?: string | null
  device_brand?: string | null
  device_model?: string | null
  operating_system?: string | null
  browser?: string | null
  latitude?: number | null
  longitude?: number | null
  location_accuracy?: number | null
  location_captured_at?: string | null
}

interface Props {
  total: number
  registros: Registro[]
}

const PAGE_SIZE = 10

function hasLocation(registro: Registro) {
  return (
    typeof registro.latitude === "number" &&
    typeof registro.longitude === "number" &&
    Number.isFinite(registro.latitude) &&
    Number.isFinite(registro.longitude) &&
    Math.abs(registro.latitude) <= 90 &&
    Math.abs(registro.longitude) <= 180
  )
}

function hasDevice(registro: Registro) {
  return Boolean(
    registro.device_type ||
    registro.device_brand ||
    registro.device_model ||
    registro.operating_system ||
    registro.browser,
  )
}

function getDeviceName(registro: Registro) {
  const brand = registro.device_brand?.trim() || ""
  const model = registro.device_model?.trim() || ""

  if (brand && model) {
    return model.toLowerCase().startsWith(brand.toLowerCase())
      ? model
      : `${brand} ${model}`
  }

  if (model || brand) return model || brand

  if (registro.device_type === "mobile") {
    return "Dispositivo móvil"
  }

  if (registro.device_type === "tablet") {
    return "Tablet"
  }

  if (registro.device_type === "desktop") {
    return "Computadora"
  }

  if (registro.operating_system) {
    return `Dispositivo ${registro.operating_system}`
  }

  return "Dispositivo no disponible"
}

function getDeviceIcon(registro: Registro) {
  switch (registro.device_type) {
    case "mobile":
      return Smartphone

    case "tablet":
      return Tablet

    case "desktop":
      return Monitor

    default:
      return hasDevice(registro) ? Globe2 : ClipboardList
  }
}

function formatLocationDate(value?: string | null) {
  if (!value) return null

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return null

  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Mexico_City",
  }).format(date)
}

function escapeCSV(value: unknown) {
  let text = String(value ?? "")

  // Protección contra fórmulas ejecutables en Excel.
  if (/^[\s]*[=+\-@]/.test(text)) {
    text = `'${text}`
  }

  return `"${text.replace(/"/g, '""')}"`
}

export function AsistenciasDashboard({
  total,
  registros,
}: Props) {
  const router = useRouter()

  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [isPending, startTransition] = useTransition()

  const records = useMemo(
    () =>
      registros.map((registro, index) => ({
        ...registro,
        folio: `CONF-${String(index + 1).padStart(3, "0")}`,
      })),
    [registros],
  )

  const stats = useMemo(
    () => ({
      devices: registros.filter(hasDevice).length,
      locations: registros.filter(hasLocation).length,
    }),
    [registros],
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()

    if (!query) return records

    return records.filter((registro) =>
      [
        registro.folio,
        registro.id,
        registro.device_type,
        registro.device_brand,
        registro.device_model,
        registro.operating_system,
        registro.browser,
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(query),
      ),
    )
  }, [records, search])

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / PAGE_SIZE),
  )

  const currentPage = Math.min(page, totalPages)

  const visibleRecords = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  function refreshData() {
    startTransition(() => {
      router.refresh()
    })
  }

  function changeSearch(value: string) {
    setSearch(value)
    setPage(1)
  }

  function exportCSV() {
    const rows = [
      [
        "Folio",
        "ID",
        "Tipo de dispositivo",
        "Marca",
        "Modelo",
        "Sistema operativo",
        "Navegador",
        "Ubicación compartida",
        "Estado",
      ],

      ...filtered.map((registro) => [
        registro.folio,
        registro.id,
        registro.device_type,
        registro.device_brand,
        registro.device_model,
        registro.operating_system,
        registro.browser,
        hasLocation(registro) ? "Sí" : "No",
        "Confirmada",
      ]),
    ]

    const csv =
      "\uFEFF" +
      rows
        .map((row) => row.map(escapeCSV).join(","))
        .join("\n")

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")

    link.href = url
    link.download = "asistencias-cielos-abiertos.csv"

    document.body.appendChild(link)
    link.click()
    link.remove()

    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const summaryCards = [
    {
      label: "Confirmaciones",
      value: total,
      description: "Total del evento",
      icon: Users,
    },
    {
      label: "Dispositivos",
      value: stats.devices,
      description: "Con información técnica",
      icon: Smartphone,
    },
    {
      label: "Ubicaciones",
      value: stats.locations,
      description: "Compartidas voluntariamente",
      icon: MapPin,
    },
  ]

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">

      {/* HEADER */}

      <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Cielos Abiertos</span>
            <span>/</span>
            <span>2026</span>
          </div>

          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Asistencias
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Administración de confirmaciones del evento.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshData}
            disabled={isPending}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50"
          >
            <RefreshCw
              size={15}
              className={isPending ? "animate-spin" : ""}
            />

            {isPending ? "Actualizando" : "Actualizar"}
          </button>

          <button
            type="button"
            onClick={exportCSV}
            disabled={filtered.length === 0}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-80 disabled:opacity-40"
          >
            <Download size={15} />
            Exportar
          </button>
        </div>
      </header>

      {/* SUMMARY */}

      <section className="mt-8 grid gap-3 sm:grid-cols-3">
        {summaryCards.map((item) => {
          const Icon = item.icon

          return (
            <article
              key={item.label}
              className="rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  {item.label}
                </span>

                <div className="flex size-9 items-center justify-center rounded-xl bg-muted">
                  <Icon
                    size={17}
                    className="text-muted-foreground"
                  />
                </div>
              </div>

              <p className="mt-4 text-4xl font-semibold tracking-tight tabular-nums">
                {item.value.toLocaleString("es-MX")}
              </p>

              <p className="mt-2 text-xs text-muted-foreground">
                {item.description}
              </p>
            </article>
          )
        })}
      </section>

      {/* RECORDS */}

      <section className="mt-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">
              Registros
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Información disponible de cada confirmación.
            </p>
          </div>

          <div className="flex h-10 w-full items-center gap-2 rounded-xl border border-border bg-background px-3 sm:max-w-sm">
            <Search
              size={16}
              className="shrink-0 text-muted-foreground"
            />

            <input
              type="search"
              value={search}
              onChange={(e) => changeSearch(e.target.value)}
              placeholder="Buscar dispositivo, folio..."
              aria-label="Buscar confirmaciones"
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />

            {search && (
              <button
                type="button"
                onClick={() => changeSearch("")}
                aria-label="Limpiar búsqueda"
                className="text-muted-foreground hover:text-foreground"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {/* RECORD LIST */}

        <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card">

          <div className="hidden grid-cols-[1.4fr_1fr_1fr_auto] gap-5 border-b border-border bg-muted/30 px-5 py-3 text-xs font-medium text-muted-foreground lg:grid">
            <span>Confirmación / Dispositivo</span>
            <span>Sistema y navegador</span>
            <span>Ubicación aproximada</span>
            <span>Estado</span>
          </div>

          {visibleRecords.length > 0 ? (
            <div className="divide-y divide-border">
              {visibleRecords.map((registro) => {
                const DeviceIcon = getDeviceIcon(registro)

                const locationAvailable = hasLocation(registro)

                const locationDate = formatLocationDate(
                  registro.location_captured_at,
                )

                return (
                  <article
                    key={registro.id}
                    className="grid gap-5 px-5 py-5 transition-colors hover:bg-muted/20 lg:grid-cols-[1.4fr_1fr_1fr_auto] lg:items-center"
                  >

                    {/* DEVICE */}

                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/50">
                        <DeviceIcon
                          size={20}
                          strokeWidth={1.6}
                          className="text-muted-foreground"
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground">
                          {registro.folio}
                        </p>

                        <p className="mt-1 break-words text-sm font-semibold">
                          {getDeviceName(registro)}
                        </p>

                        <p
                          title={String(registro.id)}
                          className="mt-1 truncate font-mono text-[10px] text-muted-foreground"
                        >
                          ID: {registro.id}
                        </p>
                      </div>
                    </div>

                    {/* OPERATING SYSTEM */}

                    <div className="min-w-0 pl-14 lg:pl-0">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground lg:hidden">
                        Sistema y navegador
                      </p>

                      <p className="mt-1 text-sm font-medium lg:mt-0">
                        {registro.operating_system ||
                          "No disponible"}
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {registro.browser ||
                          "Navegador no disponible"}
                      </p>
                    </div>

                    {/* LOCATION */}

                    <div className="min-w-0 pl-14 lg:pl-0">
                      {locationAvailable ? (
                        <div>
                          <div className="flex items-center gap-1.5 text-sm font-medium">
                            <MapPin
                              size={15}
                              className="shrink-0 text-muted-foreground"
                            />

                            Ubicación disponible
                          </div>

                          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                            {registro.latitude?.toFixed(2)},{" "}
                            {registro.longitude?.toFixed(2)}
                          </p>

                          {locationDate && (
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {locationDate}
                            </p>
                          )}

                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              `${registro.latitude?.toFixed(2)},${registro.longitude?.toFixed(2)}`,
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium underline-offset-4 hover:underline"
                          >
                            Ver zona aproximada
                            <ExternalLink size={11} />
                          </a>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <MapPin size={15} />

                          Sin ubicación compartida
                        </div>
                      )}
                    </div>

                    {/* STATUS */}

                    <div className="pl-14 lg:pl-0">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 size={12} />
                        Confirmada
                      </span>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-muted">
                {search ? (
                  <Search
                    size={20}
                    className="text-muted-foreground"
                  />
                ) : (
                  <ClipboardList
                    size={20}
                    className="text-muted-foreground"
                  />
                )}
              </div>

              <p className="mt-4 text-sm font-semibold">
                {search
                  ? "No se encontraron resultados"
                  : "Sin confirmaciones todavía"}
              </p>

              <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
                {search
                  ? "Prueba con otro folio, dispositivo o navegador."
                  : "Las confirmaciones aparecerán aquí cuando los visitantes confirmen su asistencia."}
              </p>

              {search && (
                <button
                  type="button"
                  onClick={() => changeSearch("")}
                  className="mt-4 text-xs font-medium underline underline-offset-4"
                >
                  Limpiar búsqueda
                </button>
              )}
            </div>
          )}

          {/* PAGINATION */}

          {filtered.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-border bg-muted/20 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Mostrando{" "}

                <span className="font-medium text-foreground">
                  {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(
                    currentPage * PAGE_SIZE,
                    filtered.length,
                  )}
                </span>

                {" "}de {filtered.length} registros
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPage(Math.max(1, currentPage - 1))
                  }
                  disabled={currentPage === 1}
                  aria-label="Página anterior"
                  className="flex size-9 items-center justify-center rounded-lg border border-border hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>

                <span className="min-w-16 text-center text-xs tabular-nums text-muted-foreground">
                  {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setPage(
                      Math.min(totalPages, currentPage + 1),
                    )
                  }
                  disabled={currentPage === totalPages}
                  aria-label="Página siguiente"
                  className="flex size-9 items-center justify-center rounded-lg border border-border hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* PRIVACY */}

      <div className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-muted/20 p-4">
        <ShieldCheck
          size={18}
          className="mt-0.5 shrink-0 text-muted-foreground"
        />

        <div>
          <p className="text-xs font-medium">
            Información de acceso restringido
          </p>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Los datos técnicos dependen de la información
            disponible en el navegador. Las ubicaciones son
            aproximadas y no representan una prueba de
            asistencia presencial.
          </p>
        </div>
      </div>

      {/* FOOTER */}

      <footer className="mt-6 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Monte Sion · Cielos Abiertos</span>

        <span>
          {registros.length.toLocaleString("es-MX")} registros
          cargados
        </span>
      </footer>
    </div>
  )
}