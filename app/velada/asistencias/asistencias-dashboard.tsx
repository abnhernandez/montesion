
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
} from "lucide-react"

type Registro = {
  id: string | number
}

interface Props {
  total: number
  registros: Registro[]
}

const PAGE_SIZE = 10

export function AsistenciasDashboard({
  total,
  registros,
}: Props) {
  const router = useRouter()

  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [isPending, startTransition] = useTransition()

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()

    if (!query) return registros

    return registros.filter((registro, index) => {
      const folio = String(index + 1).padStart(3, "0")

      return (
        folio.includes(query) ||
        String(registro.id).toLowerCase().includes(query)
      )
    })
  }, [registros, search])

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / PAGE_SIZE)
  )

  const currentPage = Math.min(page, totalPages)

  const visibleRecords = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  )

  function refreshData() {
    startTransition(() => {
      router.refresh()
    })
  }

  function exportCSV() {
    const rows = [
      ["Folio", "ID"],
      ...filtered.map((registro) => [
        `CONF-${String(registros.indexOf(registro) + 1).padStart(3, "0")}`,
        String(registro.id),
      ]),
    ]

    const csv = "\uFEFF" + rows
      .map((row) =>
        row.map((value) =>
          `"${value.replace(/"/g, '""')}"`
        ).join(",")
      )
      .join("\n")

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")

    link.href = url
    link.download = "asistencias-cielos-abiertos.csv"
    link.click()

    URL.revokeObjectURL(url)
  }

  function changeSearch(value: string) {
    setSearch(value)
    setPage(1)
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">

      {/* HEADER */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Cielos Abiertos</span>
            <span>/</span>
            <span>2026</span>
          </div>

          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Asistencias
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Administración de confirmaciones del evento.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={refreshData}
            disabled={isPending}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50"
          >
            <RefreshCw
              size={14}
              className={isPending ? "animate-spin" : ""}
            />
            <span>{isPending ? "Actualizando" : "Actualizar"}</span>
          </button>

          <button
            onClick={exportCSV}
            disabled={filtered.length === 0}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-80 disabled:opacity-40"
          >
            <Download size={14} />
            Exportar
          </button>
        </div>
      </header>

      {/* SUMMARY */}
      <section className="mt-8 flex flex-col gap-5 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Users size={16} />
            Total de confirmaciones
          </div>

          <div className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">
            {total.toLocaleString("es-MX")}
          </div>

          <p className="mt-1 text-xs text-muted-foreground">
            Registros recibidos del evento
          </p>
        </div>

        <div className="flex items-center gap-2 self-start rounded-lg border border-border px-3 py-2 sm:self-center">
          <CheckCircle2 size={15} className="text-emerald-600" />
          <span className="text-xs font-medium">
            Recepción de confirmaciones
          </span>
        </div>
      </section>

      {/* RECORDS */}
      <section className="mt-8">

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">
              Registros
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Consulta las confirmaciones recibidas.
            </p>
          </div>

          <div className="flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-background px-3 sm:max-w-xs">
            <Search
              size={15}
              className="shrink-0 text-muted-foreground"
            />

            <input
              type="search"
              value={search}
              onChange={(e) => changeSearch(e.target.value)}
              placeholder="Buscar por folio o ID..."
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />

            {search && (
              <button
                onClick={() => changeSearch("")}
                aria-label="Limpiar búsqueda"
                className="text-muted-foreground hover:text-foreground"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* TABLE */}
        <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">

          <div className="grid grid-cols-[1fr_auto] items-center border-b border-border bg-muted/40 px-4 py-3 text-xs font-medium text-muted-foreground">
            <span>Confirmación</span>
            <span>Estado</span>
          </div>

          {visibleRecords.length > 0 ? (
            <div>
              {visibleRecords.map((registro) => {
                const index = registros.indexOf(registro) + 1
                const folio = String(index).padStart(3, "0")

                return (
                  <div
                    key={registro.id}
                    className="grid min-h-[64px] grid-cols-[1fr_auto] items-center gap-3 border-b border-border px-4 last:border-0 transition-colors hover:bg-muted/30"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <ClipboardList
                          size={15}
                          className="text-muted-foreground"
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          CONF-{folio}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          ID: {registro.id}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      Confirmada
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
              <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
                {search ? (
                  <Search size={18} className="text-muted-foreground" />
                ) : (
                  <ClipboardList size={18} className="text-muted-foreground" />
                )}
              </div>

              <p className="mt-3 text-sm font-medium">
                {search
                  ? "No se encontraron resultados"
                  : "Sin confirmaciones todavía"}
              </p>

              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                {search
                  ? "Prueba con otro folio o identificador."
                  : "Las confirmaciones aparecerán aquí cuando los asistentes se registren."}
              </p>

              {search && (
                <button
                  onClick={() => changeSearch("")}
                  className="mt-3 text-xs font-medium underline underline-offset-4"
                >
                  Limpiar búsqueda
                </button>
              )}
            </div>
          )}

          {/* PAGINATION */}
          {filtered.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-border bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Mostrando{" "}
                <span className="font-medium text-foreground">
                  {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, filtered.length)}
                </span>{" "}
                de{" "}
                <span className="font-medium text-foreground">
                  {filtered.length}
                </span>{" "}
                registros
              </p>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  aria-label="Página anterior"
                  className="flex size-8 items-center justify-center rounded-lg border border-border hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft size={15} />
                </button>

                <span className="min-w-16 text-center text-xs tabular-nums text-muted-foreground">
                  {currentPage} / {totalPages}
                </span>

                <button
                  onClick={() =>
                    setPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage === totalPages}
                  aria-label="Página siguiente"
                  className="flex size-8 items-center justify-center rounded-lg border border-border hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* MINIMAL FOOTNOTE */}
      <div className="mt-6 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Monte Sion · Cielos Abiertos</span>
        <span>{registros.length.toLocaleString("es-MX")} registros cargados</span>
      </div>
    </div>
  )
}