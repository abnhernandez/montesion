import Link from "next/link";
import { BookOpen, GraduationCap, MoveUpRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ churchSlug: string }>;
};

export default async function SchoolLayout({ children, params }: Props) {
  const { churchSlug } = await params;
  const schoolPath = `/iglesias/${churchSlug}/escuela`;

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-black text-black dark:text-white">
      <a
        href="#contenido-principal"
        className="sr-only z-50 rounded-full bg-white dark:bg-zinc-950 px-4 py-2 text-sm font-semibold text-black dark:text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Saltar al contenido
      </a>

      <Navbar />

      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-neutral-50 dark:bg-black/95 backdrop-blur">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-5 px-5 sm:px-8">
          <Link href={schoolPath} className="group flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-400 text-black dark:bg-amber-400">
              <BookOpen size={19} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-400">
                Monte Sion
              </span>
              <span className="block truncate text-sm font-semibold text-black dark:text-white">
                Escuela bíblica
              </span>
            </span>
          </Link>

          <nav aria-label="Navegación de la escuela" className="flex items-center gap-1 sm:gap-2">
            <Link
              href={schoolPath}
              className="hidden items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-amber-600 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-amber-400 sm:inline-flex"
            >
              <GraduationCap size={17} aria-hidden="true" />
              Cursos
            </Link>
            <Link
              href={`${schoolPath}/mi-aprendizaje`}
              className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm font-semibold text-black dark:text-white transition hover:border-amber-500 dark:hover:border-amber-400 sm:px-4"
            >
              Mi aprendizaje
              <MoveUpRight size={15} aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      {children}

      <Footer />
    </div>
  );
}
