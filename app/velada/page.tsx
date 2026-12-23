
import Image from "next/image"
import { cookies } from "next/headers"
import { Suspense } from "react"
import {
  ArrowRight,
  MapPin,
  Music2,
  Heart,
  UsersRound,
  Share2,
} from "lucide-react"

import AttendanceButton from "@/components/event/attendance-button"
import RouteSelector from "@/components/event/route-selector"
import EventCountdown from "@/components/event/event-countdown"
import { obtenerEstadoAsistencia } from "@/lib/asistencia-actions"

// ─── Configuración ───────────────────────────────────

const STORAGE =
  "https://kkvlqxbixubtzoebwupt.supabase.co/storage/v1/object/public"

const EVENT = {
  name: "Cielos Abiertos",
  organization: "Iglesia Cristiana Monte Sion",
  date: "26 de diciembre",
  dateTime: "2026-12-26T20:00:00-06:00",
  time: "8:00 PM",
  year: 2026,
  address:
    "Cuicatlán 184, Col. Niños Héroes, Santa María Atzompa, Oaxaca, México",
  image: `${STORAGE}/media/cielos-abiertos.jpg`,
  logo: `${STORAGE}/branding/logo.png`,
} as const

const WHATSAPP_URL = `https://wa.me/?text=${encodeURIComponent(
  `¡Vamos a la Velada Juvenil ${EVENT.name}! Este sábado ${EVENT.date} a las ${EVENT.time} en ${EVENT.organization}. Entrada libre. https://montesion-kfcw.vercel.app`
)}`

const experiences = [
  {
    title: "Adoración",
    description:
      "Un tiempo para levantar nuestra voz y poner nuestra mirada en Dios.",
    icon: Music2,
  },
  {
    title: "Dinámicas",
    description:
      "Momentos para participar, conocernos y compartir como generación.",
    icon: Heart,
  },
  {
    title: "Convivencia",
    description:
      "Una oportunidad para crear amistades y fortalecer nuestra familia juvenil.",
    icon: UsersRound,
  },
]

// ─── Sistema de diseño ───────────────────────────────

const UI = {
  container:
    "mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-12",

  section:
    "py-16 sm:py-20 lg:py-24",

  grid:
    "grid grid-cols-1 gap-8 md:grid-cols-12 md:gap-10 lg:gap-14",

  heading:
    "font-serif text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl",

  eyebrow:
    "text-[11px] font-semibold uppercase tracking-[0.18em]",

  focus:
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-4 focus-visible:ring-offset-[#15120f]",

  transition:
    "transition-colors duration-200 ease-out motion-reduce:transition-none",

  button:
    "group inline-flex min-h-12 items-center justify-center gap-3 rounded-lg px-6 py-3 text-sm font-semibold transition-colors duration-200 ease-out motion-reduce:transition-none",
} as const

// ─── Elementos reutilizables ─────────────────────────

function ArrowIcon() {
  return (
    <ArrowRight
      size={17}
      strokeWidth={1.7}
      aria-hidden="true"
      className="
        shrink-0 transition-transform duration-200
        motion-safe:group-hover:translate-x-0.5
        motion-reduce:transition-none
      "
    />
  )
}

function BrandLogo({
  priority = false,
}: {
  priority?: boolean
}) {
  return (
    <Image
      src={EVENT.logo}
      alt={EVENT.organization}
      width={150}
      height={50}
      priority={priority}
      unoptimized
      className="h-9 w-auto shrink-0 object-contain"
    />
  )
}

// ─── Hero ────────────────────────────────────────────

function Hero() {
  const details = [
    { label: "Fecha", value: EVENT.date },
    { label: "Hora", value: EVENT.time },
    { label: "Acceso", value: "Entrada libre" },
  ]

  return (
    <section
      id="inicio"
      aria-labelledby="hero-title"
      className="
        relative isolate flex min-h-[680px] items-end
        sm:min-h-[740px] lg:min-h-[min(900px,100svh)]
      "
    >
      <Image
        src={EVENT.image}
        alt="Velada Juvenil Cielos Abiertos"
        fill
        priority
        unoptimized
        sizes="100vw"
        className="-z-20 object-cover object-center"
      />

      {/* Una sola capa para garantizar legibilidad */}
      <div
        aria-hidden="true"
        className="
          pointer-events-none absolute inset-0 -z-10
          bg-gradient-to-t from-[#15120f]
          via-[#15120f]/70 to-black/40
        "
      />

      <div className={`${UI.container} pb-12 pt-32 lg:pb-16`}>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">

          <div className="min-w-0 lg:col-span-10">
            <div className="mb-6 flex items-center gap-3">
              <span
                aria-hidden="true"
                className="h-px w-8 bg-amber-200/70"
              />

              <p className={`${UI.eyebrow} text-amber-200`}>
                Velada Juvenil {EVENT.year}
              </p>
            </div>

            <h1
              id="hero-title"
              className="
                font-serif
                text-[clamp(3.2rem,11vw,8.5rem)]
                font-bold leading-[0.86]
                tracking-[-0.065em] text-white
              "
            >
              <span className="block">CIELOS</span>
              <span className="block">ABIERTOS</span>
            </h1>

            <p className="mt-7 max-w-lg text-base leading-relaxed text-white/80 sm:text-lg">
              Una noche para reunirnos y buscar juntos
              la presencia de Dios.
            </p>

            <a
              href="#asistencia"
              className={`
                ${UI.button} ${UI.focus}
                mt-8 w-full bg-[#dfb778] text-[#211b16]
                hover:bg-[#ebc68f] active:bg-[#cda568]
                sm:w-auto
              `}
            >
              Confirmar asistencia
              <ArrowIcon />
            </a>
          </div>

          <dl
            className="
              grid grid-cols-2 gap-x-5 gap-y-6
              border-t border-white/15 pt-6
              sm:grid-cols-3 lg:col-span-12
              lg:max-w-3xl lg:gap-12
            "
          >
            {details.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs font-medium text-white/60">
                  {label}
                </dt>

                <dd className="mt-1.5 text-base font-medium text-white sm:text-lg">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

        </div>
      </div>
    </section>
  )
}

// ─── Encuentro y experiencias ────────────────────────

function Experiences() {
  return (
    <section
      id="encuentro"
      aria-labelledby="experience-title"
      className={UI.section}
    >
      <div className={UI.container}>

        <div className={`${UI.grid} items-end`}>
          <div className="min-w-0 md:col-span-7">
            <p className={`${UI.eyebrow} text-[#d6ad70]`}>
              El encuentro
            </p>

            <h2
              id="experience-title"
              className={`${UI.heading} mt-4 max-w-2xl`}
            >
              Una noche para buscar a Dios juntos.
            </h2>
          </div>

          <p
            className="
              max-w-lg text-base leading-relaxed
              text-white/65 md:col-span-5 lg:text-lg
            "
          >
            Un espacio para congregarnos, adorar,
            compartir como jóvenes y fortalecer
            nuestra fe en el Señor.
          </p>
        </div>

        <div
          className="
            mt-12 grid grid-cols-1 gap-8
            sm:grid-cols-3 sm:gap-6 lg:mt-16 lg:gap-12
          "
        >
          {experiences.map(
            ({ title, description, icon: Icon }) => (
              <article
                key={title}
                className="border-t border-white/15 pt-6"
              >
                <Icon
                  size={25}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="text-[#d6ad70]"
                />

                <h3 className="mt-5 font-serif text-2xl font-semibold">
                  {title}
                </h3>

                <p className="mt-3 max-w-sm text-sm leading-7 text-white/60">
                  {description}
                </p>
              </article>
            )
          )}
        </div>

        <figure
          className="
            mt-12 border-l border-[#d6ad70]/50
            pl-5 sm:pl-7 lg:mt-16
          "
        >
          <blockquote className="max-w-3xl font-serif text-lg italic leading-relaxed text-[#ded5c8] sm:text-xl">
            “Alabad al Señor, porque él es bueno;
            porque para siempre es su misericordia.”
          </blockquote>

          <figcaption className="mt-3 text-xs font-medium text-[#d6ad70]">
            Salmos 136:1
          </figcaption>
        </figure>

      </div>
    </section>
  )
}

// ─── Cuenta regresiva ────────────────────────────────

function Countdown() {
  return (
    <section
      aria-labelledby="countdown-title"
      className="
        border-y border-white/[0.08]
        bg-[#211b16] py-12 sm:py-16
      "
    >
      <div className={UI.container}>
        <div className={`${UI.grid} items-center`}>

          <div className="text-center md:col-span-5 md:text-left">
            <p className={`${UI.eyebrow} text-[#d6ad70]`}>
              Cuenta regresiva
            </p>

            <h2
              id="countdown-title"
              className="mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              Nos vemos pronto.
            </h2>
          </div>

          <div className="min-w-0 md:col-span-7">
            <EventCountdown />
          </div>

        </div>
      </div>
    </section>
  )
}

// ─── Estado de asistencia ────────────────────────────

async function AttendanceConfirmation() {
  const [confirmed, cookieStore] = await Promise.all([
    obtenerEstadoAsistencia(),
    cookies(),
  ])

  const deviceConsent =
    cookieStore.get("ms_device_consent")?.value === "true"

  const locationConsent =
    cookieStore.get("ms_location_consent")?.value === "true"

  return (
    <AttendanceButton
      initialConfirmed={confirmed}
      deviceConsent={deviceConsent}
      locationConsent={locationConsent}
    />
  )
}

function AttendanceSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="
        h-12 w-full rounded-lg bg-stone-300/60
        motion-safe:animate-pulse
      "
    >
      <span className="sr-only">
        Cargando estado de asistencia.
      </span>
    </div>
  )
}

// ─── Asistencia y ubicación ─────────────────────────

function EventInformation() {
  return (
    <section
      aria-label="Información y planificación del evento"
      className={`bg-[#f4f0e8] text-[#29241e] ${UI.section}`}
    >
      <div className={UI.container}>
        <div className={`${UI.grid} items-start`}>

          {/* Asistencia */}
          <div
            id="asistencia"
            className="
              min-w-0 scroll-mt-8
              md:col-span-6 lg:pr-8
            "
          >
            <p className={`${UI.eyebrow} text-amber-800`}>
              Asistencia
            </p>

            <h2 className={`${UI.heading} mt-4`}>
              ¿Nos acompañas?
            </h2>

            <p className="mt-5 max-w-md text-sm leading-7 text-stone-600 sm:text-base">
              Tu confirmación nos ayudará a preparar
              mejor esta noche. No necesitas registrarte
              ni llenar formularios.
            </p>

            <div className="mt-8 max-w-md">
              <Suspense fallback={<AttendanceSkeleton />}>
                <AttendanceConfirmation />
              </Suspense>
            </div>
          </div>

          {/* Ubicación */}
          <div
            id="ubicacion"
            className="
              min-w-0 scroll-mt-8
              border-t border-stone-300/80 pt-9
              md:col-span-6 md:border-l md:border-t-0
              md:pl-8 md:pt-0 lg:pl-12
            "
          >
            <p className={`${UI.eyebrow} text-amber-800`}>
              Ubicación
            </p>

            <h2 className={`${UI.heading} mt-4`}>
              Cómo llegar.
            </h2>

            <address className="mt-5 flex items-start gap-3 not-italic">
              <MapPin
                size={21}
                strokeWidth={1.6}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-stone-500"
              />

              <div className="min-w-0">
                <p className="text-sm font-semibold text-stone-900">
                  {EVENT.organization}
                </p>

                <p className="mt-1.5 max-w-sm text-sm leading-6 text-stone-600">
                  {EVENT.address}
                </p>
              </div>
            </address>

            <div className="mt-8">
              <RouteSelector />
            </div>
          </div>

        </div>
      </div>
    </section>
  )
}

// ─── Compartir invitación ────────────────────────────

function ShareInvitation() {
  return (
    <section
      aria-labelledby="share-title"
      className={UI.section}
    >
      <div className={UI.container}>
        <div className={`${UI.grid} items-center`}>

          <div className="min-w-0 md:col-span-8">
            <p className={`${UI.eyebrow} text-[#d6ad70]`}>
              Comparte la invitación
            </p>

            <h2
              id="share-title"
              className={`${UI.heading} mt-4`}
            >
              Haz que alguien más{" "}
              <span className="text-[#d6ad70]">
                lo viva.
              </span>
            </h2>

            <p className="mt-4 max-w-lg text-sm leading-7 text-white/65 sm:text-base">
              Invita a alguien a compartir esta noche
              con nosotros.
            </p>
          </div>

          <div className="md:col-span-4 md:flex md:justify-end">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`
                ${UI.button} ${UI.focus}
                w-full border border-[#d6ad70]/50
                text-[#dfb778]
                hover:border-[#d6ad70]/80
                hover:bg-[#d6ad70]/10
                active:bg-[#d6ad70]/15
                sm:w-auto
              `}
            >
              <Share2
                size={17}
                strokeWidth={1.7}
                aria-hidden="true"
              />

              Compartir invitación
            </a>
          </div>

        </div>
      </div>
    </section>
  )
}

