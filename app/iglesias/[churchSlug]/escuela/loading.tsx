export default function EscuelaLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Cargando escuela bíblica"
      className="min-h-[calc(100vh-7rem)] bg-neutral-50 dark:bg-black px-5 py-8 sm:px-8 sm:py-12"
    >
      <div className="mx-auto max-w-7xl animate-pulse">
        <div className="mb-12 rounded-[1.75rem] bg-zinc-200 dark:bg-zinc-800 px-8 py-12">
          <div className="h-4 w-40 rounded bg-zinc-300 dark:bg-zinc-700" />
          <div className="mt-6 h-10 w-[34rem] max-w-full rounded bg-zinc-300 dark:bg-zinc-700" />
          <div className="mt-4 h-5 w-96 max-w-full rounded bg-zinc-300 dark:bg-zinc-700" />
          <div className="mt-7 h-11 w-44 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>
        <div className="mb-6 h-8 w-56 rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
            >
              <div className="h-48 bg-zinc-200 dark:bg-zinc-800" />
              <div className="space-y-3 p-5">
                <div className="h-4 w-28 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-6 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-4 w-full rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-4 w-5/6 rounded bg-zinc-200 dark:bg-zinc-800" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
