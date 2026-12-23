import Link from "next/link"

type NewsHeaderProps = {
  appHref: string
  communityName?: string
}

export function NewsHeader({
  appHref,
  communityName = "Monte Sion",
}: NewsHeaderProps) {
  return (
    <header
      aria-labelledby="news-heading"
      className="relative isolate overflow-hidden"
    >
      <div className="mx-auto max-w-7xl px-6 pb-14 pt-12 sm:px-10 sm:pb-20 sm:pt-16 lg:px-12 lg:pb-24 lg:pt-20">

        {/* Identidad editorial */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
            />

            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#15120f]/65 sm:text-xs">
              {communityName} / Comunidad
            </span>
          </div>

          <span className="hidden text-[10px] font-medium uppercase tracking-[0.2em] text-[#15120f]/45 sm:block">
            01 — Actualidad
          </span>
        </div>

        {/* Título principal */}
        <div className="mb-10 mt-12 sm:mb-14 sm:mt-16 lg:mb-16 lg:mt-20">
          <h1
            id="news-heading"
            className="text-[clamp(4rem,12vw,11rem)] font-medium leading-[0.85] tracking-[-0.075em]"
          >
            Noticias
            <span
              aria-hidden="true"
              className="text-[#b5a48c]"
            >
              .
            </span>
          </h1>
        </div>

        {/* Separador editorial */}
        <div
          aria-hidden="true"
          className="h-px w-full"
        />

        {/* Descripción y acción */}
        <div className="grid grid-cols-1 items-end gap-8 pt-8 sm:pt-10 lg:grid-cols-12 lg:gap-12">

          <div className="min-w-0 lg:col-span-8">
            <p className="max-w-xl text-xl font-medium leading-snug tracking-[-0.035em] sm:text-2xl lg:text-3xl">
              Todo lo que está sucediendo.
            </p>

            <p className="mt-3 max-w-md text-sm leading-relaxed sm:text-base">
              Descubre nuestras novedades, próximos eventos
              y todo lo que estamos viviendo juntos como iglesia.
            </p>
          </div>

          <div className="flex lg:col-span-4 lg:justify-end">
            <Link
              href={appHref}
              className="group inline-flex min-h-14 w-full items-center justify-between gap-8 rounded-full py-2 pl-6 pr-2 text-sm font-medium text-[#f6f1e9] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#15120f] motion-reduce:transition-none sm:w-auto"
            >
              <span>Descargar app</span>

              <span className="flex size-10 shrink-0 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none">
                <svg
                  aria-hidden="true"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="transition-transform duration-200 group-hover:rotate-12 motion-reduce:transform-none motion-reduce:transition-none"
                >
                  <path d="M7 17 17 7" />
                  <path d="M7 7h10v10" />
                </svg>
              </span>
            </Link>
          </div>
        </div>
      </div>
    </header>
  )
}