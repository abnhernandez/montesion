
import Link from "next/link"

import { requireStaff } from "@/lib/auth/require-staff"
import { obtenerResumenAsistencias } from "@/lib/asistencia-actions"

export default async function AsistenciasPage() {
  await requireStaff()

  const { total, registros } = await obtenerResumenAsistencias()

  return (
    <main className="min-h-screen bg-white text-black dark:bg-black dark:text-white">
      <div className="mx-auto max-w-3xl px-6 py-12 sm:px-10 sm:py-16">

        {/* IDENTIDAD */}
        <header className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-[0.2em]">
            MONTE SION
          </span>

          <span className="font-mono text-[10px] tracking-wider text-neutral-400 dark:text-neutral-600">
            CA—2026
          </span>
        </header>

        {/* TÍTULO */}
        <section className="mt-20 sm:mt-28">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-500">
            Cielos Abiertos / Registro general
          </p>

          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.065em] sm:text-5xl">
            Asistencias<span className="text-neutral-400 dark:text-neutral-600">.</span>
          </h1>
        </section>

        {/* CONTADOR */}
        <section className="mt-16 sm:mt-20">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-neutral-500">
            Total de asistentes
          </p>

          <div className="mt-3 text-[clamp(5rem,18vw,10rem)] font-semibold leading-[0.9] tracking-[-0.09em] tabular-nums">
            {total.toLocaleString("es-MX")}
          </div>

          <p className="mt-6 text-xs text-neutral-500">
            Personas registradas para el evento
          </p>
        </section>

        {/* LISTADO */}
        <section className="mt-20 sm:mt-24">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-4 dark:border-neutral-800">
            <h2 className="text-sm font-medium tracking-tight">
              Registro de asistentes
            </h2>

            <span className="font-mono text-[10px] text-neutral-400 dark:text-neutral-600">
              {registros.length.toLocaleString("es-MX")} REGISTROS
            </span>
          </div>

          {registros.length > 0 ? (
            <div>
              {registros.map((registro, index) => (
                <div
                  key={registro.id}
                  className="group flex min-h-[62px] items-center justify-between border-b border-neutral-100 transition-colors hover:bg-neutral-50 dark:border-neutral-900 dark:hover:bg-neutral-950"
                >
                  <div className="flex items-center gap-5">
                    <span className="font-mono text-[11px] tabular-nums text-neutral-400 dark:text-neutral-600">
                      REG-{String(index + 1).padStart(6, "0")}
                    </span>
                  </div>

                  <span className="size-1.5 rounded-full bg-black dark:bg-white" />
                </div>
              ))}
            </div>
          ) : (
            <div className="py-20 text-center">
              <p className="text-sm font-medium">
                Aún no hay asistentes registrados.
              </p>

              <p className="mt-2 text-xs text-neutral-500">
                Los registros aparecerán aquí cuando se inscriban.
              </p>
            </div>
          )}
        </section>

        {/* PIE */}
        <footer className="mt-20 flex items-center justify-between border-t border-neutral-200 pt-5 dark:border-neutral-800">
          <span className="font-mono text-[10px] tracking-wider text-neutral-400 dark:text-neutral-600">
            MONTE SION © 2026
          </span>

          <Link
            href="/velada"
            className="text-xs text-neutral-500 transition-colors hover:text-black dark:hover:text-white"
          >
            Cielos Abiertos ↗
          </Link>
        </footer>

      </div>
    </main>
  )
}