
import Link from "next/link"
import { ShieldX, ArrowUpRight } from "lucide-react"

export default function NoAutorizadoPage() {
  return (
    <main className="flex min-h-screen flex-col bg-white px-6 text-black dark:bg-black dark:text-white">

      {/* CONTENIDO */}
      <section className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-sm text-center">

          <div className="mx-auto flex size-14 items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800">
            <ShieldX
              size={25}
              strokeWidth={1.4}
              className="text-black dark:text-white"
            />
          </div>

          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-400 dark:text-neutral-600">
            Error / 403
          </p>

          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.06em] sm:text-4xl">
            Acceso restringido<span className="text-neutral-400 dark:text-neutral-600">.</span>
          </h1>

          <p className="mx-auto mt-4 max-w-xs text-sm leading-6 text-neutral-500">
            No tienes autorización para acceder a esta sección.
            Inicia sesión con una cuenta autorizada de Monte Sion.
          </p>

          <Link
            href="/login"
            className="mt-8 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-black px-5 text-sm font-medium text-white transition-opacity hover:opacity-75 dark:bg-white dark:text-black"
          >
            Ir al inicio de sesión
            <ArrowUpRight size={15} />
          </Link>

        </div>
      </section>
    </main>
  )
}