import type { Metadata } from "next";
import {
  CalendarDays,
  Check,
  MapPin,
  ShieldCheck,
  TentTree,
} from "lucide-react";
import {
  CAMP_DETAIL_CARDS,
  CAMP_EVENT,
  CAMP_FAQ_ITEMS,
  CAMP_PAGE_CONTENT,
  CAMP_REGISTRATION_CLOSED_MESSAGE,
  CAMP_REGISTRATION_OPEN,
} from "@/lib/constants";
import CampRegistrationForm from "@/components/CampRegistrationForm";

export const metadata: Metadata = {
  title: `${CAMP_EVENT.name} | Monte Sion`,
  description: `${CAMP_EVENT.theme}. ${CAMP_EVENT.venueLine}.`,
};

const detailIcons = {
  calendar: CalendarDays,
  mapPin: MapPin,
  tentTree: TentTree,
  shieldCheck: ShieldCheck,
} as const;

export default function CampPage() {
  return (
    <main className="min-h-screen bg-[#08110b] text-white">
      <section className="relative overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_top_right,rgba(217,182,93,0.16),transparent_35%),linear-gradient(145deg,#102116_0%,#08110b_65%)] px-5 pb-20 pt-20 md:px-8 md:pb-28 md:pt-28">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#d9b65d]">
            {CAMP_PAGE_CONTENT.badge}
          </p>
          <h1 className="mt-5 max-w-4xl text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl">
            {CAMP_PAGE_CONTENT.heroTitle}
          </h1>
          <p className="mt-5 text-lg font-medium text-[#f0cf79]">
            {CAMP_EVENT.theme}
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/65 sm:text-lg">
            {CAMP_PAGE_CONTENT.heroDescription}
          </p>

          <div className="mt-8 inline-flex items-center gap-3 rounded-full border border-amber-300/20 bg-amber-300/10 px-5 py-3 text-sm text-amber-100">
            <span className="h-2 w-2 rounded-full bg-amber-300" />
            {CAMP_REGISTRATION_OPEN
              ? "Registro disponible"
              : CAMP_REGISTRATION_CLOSED_MESSAGE}
          </div>
        </div>
      </section>

      {CAMP_REGISTRATION_OPEN ? (
        <section
          id="registro"
          className="border-b border-white/10 bg-[#0b160d] px-5 py-16 md:px-8 md:py-20"
        >
          <div className="mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#d9b65d]">
              Registro abierto
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Inscríbete al campamento
            </h2>
            <p className="mb-8 mt-3 max-w-2xl text-sm leading-relaxed text-white/60">
              Completa tus datos para recibir tu ticket digital con código QR.
            </p>
            <CampRegistrationForm />
          </div>
        </section>
      ) : null}

      <section
        id="detalles"
        className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-24"
      >
        <div className="max-w-2xl">
          <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
            Detalles del campamento
          </h2>
          <p className="mt-4 leading-relaxed text-white/60">
            Conoce la fecha, ubicación y lo necesario para prepararte.
          </p>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAMP_DETAIL_CARDS.map((card) => {
            const Icon = detailIcons[card.icon];

            return (
              <article
                key={card.title}
                className="rounded-3xl border border-white/10 bg-white/[0.035] p-6"
              >
                <Icon className="h-5 w-5 text-[#d9b65d]" />
                <h3 className="mt-5 text-lg font-semibold">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/60">
                  {card.body}
                </p>
              </article>
            );
          })}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <article className="rounded-3xl border border-white/10 bg-white/[0.035] p-6 sm:p-8">
            <h2 className="text-xl font-semibold">Qué llevar</h2>
            <ul className="mt-5 space-y-3">
              {CAMP_EVENT.checklist.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm leading-relaxed text-white/65"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#d9b65d]" />
                  {item}
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-3xl border border-[#d9b65d]/20 bg-[#d9b65d]/[0.06] p-6 sm:p-8">
            <ShieldCheck className="h-6 w-6 text-[#d9b65d]" />
            <h2 className="mt-4 text-xl font-semibold">¿Tienes preguntas?</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/65">
              Comunícate con el equipo de {CAMP_EVENT.organizer} para recibir
              información sobre el campamento.
            </p>
            <a
              href={`tel:${CAMP_EVENT.contacts[0].replace(/\s/g, "")}`}
              className="mt-5 inline-flex rounded-full bg-[#d9b65d] px-5 py-3 text-sm font-semibold text-[#102116] transition hover:brightness-105"
            >
              Llamar al {CAMP_EVENT.contacts[0]}
            </a>
          </article>
        </div>
      </section>

      <section className="border-t border-white/10 bg-black/15 px-5 py-16 md:px-8 md:py-20">
        <div className="mx-auto max-w-4xl">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#d9b65d]">
            Información útil
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight">
            Preguntas frecuentes
          </h2>
          <div className="mt-8 divide-y divide-white/10 border-y border-white/10">
            {CAMP_FAQ_ITEMS.map((item) => (
              <details key={item.question} className="group py-5">
                <summary className="cursor-pointer list-none pr-6 text-base font-medium marker:hidden">
                  {item.question}
                </summary>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/60">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}