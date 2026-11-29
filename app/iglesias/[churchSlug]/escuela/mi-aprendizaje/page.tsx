
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, GraduationCap } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";

type Props = {
  params: Promise<{
    churchSlug: string;
  }>;
};

export const instant = false;

export default async function MyLearningPage({ params }: Props) {
  const { churchSlug } = await params;

  await connection();

  const supabase = await createSupabaseServerClient();

  // 1. Verificar sesión
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. Buscar iglesia
  const { data: church, error: churchError } = await supabase
    .from("churches")
    .select("id, name, slug")
    .eq("slug", churchSlug)
    .maybeSingle();

  if (churchError || !church) {
    notFound();
  }

  // 3. Verificar membresía activa
  const { data: membership, error: membershipError } = await supabase
    .from("church_memberships")
    .select("id")
    .eq("church_id", church.id)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError || !membership) {
    notFound();
  }

  // 4. Obtener cursos publicados
  const { data: courses, error: coursesError } = await supabase
    .from("courses")
    .select(`
      id,
      title,
      description,
      cover_url,
      level,
      position
    `)
    .eq("church_id", church.id)
    .eq("status", "published")
    .order("position", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (coursesError) {
    throw new Error("No se pudieron cargar tus cursos.");
  }

  // 5. Consultar lecciones mediante relaciones, con paginación
  const pageSize = 100;
  const lessons: { id: string; module_id: string; course_modules: { course_id: string } | { course_id: string }[] }[] = [];
  for (let offset = 0; (courses ?? []).length > 0; offset += pageSize) {
    const { data, error } = await supabase
      .from("course_lessons")
      .select("id, module_id, course_modules!inner(course_id, courses!inner(church_id, status))")
      .eq("status", "published")
      .eq("course_modules.courses.church_id", church.id)
      .eq("course_modules.courses.status", "published")
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) {
      console.error("Error al cargar lecciones:", error);
      throw new Error("No se pudieron cargar las lecciones.");
    }
    if (!data?.length) break;
    lessons.push(...data);
  }

  // 6. Consultar progreso del estudiante por lotes
  const completedIds = new Set<string>();
  for (let offset = 0; offset < lessons.length; offset += pageSize) {
    const ids = lessons.slice(offset, offset + pageSize).map((lesson) => lesson.id);
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await supabase
        .from("lesson_progress")
        .select("lesson_id")
        .eq("user_id", user.id)
        .in("lesson_id", ids)
        .order("lesson_id", { ascending: true })
        .range(start, start + pageSize - 1);
      if (error) {
        console.error("Error al consultar progreso:", error);
        throw new Error("No se pudo consultar tu progreso.");
      }
      if (!data?.length) break;
      for (const row of data) completedIds.add(row.lesson_id);
    }
  }

  // 7. Calcular progreso por curso en una sola pasada
  const counts = new Map<string, { total: number; completed: number }>();
  for (const lesson of lessons) {
    const module = Array.isArray(lesson.course_modules)
      ? lesson.course_modules[0] : lesson.course_modules;
    if (!module) continue;
    const count = counts.get(module.course_id) ?? { total: 0, completed: 0 };
    count.total++;
    if (completedIds.has(lesson.id)) count.completed++;
    counts.set(module.course_id, count);
  }
  const courseProgress = (courses ?? []).map((course) => {
    const count = counts.get(course.id) ?? { total: 0, completed: 0 };
    return {
      ...course,
      totalLessons: count.total,
      completedCount: count.completed,
      percentage: count.total ? Math.round(count.completed / count.total * 100) : 0,
    };
  });

  // 8. Estadísticas generales
  const totalCourses = courseProgress.length;

  const totalLessons = courseProgress.reduce(
    (total, course) => total + course.totalLessons,
    0
  );

  const totalCompleted = courseProgress.reduce(
    (total, course) => total + course.completedCount,
    0
  );

  const totalPercentage =
    totalLessons > 0
      ? Math.round((totalCompleted / totalLessons) * 100)
      : 0;

  return (
    <main id="contenido-principal" className="px-5 py-8 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href={`/iglesias/${church.slug}/escuela`}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 transition hover:text-black dark:text-white"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Explorar escuela
        </Link>

        <section className="mt-6 flex flex-col justify-between gap-6 rounded-[1.75rem] bg-black p-6 text-white dark:bg-black sm:flex-row sm:items-end sm:p-9">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">Tu recorrido de formación</p>
            <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight sm:text-4xl">Mi aprendizaje</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">
              Continúa creciendo en la Palabra y revisa cómo avanzas en cada curso.
            </p>
            <p className="mt-4 text-xs text-white/55">{church.name}</p>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-white/5 px-5 py-4 sm:min-w-56">
            <span className="grid size-11 place-items-center rounded-xl bg-amber-400 dark:bg-amber-400 text-black dark:text-white">
              <GraduationCap size={22} aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs text-white/65">Avance general</p>
              <p className="mt-0.5 font-serif text-2xl">{totalPercentage}%</p>
            </div>
          </div>
        </section>

        <section aria-label="Resumen de aprendizaje" className="my-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Cursos disponibles</p>
            <p className="mt-2 font-serif text-3xl text-black dark:text-white">{totalCourses}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Lecciones completadas</p>
            <p className="mt-2 font-serif text-3xl text-amber-600 dark:text-amber-400">{totalCompleted}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Progreso en todos los cursos</p>
              <span className="text-sm font-semibold text-amber-600 dark:text-amber-400">{totalPercentage}%</span>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-label="Progreso general" aria-valuemin={0} aria-valuemax={100} aria-valuenow={totalPercentage}>
              <div className="h-full rounded-full bg-amber-500 transition-all dark:bg-amber-400" style={{ width: `${totalPercentage}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">{totalCompleted} de {totalLessons} lecciones</p>
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Sigue avanzando</p>
            <h2 className="mt-2 font-serif text-2xl font-medium text-black dark:text-white sm:text-3xl">Tus cursos</h2>
          </div>

          {courseProgress.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-6 py-14 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <BookOpen size={22} aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-black dark:text-white">Todavía no hay cursos disponibles</h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Cuando haya cursos publicados podrás comenzar tu formación.</p>
              <Link
                href={`/iglesias/${church.slug}/escuela`}
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-black dark:bg-white dark:text-black px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:hover:bg-zinc-200"
              >
                Explorar cursos <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {courseProgress.map((course) => (
                <article key={course.id} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:border-amber-300 hover:shadow-lg shadow-amber-950/5 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-amber-800 dark:shadow-black/30">
                  <div className="relative h-40 overflow-hidden bg-[radial-gradient(ellipse_at_75%_25%,rgba(245,158,11,0.2),transparent_38%),linear-gradient(135deg,#e4e4e7,#d4d4d8)] dark:bg-[radial-gradient(ellipse_at_75%_25%,rgba(251,191,36,0.12),transparent_38%),linear-gradient(135deg,#18181b,#27272a)]">
                    {course.cover_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={course.cover_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <BookOpen className="absolute bottom-4 left-5 text-amber-600 dark:text-amber-400/55" size={34} strokeWidth={1.2} aria-hidden="true" />
                    )}
                    <span className="absolute left-4 top-4 rounded-full border border-white/60 bg-white/90 dark:bg-zinc-900/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400 backdrop-blur">
                      {course.level || "Formación bíblica"}
                    </span>
                  </div>
                  <div className="p-5">
                    <h3 className="font-serif text-xl font-medium leading-snug text-black dark:text-white">{course.title}</h3>
                    <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-zinc-600 dark:text-zinc-400">
                      {course.description || "Curso de formación bíblica."}
                    </p>
                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="text-zinc-600 dark:text-zinc-400">Tu progreso</span>
                        <span className="font-semibold text-amber-600 dark:text-amber-400">{course.percentage}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-label={`Progreso de ${course.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={course.percentage}>
                        <div className="h-full rounded-full bg-amber-500 transition-all dark:bg-amber-400" style={{ width: `${course.percentage}%` }} />
                      </div>
                      <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">{course.completedCount} de {course.totalLessons} lecciones completadas</p>
                    </div>
                    <div className="mt-4 flex min-h-5 items-center gap-1.5 text-xs font-medium">
                      {course.percentage === 100 && course.totalLessons > 0 ? (
                        <><CheckCircle2 size={15} className="text-amber-600 dark:text-amber-400" aria-hidden="true" /><span className="text-amber-600 dark:text-amber-400">Curso completado</span></>
                      ) : course.totalLessons === 0 ? (
                        <span className="text-zinc-500 dark:text-zinc-400">Contenido próximamente</span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-300">En progreso</span>
                      )}
                    </div>
                    <Link
                      href={`/iglesias/${church.slug}/escuela/${course.id}`}
                      className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-black dark:bg-white dark:text-black px-4 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:hover:bg-zinc-200"
                    >
                      Continuar aprendiendo <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}