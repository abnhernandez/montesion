import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Layers3 } from "lucide-react";
import EnrollButton from "@/components/EnrollButton";
import { requireBiometricSession } from "@/lib/biometric/session";
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";

type Props = {
  params: Promise<{
    churchSlug: string;
    courseId: string;
  }>;
};

export const instant = false;

export default async function CourseDetailPage({ params }: Props) {
  const { churchSlug, courseId } = await params;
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

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, church_id, title, slug, description, cover_url, level, status")
    .eq("id", courseId)
    .eq("church_id", church.id)
    .eq("status", "published")
    .maybeSingle();

  if (courseError || !course) {
    notFound();
  }

  const { data: enrollment, error: enrollmentError } = await supabase
    .from("course_enrollments")
    .select("id, status")
    .eq("course_id", course.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (enrollmentError) {
    throw new Error("No se pudo verificar la inscripción.");
  }

  const isEnrolled =
    enrollment?.status === "active" || enrollment?.status === "completed";

  const { data: modules, error: modulesError } = await supabase
    .from("course_modules")
    .select("id, title, description, position")
    .eq("course_id", course.id)
    .order("position", { ascending: true });

  if (modulesError) {
    throw new Error("No se pudieron cargar los módulos.");
  }

  return (
    <main id="contenido-principal" className="px-5 py-8 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <Link
          href={`/iglesias/${church.slug}/escuela`}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 transition hover:text-black dark:text-white"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Escuela bíblica
        </Link>

        <section className="mt-6 overflow-hidden rounded-[1.75rem] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
            <div className="relative min-h-64 bg-zinc-200 dark:bg-zinc-800 lg:min-h-[23rem]">
              {course.cover_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={course.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_22%,rgba(245,158,11,0.2),transparent_35%),linear-gradient(135deg,#e4e4e7,#d4d4d8)] dark:bg-[radial-gradient(ellipse_at_72%_22%,rgba(251,191,36,0.12),transparent_35%),linear-gradient(135deg,#18181b,#27272a)]" />
              )}
              <span className="absolute bottom-5 left-5 grid size-14 place-items-center rounded-2xl bg-white/90 dark:bg-zinc-900/90 text-amber-600 dark:text-amber-400 shadow-sm backdrop-blur">
                <BookOpen size={27} strokeWidth={1.5} aria-hidden="true" />
              </span>
            </div>
            <div className="flex flex-col justify-center p-6 sm:p-9 lg:p-11">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                {course.level || "Formación bíblica"}
              </p>
              <h1 className="mt-4 font-serif text-3xl font-medium leading-tight tracking-tight text-black dark:text-white sm:text-4xl">
                {course.title}
              </h1>
              <p className="mt-4 text-sm leading-7 text-zinc-600 dark:text-zinc-400 sm:text-base">
                {course.description || "Un curso de formación bíblica para acompañar tu crecimiento espiritual."}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-2 rounded-full bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
                  <Layers3 size={15} aria-hidden="true" />
                  {modules.length} {modules.length === 1 ? "módulo" : "módulos"}
                </span>
                <span>{church.name}</span>
              </div>
            </div>
          </div>
        </section>

        {isEnrolled ? (
        <section className="mt-11 sm:mt-14">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Ruta de estudio</p>
            <h2 className="mt-2 font-serif text-2xl font-medium text-black dark:text-white sm:text-3xl">Contenido del curso</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Avanza por cada módulo a tu propio ritmo.</p>
          </div>

          {modules.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-6 py-14 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <Layers3 size={22} aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-black dark:text-white">Próximamente habrá contenido</h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Este curso todavía no tiene módulos publicados.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {modules.map((module, index) => (
                <article
                  key={module.id}
                  className="group flex flex-col gap-5 rounded-2xl border border-zinc-200 bg-white p-5 transition hover:border-amber-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-amber-800 sm:flex-row sm:items-center sm:p-6"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 font-serif text-lg text-amber-600 dark:text-amber-400">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">Módulo {index + 1}</p>
                      <h3 className="mt-1 font-serif text-xl font-medium text-black dark:text-white">{module.title}</h3>
                      <p className="mt-1.5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                        {module.description || "Un espacio para profundizar en este tema."}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/iglesias/${church.slug}/escuela/${course.id}/${module.id}`}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-black px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:bg-white dark:text-black dark:hover:bg-zinc-200 dark:focus-visible:outline-amber-400"
                  >
                    Ver módulo
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          )}

          <div className="mt-8 flex items-center gap-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-5 py-4 text-sm text-zinc-700 dark:text-zinc-300">
            <CheckCircle2 size={18} className="shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            Cada módulo reúne lecciones para ayudarte a llevar el aprendizaje a tu vida diaria.
          </div>
          {enrollment?.status === "active" && (
            <div className="mt-6"><EnrollButton cancel courseId={course.id} churchSlug={church.slug} /></div>
          )}
        </section>
        ) : (
          <section
            aria-labelledby="enrollment-title"
            className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-8"
          >
            <div className="mx-auto max-w-xl text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full border border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                <BookOpen size={21} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-400">
                Acceso al curso
              </p>
              <h2
                id="enrollment-title"
                className="mt-2 font-serif text-2xl font-medium tracking-tight text-black dark:text-white"
              >
                Continúa tu formación
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Inscríbete para acceder al contenido y avanzar por los módulos de este curso.
              </p>
              <div className="mt-6 flex flex-col items-center gap-2 [&_button]:!bg-zinc-800 [&_button]:!text-white [&_button:hover]:!bg-zinc-700 [&_button:focus-visible]:!outline-zinc-500 dark:[&_button]:!bg-zinc-200 dark:[&_button]:!text-zinc-900 dark:[&_button:hover]:!bg-white dark:[&_button:focus-visible]:!outline-zinc-400">
                <EnrollButton courseId={course.id} churchSlug={church.slug} />
                <Link
                  href={`/iglesias/${church.slug}/escuela`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-medium text-zinc-600 transition hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:text-zinc-400 dark:hover:text-white dark:focus-visible:outline-amber-400"
                >
                  Volver a la escuela bíblica
                </Link>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
