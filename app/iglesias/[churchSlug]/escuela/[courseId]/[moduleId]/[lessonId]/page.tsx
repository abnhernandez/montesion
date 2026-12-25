import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CirclePlay,
  ExternalLink,
  ListVideo,
} from "lucide-react";
import { requireBiometricSession } from "@/lib/biometric/session";
import { redirect, notFound } from "next/navigation";
import LessonCompleteButton from "@/components/lesson-complete-button";
import { connection } from "next/server";

type Props = {
  params: Promise<{
    churchSlug: string;
    courseId: string;
    moduleId: string;
    lessonId: string;
  }>;
};

export const instant = false;

function getPlayerSource(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return { type: "external" as const, url: rawUrl };
    }

    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const youtubeId =
      host === "youtu.be"
        ? url.pathname.slice(1)
        : host === "youtube.com" || host === "m.youtube.com"
          ? url.searchParams.get("v")
          : null;

    if (youtubeId && /^[\w-]{11}$/.test(youtubeId)) {
      return {
        type: "embed" as const,
        url: `https://www.youtube-nocookie.com/embed/${youtubeId}`,
      };
    }

    if (host === "youtube.com" && url.pathname.startsWith("/embed/")) {
      const id = url.pathname.split("/")[2];
      if (id && /^[\w-]{11}$/.test(id)) {
        return { type: "embed" as const, url: `https://www.youtube-nocookie.com/embed/${id}` };
      }
    }

    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = url.pathname.split("/").filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) {
        return { type: "embed" as const, url: `https://player.vimeo.com/video/${id}` };
      }
    }

    if (/\.(mp4|webm|ogg)$/i.test(url.pathname)) {
      return { type: "video" as const, url: url.toString() };
    }

    return { type: "external" as const, url: url.toString() };
  } catch {
    return { type: "external" as const, url: rawUrl };
  }
}

