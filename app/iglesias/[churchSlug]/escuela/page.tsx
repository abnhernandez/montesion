import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { requireBiometricSession } from "@/lib/biometric/session";
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";

type Props = {
  params: Promise<{
    churchSlug: string;
  }>;
};

export const instant = false;

export default async function EscuelaPage({ params }: Props) {
  const { churchSlug } = await params;

  await connection();

  const session = await requireBiometricSession().catch(() => null);
  if (!session) redirect("/login");
  const { user, supabase } = session;

  const { data: church, error: churchError } = await supabase
    .from("churches")
    .select("id, name, slug, logo_url")
    .eq("slug", churchSlug)
    .maybeSingle();

  if (churchError || !church) {
    notFound();
  }

  const { data: courses, error } = await supabase
    .from("courses")
    .select("id, title, slug, description, cover_url, level, position")
    .eq("church_id", church.id)
    .eq("status", "published")
    .order("position", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error("No se pudieron cargar los cursos.");
  }

  const { data: enrollments } = await supabase
    .from("course_enrollments")
    .select("course_id")
    .eq("user_id", user.id)
    .in("status", ["active", "completed"])
    .in("course_id", courses.map((course) => course.id));

  const enrolledCourseIds = new Set((enrollments ?? []).map((enrollment) => enrollment.course_id));
  const myCourses = courses.filter((course) => enrolledCourseIds.has(course.id));
  const availableCourses = courses.filter(
    (course) => !enrolledCourseIds.has(course.id)
  );

  const renderCourseCard = (course: (typeof courses)[number]) => (
    <article
      key={course.id}
      className="group w-[min(85vw,22rem)] shrink-0 snap-start overflow-hidden rounded-2xl border border-zinc-200 bg-white transition duration-200 hover:-translate-y-1 hover:border-amber-300 hover:shadow-lg shadow-amber-950/5 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-amber-800 dark:shadow-black/30"
    >
      <Link
        href={`/iglesias/${church.slug}/escuela/${course.id}`}
        className="block h-full focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-amber-500 dark:focus-visible:outline-amber-400"
      >
        <div className="relative h-48 overflow-hidden bg-zinc-200 dark:bg-zinc-800">
          {course.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={course.cover_url}
              alt=""
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full items-end bg-[radial-gradient(ellipse_at_75%_25%,rgba(245,158,11,0.2),transparent_38%),linear-gradient(135deg,#e4e4e7,#d4d4d8)] dark:bg-[radial-gradient(ellipse_at_75%_25%,rgba(251,191,36,0.12),transparent_38%),linear-gradient(135deg,#18181b,#27272a)] p-5">
              <BookOpen className="text-amber-600 dark:text-amber-400/60" size={38} strokeWidth={1.2} aria-hidden="true" />
            </div>
          )}
          <span className="absolute left-4 top-4 rounded-full border border-white/60 bg-white/90 dark:bg-zinc-900/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400 backdrop-blur">
            {course.level || "Formación bíblica"}
          </span>
        </div>
        <div className="p-5 sm:p-6">
          <h3 className="font-serif text-xl font-medium leading-snug text-black group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-400">
            {course.title}
          </h3>
          <p className="mt-2 line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            {course.description || "Un curso para profundizar en la fe y crecer en el conocimiento de la Palabra."}
          </p>
          <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
            Explorar curso
            <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </div>
      </Link>
    </article>
  );

  return (
    <main id="contenido-principal" className="min-h-[calc(100vh-7rem)] px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-7xl">
        {/* <section className="relative isolate overflow-hidden rounded-[1.75rem] bg-black px-6 py-9 text-white dark:bg-black sm:px-10 sm:py-12 lg:px-14">
          <div className="absolute -right-10 -top-20 -z-10 size-72 rounded-full border border-white/10 sm:size-96" />
          <div className="absolute -right-2 -top-12 -z-10 size-56 rounded-full border border-white/10 sm:size-72" />
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
              <Sparkles size={14} aria-hidden="true" />
              Formación para la vida
            </p>
            <h1 className="mt-5 max-w-2xl font-serif text-3xl font-medium leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              Crece en la Palabra, <span className="text-amber-400">paso a paso.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-white/75 sm:text-base">
              Bienvenido a la escuela de {church.name}. Encuentra un espacio para aprender,
              reflexionar y fortalecer tus fundamentos bíblicos.
            </p>
            <Link
              href={`/iglesias/${church.slug}/escuela/mi-aprendizaje`}
              className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-semibold text-black transition hover:bg-amber-300 dark:hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:focus-visible:outline-amber-400"
            >
              Ver mi aprendizaje
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-5 text-xs text-white/65 sm:absolute sm:bottom-9 sm:right-10 sm:mt-0 sm:border-0 sm:pt-0 lg:right-14">
            <span className="inline-flex items-center gap-2"><BookOpen size={15} aria-hidden="true" /> Estudio a tu ritmo</span>
            <span className="inline-flex items-center gap-2"><Clock3 size={15} aria-hidden="true" /> Lecciones breves</span>
          </div>
        </section> */}

        {myCourses.length > 0 && (
          <section className="mt-12 sm:mt-14">
            <div className="mb-6 flex items-end justify-between">
              <h2 className="font-serif text-2xl font-medium tracking-tight text-black dark:text-white sm:text-3xl">
                Mis cursos
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {myCourses.length} {myCourses.length === 1 ? "curso" : "cursos"}
              </p>
            </div>
            <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {myCourses.map(renderCourseCard)}
            </div>
          </section>
        )}

        <section className="mt-12 sm:mt-14">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              {/* <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Explora y aprende</p> */}
              <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-black dark:text-white sm:text-3xl">
                Cursos disponibles
              </h2>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {availableCourses.length} {availableCourses.length === 1 ? "curso para explorar" : "cursos para explorar"}
            </p>
          </div>

          {availableCourses.length === 0 ? (
            <div className="rounded-2xl px-6 py-14 text-center"> 
            {/* border border-dashed border-zinc-300 dark:border-zinc-700 bg-white/70 dark:bg-zinc-950/70 */}
              {/* <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <BookOpen size={22} aria-hidden="true" />
              </span> */}
              {/* <h3 className="mt-4 font-semibold text-black dark:text-white">Próximamente habrá cursos</h3> */}
              {/* <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Estamos preparando materiales para acompañarte en tu formación bíblica.
              </p> */}
            </div>
          ) : (
            <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {availableCourses.map(renderCourseCard)}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