// ─── Footer ──────────────────────────────────────────

function Footer() {
  return (
    <footer className="border-t border-white/[0.08]">
      <div className={UI.container}>

        <figure className="mx-auto max-w-3xl py-12 text-center sm:py-16">

          <blockquote
            className="
              space-y-4 font-serif text-lg
              leading-relaxed text-[#ded5c8]
              sm:text-xl lg:text-2xl
            "
          >
            <p>
              “Bendigan al SEÑOR todos ustedes sus siervos,
              que de noche permanecen en la casa del SEÑOR.
            </p>

            <p>
              Eleven sus manos hacia el santuario
              y bendigan al SEÑOR.
            </p>

            <p className="text-[#d6ad70]">
              Que desde Sion te bendiga el SEÑOR,
              que hizo el cielo y la tierra.”
            </p>
          </blockquote>

          <figcaption className="mt-6">
            <cite
              className={`
                ${UI.eyebrow}
                not-italic text-white/55
              `}
            >
              Salmo 134:1–3 · NVI
            </cite>
          </figcaption>

        </figure>

        <div
          className="
            flex flex-col items-center justify-between
            gap-6 border-t border-white/[0.08]
            py-7 text-center
            sm:flex-row sm:text-left
          "
        >
          <a
            href="#inicio"
            aria-label="Monte Sion, volver al inicio"
            className={`
              group flex flex-col items-center
              gap-3 rounded-md sm:flex-row
              ${UI.focus}
            `}
          >
            <BrandLogo />

            <div>
              <p
                className={`
                  text-xs font-medium text-white/80
                  group-hover:text-white
                  ${UI.transition}
                `}
              >
                {EVENT.organization}
              </p>

              <p className="mt-1 text-xs text-white/55">
                Velada Juvenil {EVENT.year}
              </p>
            </div>
          </a>

          <div className="sm:text-right">
            <p className="text-xs font-medium text-[#d6ad70]">
              {EVENT.name}
            </p>

            <p className="mt-1 text-xs text-white/55">
              <time dateTime={EVENT.dateTime}>
                {EVENT.date} de {EVENT.year}
              </time>
            </p>
          </div>
        </div>

      </div>
    </footer>
  )
}

// ─── Página principal ───────────────────────────────

export default function Home() {
  return (
    <div className="min-h-screen bg-[#15120f] text-[#f6f1e9] antialiased">
      <main>
        <Hero />
        <Experiences />
        <Countdown />
        <EventInformation />
        <ShareInvitation />
      </main>

      <Footer />
    </div>
  )
}