export default async function LessonPage({ params }: Props) {
  const { churchSlug, courseId, moduleId, lessonId } = await params;
  await connection();

  const session = await requireBiometricSession().catch(() => null);
  if (!session) redirect("/login");
  const { user, supabase } = session;

  const { data: church, error: churchError } = await supabase
    .from("churches")
    .select("id, name, slug")
    .eq("slug", churchSlug)
    .maybeSingle();
  if (churchError || !church) notFound();

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, title, status")
    .eq("id", courseId)
    .eq("church_id", church.id)
    .eq("status", "published")
    .maybeSingle();
  if (courseError || !course) notFound();

  const { data: enrollment } = await supabase.from("course_enrollments")
    .select("id").eq("user_id", user.id).eq("course_id", course.id)
    .in("status", ["active", "completed"]).maybeSingle();
  if (!enrollment) redirect(`/iglesias/${church.slug}/escuela/${course.id}`);

  const { data: module, error: moduleError } = await supabase
    .from("course_modules")
    .select("id, title")
    .eq("id", moduleId)
    .eq("course_id", course.id)
    .maybeSingle();
  if (moduleError || !module) notFound();

  const { data: lesson, error: lessonError } = await supabase
    .from("course_lessons")
    .select("id, title, description, content, video_url, position")
    .eq("id", lessonId)
    .eq("module_id", module.id)
    .eq("status", "published")
    .maybeSingle();
  if (lessonError || !lesson) notFound();

  const { data: lessons, error: lessonsError } = await supabase
    .from("course_lessons")
    .select("id, title, position")
    .eq("module_id", module.id)
    .eq("status", "published")
    .order("position", { ascending: true });
  if (lessonsError) {
    throw new Error("No se pudieron cargar las lecciones.");
  }

  const { data: progress, error: progressError } = await supabase
    .from("lesson_progress")
    .select("id, completed_at")
    .eq("lesson_id", lesson.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (progressError) {
    throw new Error("No se pudo consultar el progreso.");
  }

  const isCompleted = !!progress;
  const currentIndex = lessons.findIndex((item) => item.id === lesson.id);
  const previousLesson = currentIndex > 0 ? lessons[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 && currentIndex < lessons.length - 1
    ? lessons[currentIndex + 1]
    : null;
  const moduleUrl = `/iglesias/${church.slug}/escuela/${course.id}/${module.id}`;
  const lessonUrl = (id: string) => `${moduleUrl}/${id}`;
  const currentLessonNumber = currentIndex >= 0 ? currentIndex + 1 : 0;
  const playerSource = lesson.video_url ? getPlayerSource(lesson.video_url) : null;

  return (
    <main id="contenido-principal" className="px-4 py-6 sm:px-7 sm:py-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
          <Link href={`/iglesias/${church.slug}/escuela`} className="hover:text-amber-600 dark:hover:text-amber-400">Escuela</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/iglesias/${church.slug}/escuela/${course.id}`} className="hover:text-amber-600 dark:hover:text-amber-400">{course.title}</Link>
          <span aria-hidden="true">/</span>
          <Link href={moduleUrl} className="hover:text-amber-600 dark:hover:text-amber-400">{module.title}</Link>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] xl:gap-8">
          <div className="min-w-0">
            <section className="overflow-hidden rounded-[1.5rem] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 px-5 py-4 sm:px-7">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">
                  <BookOpen size={15} aria-hidden="true" />
                  {module.title}
                </div>
                {isCompleted && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <Check size={14} aria-hidden="true" />
                    Completada
                  </span>
                )}
              </div>

              <div className="p-5 sm:p-7">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Lección {currentLessonNumber} de {lessons.length}</p>
                    <h1 className="mt-2 font-serif text-2xl font-medium leading-tight tracking-tight text-black dark:text-white sm:text-3xl">
                      {lesson.title}
                    </h1>
                    <p className="mt-3 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                      {lesson.description || "Un momento para aprender y reflexionar en la Palabra."}
                    </p>
                  </div>
                  <span className="hidden shrink-0 font-serif text-4xl text-zinc-400 dark:text-zinc-600 sm:block">
                    {String(currentLessonNumber).padStart(2, "0")}
                  </span>
                </div>
                <div className="mt-5 h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-label="Progreso del módulo" aria-valuemin={0} aria-valuemax={lessons.length} aria-valuenow={currentLessonNumber}>
                  <div className="h-full rounded-full bg-amber-500 dark:bg-amber-400" style={{ width: `${lessons.length ? (currentLessonNumber / lessons.length) * 100 : 0}%` }} />
                </div>
              </div>

              <div className="px-3 pb-3 sm:px-5 sm:pb-5">
                <div className="relative aspect-video overflow-hidden rounded-xl bg-black dark:bg-black">
                  {playerSource?.type === "embed" ? (
                    <iframe
                      src={playerSource.url}
                      title={`Video: ${lesson.title}`}
                      className="absolute inset-0 h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  ) : playerSource?.type === "video" ? (
                    <video controls playsInline preload="metadata" className="absolute inset-0 h-full w-full">
                      <source src={playerSource.url} />
                      Tu navegador no puede reproducir este video.
                    </video>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_0%,rgba(245,158,11,0.12),transparent_58%),#09090b] px-6 text-center">
                      <span className="grid size-16 place-items-center rounded-full border border-white/15 bg-white/10 text-amber-300">
                        <CirclePlay size={29} strokeWidth={1.4} aria-hidden="true" />
                      </span>
                      <p className="mt-4 text-sm font-medium text-white">
                        {lesson.video_url ? "El video se abrirá en una nueva pestaña" : "Lección de estudio"}
                      </p>
                      {lesson.video_url ? (
                        <a
                          href={lesson.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-xs font-semibold text-black transition hover:bg-amber-300 dark:text-black dark:hover:bg-amber-300"
                        >
                          Abrir video
                          <ExternalLink size={14} aria-hidden="true" />
                        </a>
                      ) : (
                        <p className="mt-2 text-xs text-white/55">El material audiovisual estará disponible próximamente.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="mt-5 rounded-[1.5rem] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 sm:mt-6 sm:p-8">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                  <BookOpen size={19} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">Material de estudio</p>
                  <h2 className="mt-0.5 font-serif text-xl font-medium text-black dark:text-white">La lección</h2>
                </div>
              </div>
              {lesson.content ? (
                <div className="mt-6 whitespace-pre-wrap text-[15px] leading-8 text-zinc-700 dark:text-zinc-300">
                  {lesson.content}
                </div>
              ) : (
                <p className="mt-6 rounded-xl bg-neutral-50 dark:bg-black px-4 py-5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                  El contenido escrito de esta lección estará disponible próximamente.
                </p>
              )}
            </section>

            <section className="mt-5 rounded-[1.5rem] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 sm:mt-6 sm:p-7">
              <p className="font-serif text-lg font-medium text-black dark:text-white">¿Terminaste de estudiar?</p>
              <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Marca esta lección como completada para llevar un seguimiento de tu avance.</p>
              <div className="mt-5 max-w-sm">
                <LessonCompleteButton
                  lessonId={lesson.id}
                  initialCompleted={isCompleted}
                />
              </div>
            </section>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {previousLesson ? (
                <Link
                  href={lessonUrl(previousLesson.id)}
                  className="group rounded-2xl border border-zinc-200 bg-white p-4 transition hover:border-amber-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-amber-800"
                >
                  <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                    <ArrowLeft size={14} aria-hidden="true" /> Lección anterior
                  </span>
                  <span className="mt-2 block font-medium text-black group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-400">{previousLesson.title}</span>
                </Link>
              ) : <div />}
              {nextLesson ? (
                <Link
                  href={lessonUrl(nextLesson.id)}
                  className="group rounded-2xl bg-black dark:bg-white dark:text-black p-4 text-white transition hover:bg-zinc-800 dark:hover:bg-zinc-200 sm:text-right"
                >
                  <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65 sm:justify-end">
                    Siguiente lección <ArrowRight size={14} aria-hidden="true" />
                  </span>
                  <span className="mt-2 block font-medium">{nextLesson.title}</span>
                </Link>
              ) : (
                <Link href={moduleUrl} className="group rounded-2xl bg-black dark:bg-white dark:text-black p-4 text-white transition hover:bg-zinc-800 dark:hover:bg-zinc-200 sm:text-right">
                  <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65 sm:justify-end">Módulo terminado <ArrowRight size={14} aria-hidden="true" /></span>
                  <span className="mt-2 block font-medium">Volver al módulo</span>
                </Link>
              )}
            </div>
          </div>

          <aside className="rounded-[1.5rem] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 sm:p-5 lg:sticky lg:top-24">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">En este módulo</p>
                <h2 className="mt-1 font-serif text-lg font-medium text-black dark:text-white">Contenido</h2>
              </div>
              <span className="rounded-full bg-zinc-100 dark:bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                {currentLessonNumber}/{lessons.length}
              </span>
            </div>
            <div className="mt-4 space-y-1">
              {lessons.map((item, index) => {
                const isCurrent = item.id === lesson.id;
                return (
                  <Link
                    key={item.id}
                    href={lessonUrl(item.id)}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`flex items-start gap-3 rounded-xl px-3 py-3 transition ${
                      isCurrent ? "bg-amber-50 text-black dark:bg-amber-950/40 dark:text-white" : "text-zinc-600 hover:bg-neutral-50 dark:text-zinc-400 dark:hover:bg-zinc-900"
                    }`}
                  >
                    <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold ${
                      isCurrent ? "bg-amber-500 text-black dark:bg-amber-400" : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}>
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold leading-5">{item.title}</span>
                      <span className="mt-0.5 block text-[10px] text-zinc-500 dark:text-zinc-400">{isCurrent ? "Estás aquí" : `Lección ${index + 1}`}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
            <Link href={moduleUrl} className="mt-4 flex items-center gap-2 border-t border-zinc-200 pt-4 text-xs font-semibold text-zinc-600 hover:text-amber-600 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-amber-400">
              <ListVideo size={15} aria-hidden="true" />
              Ver todas las lecciones
            </Link>
          </aside>
        </div>
      </div>
    </main>
  );
}
