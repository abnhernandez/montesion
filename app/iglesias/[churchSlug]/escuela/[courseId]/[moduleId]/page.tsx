import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, CirclePlay, Clock3 } from "lucide-react";
import { requireBiometricSession } from "@/lib/biometric/session";
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";

type Props = {
  params: Promise<{
    churchSlug: string;
    courseId: string;
    moduleId: string;
  }>;
};

export const instant = false;

export default async function ModulePage({ params }: Props) {
  const { churchSlug, courseId, moduleId } = await params;
  await connection();

  const session = await requireBiometricSession().catch(() => null);
  if (!session) redirect("/login");
  const { user, supabase } = session;

  const { data: church } = await supabase
    .from("churches")
    .select("id, name, slug")
    .eq("slug", churchSlug)
    .maybeSingle();
  if (!church) notFound();

  const { data: course } = await supabase
    .from("courses")
    .select("id, title, status")
    .eq("id", courseId)
    .eq("church_id", church.id)
    .eq("status", "published")
    .maybeSingle();
  if (!course) notFound();

  const { data: enrollment } = await supabase.from("course_enrollments")
    .select("id").eq("user_id", user.id).eq("course_id", course.id)
    .in("status", ["active", "completed"]).maybeSingle();
  if (!enrollment) redirect(`/iglesias/${church.slug}/escuela/${course.id}`);

  const { data: module } = await supabase
    .from("course_modules")
    .select("id, title, description, position")
    .eq("id", moduleId)
    .eq("course_id", course.id)
    .maybeSingle();
  if (!module) notFound();

  const { data: lessons, error } = await supabase
    .from("course_lessons")
    .select("id, title, description, position, video_url")
    .eq("module_id", module.id)
    .eq("status", "published")
    .order("position", { ascending: true });

  if (error) {
    throw new Error("No se pudieron cargar las lecciones.");
  }

  return (
    <main id="contenido-principal" className="px-5 py-8 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
          <Link href={`/iglesias/${church.slug}/escuela`} className="hover:text-amber-600 dark:hover:text-amber-400">Escuela</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/iglesias/${church.slug}/escuela/${course.id}`} className="hover:text-amber-600 dark:hover:text-amber-400">{course.title}</Link>
        </div>

        <section className="mt-6 rounded-[1.75rem] bg-black p-6 text-white dark:bg-black sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">Módulo {module.position}</p>
              <h1 className="mt-3 font-serif text-3xl font-medium leading-tight sm:text-4xl">{module.title}</h1>
              <p className="mt-3 max-w-xl text-sm leading-7 text-white/70">
                {module.description || "Contenido de formación bíblica para profundizar en la Palabra."}
              </p>
            </div>
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 text-amber-300">
              <BookOpen size={26} strokeWidth={1.5} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-7 flex items-center gap-2 border-t border-white/15 pt-5 text-xs text-white/65">
            <CirclePlay size={15} aria-hidden="true" />
            {lessons.length} {lessons.length === 1 ? "lección" : "lecciones"} en este módulo
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Tu recorrido</p>
            <h2 className="mt-2 font-serif text-2xl font-medium text-black dark:text-white">Lecciones del módulo</h2>
          </div>

          {lessons.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-6 py-14 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <BookOpen size={22} aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-black dark:text-white">Próximamente habrá lecciones</h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Estamos preparando el contenido de este módulo.</p>
            </div>
          ) : (
            <ol className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
              {lessons.map((lesson, index) => (
                <li key={lesson.id} className="border-b border-zinc-200 dark:border-zinc-800 last:border-0">
                  <Link
                    href={`/iglesias/${church.slug}/escuela/${course.id}/${module.id}/${lesson.id}`}
                    className="group flex items-center gap-4 px-4 py-5 transition hover:bg-neutral-50 dark:bg-zinc-900 sm:px-6"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-full border border-zinc-200 text-sm font-semibold text-zinc-600 transition group-hover:border-amber-500 group-hover:bg-amber-50 group-hover:text-amber-600 dark:border-zinc-800 dark:text-zinc-400 dark:group-hover:border-amber-400 dark:group-hover:bg-amber-950/40 dark:group-hover:text-amber-400">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-black group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-400">{lesson.title}</span>
                      <span className="mt-1 block line-clamp-2 text-sm leading-5 text-zinc-600 dark:text-zinc-400">
                        {lesson.description || "Lección de formación bíblica."}
                      </span>
                    </span>
                    <span className="hidden items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:inline-flex">
                      <Clock3 size={14} aria-hidden="true" />
                      Lección {index + 1}
                    </span>
                    <ArrowRight size={17} className="shrink-0 text-amber-700 dark:text-amber-300 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ol>
          )}

          <Link
            href={`/iglesias/${church.slug}/escuela/${course.id}`}
            className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 transition hover:text-black dark:text-white"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Volver al curso
          </Link>
        </section>
      </div>
    </main>
  );
}
