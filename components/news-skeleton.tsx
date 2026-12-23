export function NewsSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Cargando publicaciones"
      className="bg-[#242222]"
    >
      <div
        aria-hidden="true"
        className="mx-auto max-w-7xl space-y-8 px-5 pb-24 pt-8 motion-safe:animate-pulse sm:px-10 lg:px-12"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="h-2.5 w-32 rounded-full bg-[#15120f]/8" />
            <div className="h-11 w-48 rounded-xl bg-[#15120f]/8" />
          </div>

          <div className="h-12 w-full rounded-full bg-[#15120f]/5 sm:w-72" />
        </div>

        <div className="flex gap-2 overflow-hidden rounded-full border border-white/80 bg-white/40 p-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-11 w-28 shrink-0 rounded-full bg-[#15120f]/5"
            />
          ))}
        </div>

        <div className="h-3 w-24 rounded-full bg-[#15120f]/8" />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-[#15120f]/7"
            >
              <div className="absolute left-4 top-4 h-8 w-24 rounded-full bg-white/40" />

              <div className="absolute inset-x-4 bottom-4 space-y-3 rounded-[1.5rem] border border-white/50 bg-white/35 p-5">
                <div className="h-5 w-4/5 rounded-full bg-[#15120f]/8" />
                <div className="h-3 w-full rounded-full bg-[#15120f]/5" />
                <div className="h-3 w-2/3 rounded-full bg-[#15120f]/5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}