
"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  MapPin,
  Music2,
  Sparkles,
  UsersRound,
  Share2,
  MoonStar,
} from "lucide-react";
import Countdown from "@/components/countdown";
import ShareButton from "@/components/share-button";

const eventDate = "2026-12-26T21:00:00-06:00";

const address =
  "Cuicatlán 184, Col. Niños Héroes, Santa María Atzompa, Oaxaca, México";

const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  "Iglesia Cristiana Monte Sion, " + address
)}`;

const experiences = [
  {
    number: "01",
    title: "Adoración en vivo",
    description:
      "Una noche para levantar nuestra voz y enfocar el corazón en Dios.",
    icon: Music2,
  },
  {
    number: "02",
    title: "Dinámicas",
    description:
      "Momentos para conectar, participar y compartir como generación.",
    icon: Sparkles,
  },
  {
    number: "03",
    title: "Convivencia",
    description:
      "Ven con tus amigos y conoce a más jóvenes de la familia Monte Sion.",
    icon: UsersRound,
  },
];

export default function Home() {
  const [countdownReady, setCountdownReady] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  // REPRODUCCIÓN AUTOMÁTICA INTELIGENTE
  useEffect(() => {
    setCountdownReady(true);

    const audio = audioRef.current;

    if (!audio) return;

    audio.volume = 0.35;

    let isPlaying = false;

    const cleanup = () => {
      document.removeEventListener("click", handleInteraction);
      document.removeEventListener("touchstart", handleInteraction);
      document.removeEventListener("keydown", handleInteraction);
    };

    const playMusic = async () => {
      if (isPlaying) return;

      try {
        await audio.play();

        isPlaying = true;
        cleanup();
      } catch (error) {
        console.log(
          "El navegador requiere interacción para reproducir el audio."
        );
      }
    };

    function handleInteraction() {
      void playMusic();
    }

    // Primer intento: reproducción automática al entrar.
    void playMusic();

    // Si Chrome bloquea el audio, esperar la primera interacción.
    document.addEventListener("click", handleInteraction);
    document.addEventListener("touchstart", handleInteraction);
    document.addEventListener("keydown", handleInteraction);

    return () => {
      cleanup();
    };
  }, []);

  const whatsappText = encodeURIComponent(
    "¡Vamos a la Velada Juvenil 2026! 🔥 Sábado 26 de diciembre desde las 9:00 PM en Iglesia Cristiana Monte Sion. ¡Entrada libre! ¿Te unes?"
  );

  const whatsappUrl = `https://wa.me/?text=${whatsappText}`;

  return (
    <main className="overflow-hidden bg-obsidian text-ivory">

      {/* HEADER */}
      <header className="absolute inset-x-0 top-0 z-30">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 md:px-10">

          <a
            href="#inicio"
            aria-label="Monte Sion, inicio"
            className="flex items-center gap-3"
          >
            <img
              src="https://kkvlqxbixubtzoebwupt.supabase.co/storage/v1/object/public/branding/logo.png"
              alt="Iglesia Cristiana Monte Sion"
              className="h-10 w-auto max-w-36 object-contain"
            />
          </a>

          <a
            href="#ubicacion"
            className="liquid-pill hidden rounded-full px-5 py-2.5 text-xs font-bold tracking-[0.18em] text-white/90 sm:inline-flex"
          >
            CÓMO LLEGAR <ArrowUpRight className="ml-2 h-4 w-4" />
          </a>

          <span className="rounded-full border border-white/20 bg-white/5 px-3 py-2 text-[10px] font-bold tracking-[0.2em] text-gold sm:hidden">
            ENTRADA LIBRE
          </span>

        </nav>
      </header>

      {/* HERO */}
      <section
        id="inicio"
        className="hero relative flex min-h-[85svh] items-center md:min-h-screen"
      >

        <div className="hero-grain pointer-events-none absolute inset-0" />

        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/65 via-obsidian/20 to-obsidian" />

        <div className="relative z-10 mx-auto grid w-full max-w-7xl gap-12 px-5 pb-16 pt-36 md:grid-cols-[1.2fr_.8fr] md:items-end md:px-10 md:pb-24">

          <div className="max-w-4xl">

            <div className="mb-7 flex items-center gap-3">
              <span className="h-px w-10 bg-amber" />

              <p className="text-[10px] font-bold tracking-[0.32em] text-gold/90">
                IGLESIA CRISTIANA MONTE SION PRESENTA
              </p>
            </div>

            <h1 className="display-title text-[clamp(4.3rem,12vw,10.5rem)] leading-[.78] tracking-[-.065em]">
              VELADA
              <br />
              <span className="text-gold">JUVENIL.</span>
            </h1>

            <p className="mt-8 max-w-xl text-lg font-medium leading-relaxed text-white/75 md:text-2xl">
              Una noche. Una generación.
              <br className="hidden sm:block" />
              Un encuentro con Dios.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">

              <a
                href="#experiencia"
                className="liquid-pill inline-flex items-center justify-center rounded-full px-7 py-4 text-xs font-black tracking-[0.16em] text-white"
              >
                QUIERO ESTAR AHÍ
                <ArrowRight className="ml-3 h-4 w-4" />
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="liquid-pill inline-flex items-center justify-center rounded-full px-7 py-4 text-xs font-bold tracking-[0.16em] text-white"
              >
                INVITAR A UN AMIGO
                <Share2 className="ml-3 h-4 w-4" />
              </a>

            </div>
          </div>

          {/* TARJETA DEL EVENTO */}
          <div className="glass-panel liquid-glass relative max-w-md justify-self-start p-6 md:justify-self-end md:p-8">

            <div className="flex items-start justify-between">
              <p className="text-[10px] font-bold tracking-[0.25em] text-blue-100/70">
                RESERVA LA FECHA
              </p>

              <span className="rounded-full bg-amber/15 px-3 py-1 text-[9px] font-black tracking-[0.2em] text-gold">
                ENTRADA LIBRE
              </span>
            </div>

            <div className="mt-7 flex items-end gap-4">
              <span className="display-title text-8xl leading-[.8]">
                26
              </span>

              <div className="pb-1">
                <p className="text-xs font-black tracking-[0.24em]">
                  SÁBADO
                </p>

                <p className="mt-1 text-sm tracking-[0.2em] text-white/60">
                  DICIEMBRE
                </p>
              </div>
            </div>

            <div className="my-6 h-px bg-white/15" />

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-white/50">
                  COMENZAMOS A LAS
                </p>

                <p className="mt-1 text-3xl font-black tracking-tight">
                  9:00 PM
                </p>
              </div>

              <MoonStar
                className="h-10 w-10 text-gold/80"
                strokeWidth={1.2}
              />
            </div>

            <p className="mt-4 text-xs font-semibold tracking-[0.12em] text-gold/75">
              TODA LA NOCHE · HASTA EL AMANECER
            </p>

          </div>
        </div>

        <a
          href="#manifiesto"
          className="absolute bottom-6 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 text-[9px] font-bold tracking-[0.25em] text-white/50 md:flex"
        >
          DESCUBRE LA EXPERIENCIA
          <ArrowDown className="h-3 w-3" />
        </a>

      </section>

      {/* MANIFIESTO */}
      <section
        id="manifiesto"
        className="relative mx-auto grid max-w-7xl gap-10 px-5 py-24 md:grid-cols-12 md:px-10 md:py-36"
      >

        <div className="md:col-span-5">
          <p className="eyebrow">MÁS QUE UNA REUNIÓN</p>

          <h2 className="section-title mt-5">
            No es una noche más<span className="text-amber">.</span>
          </h2>
        </div>

        <div className="md:col-span-6 md:col-start-7 md:pt-8">

          <p className="text-xl leading-relaxed text-white/75 md:text-2xl">
            Es una oportunidad para hacer una pausa, reunirnos como jóvenes y
            buscar a Dios juntos. Una noche para adorar, reír, convivir y crear
            recuerdos que nos animen a seguir caminando con Él.
          </p>

          <p className="mt-7 border-l border-amber/60 pl-5 text-sm leading-7 text-gold/70">
            Ven con el corazón dispuesto. No necesitas traer nada más que tus
            ganas de compartir esta noche.
          </p>

        </div>
      </section>

      {/* EXPERIENCIAS */}
      <section
        id="experiencia"
        className="relative bg-charcoal py-24 md:py-32"
      >

        <div className="mx-auto max-w-7xl px-5 md:px-10">

          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">

            <div>
              <p className="eyebrow">LA NOCHE SE VIVE JUNTOS</p>

              <h2 className="section-title mt-5">
                Esto es lo que nos espera.
              </h2>
            </div>

            <p className="max-w-sm text-sm leading-6 text-white/55">
              Tres espacios para conectar con Dios y con otros jóvenes.
            </p>

          </div>

          <div className="experience-grid mt-14 grid gap-4">

            {experiences.map((item) => {
              const Icon = item.icon;

              return (
                <article
                  key={item.number}
                  className="experience-card liquid-glass group min-h-[280px] p-7 md:p-9"
                >

                  <div className="flex items-center justify-between">

                    <span className="text-xs font-bold tracking-[0.2em] text-gold/55">
                      {item.number}
                    </span>

                    <Icon
                      className="h-7 w-7 text-gold/80 transition group-hover:scale-110"
                      strokeWidth={1.4}
                    />

                  </div>

                  <h3 className="mt-16 text-2xl font-black tracking-tight">
                    {item.title}
                  </h3>

                  <p className="mt-3 max-w-xs text-sm leading-6 text-white/55">
                    {item.description}
                  </p>

                </article>
              );
            })}

          </div>
        </div>
      </section>

      {/* CUENTA REGRESIVA */}
      <section className="relative overflow-hidden py-24 md:py-32">

        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(245,158,11,.22),transparent_65%)]" />

        <div className="relative mx-auto max-w-7xl px-5 text-center md:px-10">

          <p className="eyebrow justify-center">
            LA CUENTA REGRESIVA COMIENZA
          </p>

          <h2 className="section-title mt-5">
            Nos vemos esa noche.
          </h2>

          <p className="mx-auto mt-5 max-w-lg text-sm leading-6 text-white/55">
            Sábado 26 de diciembre · 9:00 PM · Prepara tu corazón y trae a tus amigos.
          </p>

          {countdownReady ? (
            <Countdown target={eventDate} />
          ) : (
            <div aria-hidden="true" className="mx-auto mt-8 h-16" />
          )}

          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="liquid-pill inline-flex items-center justify-center rounded-full px-7 py-4 text-xs font-black tracking-[0.15em] text-white"
            >
              INVITAR POR WHATSAPP
              <ArrowUpRight className="ml-2 h-4 w-4" />
            </a>

            <ShareButton />

          </div>
        </div>
      </section>

      {/* UBICACIÓN */}
      <section
        id="ubicacion"
        className="bg-ivory py-20 text-obsidian md:py-28"
      >

        <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-2 md:items-center md:px-10">

          <div>

            <p className="text-[10px] font-black tracking-[0.28em] text-stone-600">
              AQUÍ NOS ENCONTRAMOS
            </p>

            <h2 className="mt-5 text-5xl font-black tracking-[-0.06em] md:text-7xl">
              Tu lugar está aquí.
            </h2>

            <div className="mt-9 flex gap-4">

              <MapPin className="mt-1 h-5 w-5 shrink-0 text-ember" />

              <div>
                <p className="font-black">
                  Iglesia Cristiana Monte Sion
                </p>

                <p className="mt-2 max-w-sm text-sm leading-6 text-stone-700">
                  {address}
                </p>
              </div>

            </div>

            <div className="mt-5 flex gap-4">

              <Clock3 className="mt-1 h-5 w-5 shrink-0 text-ember" />

              <div>
                <p className="font-black">
                  Sábado 26 de diciembre
                </p>

                <p className="mt-1 text-sm text-stone-700">
                  A partir de las 9:00 PM · Toda la noche
                </p>
              </div>

            </div>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="location-cta mt-9"
            >
              CÓMO LLEGAR
            </a>

          </div>

          {/* MAPA VISUAL */}
          <div className="map-card relative min-h-[340px] overflow-hidden rounded-sm border border-stone-300">

            <div
              className="absolute inset-0 opacity-40"
              style={{
                backgroundImage:
                  "linear-gradient(#a8a29e 1px, transparent 1px), linear-gradient(90deg, #a8a29e 1px, transparent 1px)",
                backgroundSize: "42px 42px",
              }}
            />

            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,.2),transparent_70%)]" />

            <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center">

              <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-obsidian text-ivory shadow-2xl shadow-stone-900/30">
                <MapPin className="h-6 w-6" />
              </span>

              <span className="bg-ivory px-4 py-2 text-xs font-black tracking-wide shadow-lg">
                MONTE SION
              </span>

              <span className="mt-2 text-[10px] font-bold tracking-[0.2em] text-stone-700">
                SANTA MARÍA ATZOMPA
              </span>

            </div>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="absolute bottom-4 right-4 rounded-full bg-ivory px-4 py-2 text-[10px] font-black tracking-wider text-obsidian shadow-lg"
            >
              ABRIR MAPA ↗
            </a>

          </div>

        </div>
      </section>

      {/* INVITACIÓN FINAL */}
      <section className="relative px-5 py-24 text-center md:px-10 md:py-32">

        <div className="mx-auto max-w-4xl">

          <p className="eyebrow justify-center">
            NO VENGAS SOLO
          </p>

          <h2 className="display-title mt-6 text-6xl leading-[.9] tracking-[-.06em] md:text-8xl">
            HAZ QUE
            <br />
            <span className="text-gold">ALGUIEN MÁS</span>
            <br />
            LO VIVA.
          </h2>

          <p className="mx-auto mt-7 max-w-xl text-base leading-7 text-white/60">
            Piensa en ese amigo al que te gustaría invitar. Comparte esta
            invitación y vivan juntos una noche especial.
          </p>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="liquid-pill mt-9 inline-flex items-center rounded-full px-8 py-4 text-xs font-black tracking-[0.16em] text-white"
          >
            COMPARTIR INVITACIÓN
            <Share2 className="ml-3 h-4 w-4" />
          </a>

        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 bg-obsidian px-5 py-10 md:px-10">

        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-7 text-center md:flex-row md:text-left">

          <div className="flex items-center gap-3">

            <img
              src="https://kkvlqxbixubtzoebwupt.supabase.co/storage/v1/object/public/branding/logo.png"
              alt=""
              className="h-9 w-auto max-w-28 object-contain"
            />

            <div>
              <p className="text-xs font-black tracking-[0.15em]">
                IGLESIA CRISTIANA MONTE SION
              </p>

              <p className="mt-1 text-[10px] text-white/40">
                Velada Juvenil 2026
              </p>
            </div>

          </div>

          <p className="max-w-md text-xs italic leading-6 text-white/50">
            “Los que en la casa de Jehová estáis, por las noches.” — Salmos 134:1
          </p>

          <p className="text-[9px] font-bold tracking-[0.2em] text-white/30">
            SÁBADO 26 · 9:00 PM
          </p>

        </div>
      </footer>

      {/* AUDIO DE FONDO */}
      <audio
        ref={audioRef}
        src="/toda-la-noche-sin-parar.mp3"
        loop
        preload="auto"
      />

    </main>
  );
}