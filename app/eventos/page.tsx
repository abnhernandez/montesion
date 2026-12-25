import type { Metadata } from "next";
import { connection } from "next/server";
import { createAdminDb } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Eventos | Monte Sion Atzompa",
  description:
    "Conoce los próximos eventos y reuniones de Iglesia Cristiana Monte Sion en Santa María Atzompa, Oaxaca.",
};

export const instant = false;

const TIME_ZONE = "America/Mexico_City";

type Evento = {
  id: string;
  titulo: string;
  descripcion: string | null;
  lugar: string | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  imagen_url: string | null;
};

type OradorInvitado = {
  id: string;
  nombre: string;
  descripcion: string;
  evento_id: string;
};

type EventoConOradores = Evento & {
  oradores: OradorInvitado[];
};

function formatearFecha(fecha: string) {
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: TIME_ZONE,
  }).format(new Date(fecha));
}

// PÁGINA PRINCIPAL DE EVENTOS
export default async function EventosPage() {
  await connection();

  const db = createAdminDb();
  const { data, error } = await db
    .from("eventos")
    .select(
      "id, titulo, descripcion, lugar, fecha_inicio, fecha_fin, imagen_url"
    )
    .eq("estado", "publicado")
    .gte("fecha_inicio", new Date().toISOString())
    .order("fecha_inicio", { ascending: true });

  if (error) {
    console.error("Error al obtener eventos:", error);
  }

  const eventos: Evento[] = data ?? [];
  const eventoIds = eventos.map((evento) => evento.id);
  let oradoresData: OradorInvitado[] = [];

  if (eventoIds.length > 0) {
    const { data, error: oradoresError } = await db
      .from("oradores_invitados")
      .select("id, nombre, descripcion, evento_id")
      .eq("activo", true)
      .in("evento_id", eventoIds)
      .order("orden", { ascending: true });

    if (oradoresError) {
      console.error("Error al obtener oradores de eventos:", oradoresError);
    } else {
      oradoresData = (data ?? []) as OradorInvitado[];
    }
  }

  const oradoresPorEvento = new Map<string, OradorInvitado[]>();

  for (const orador of oradoresData) {
    const oradoresActuales = oradoresPorEvento.get(orador.evento_id) ?? [];
    oradoresActuales.push(orador);
    oradoresPorEvento.set(orador.evento_id, oradoresActuales);
  }

  const eventosConOradores: EventoConOradores[] = eventos.map((evento) => ({
    ...evento,
    oradores: oradoresPorEvento.get(evento.id) ?? [],
  }));

  return (
    <main className="min-h-screen overflow-x-clip bg-[#F8F7F4] text-[#111111]">

      {/* HERO */}
      <section className="flex min-h-[340px] items-end bg-black px-5 pb-8 pt-14 text-white md:min-h-[380px] md:px-8 md:pb-16 md:pt-20">
        <div className="mx-auto grid w-full max-w-[1450px] items-end gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <p className="mb-1 text-center text-xs font-medium uppercase tracking-[0.45em] text-white">
              AGENDA 2026
            </p>
            <h1 className="translate-x-22 font-[Arial,Helvetica,sans-serif] text-[clamp(2.7rem,5vw,5rem)] uppercase leading-[0.82] tracking-[-0.07em]">
              <span className="block font-light italic">Próximos</span>
              <span className="block font-extrabold text-[#F5BE52]">Eventos</span>
            </h1>
          </div>
          <p className="max-w-[620px] text-center text-xs font-light uppercase leading-7 tracking-[0.3em] text-neutral-500 md:justify-self-end">
            Conoce el evento que estamos preparando para ti y separa la fecha en tu agenda.
          </p>
        </div>
      </section>

      {/* PRÓXIMOS EVENTOS */}
      <section className="mx-auto max-w-[1600px] px-5 py-16 md:px-8 md:py-20">
        <p className="mb-8 ml-auto max-w-xs text-right text-xs leading-relaxed text-neutral-500">
          Descubre nuestras próximas actividades, reuniones y momentos especiales como congregación.
        </p>
        {error ? (
          <p role="alert" className="border border-black/10 bg-white/50 px-6 py-12 text-center">
            No pudimos cargar los eventos. Intenta de nuevo en unos minutos.
          </p>
        ) : eventos.length > 0 ? (
          <div className="space-y-12 md:space-y-16">
            {eventosConOradores.map((evento) => {
              const palabrasTitulo = evento.titulo.trim().split(/\s+/);
              const palabraDestacada = palabrasTitulo.pop() ?? evento.titulo;

              return (
                <div key={evento.id} className="space-y-8 md:space-y-10">
                  <article className="group grid items-center gap-8 md:grid-cols-2 md:gap-14 lg:grid-cols-[1.2fr_1fr] lg:gap-[60px]">
                    <div className="relative aspect-[1.55] overflow-hidden rounded-[20px] bg-gradient-to-br from-slate-300 via-stone-200 to-slate-500 shadow-[0_24px_50px_rgba(0,0,0,0.16)] lg:aspect-[1.78]">
                      {evento.imagen_url && (
                        <div
                          role="img"
                          aria-label={evento.titulo}
                          className="absolute inset-0 bg-cover bg-center"
                          style={{ backgroundImage: `url("${evento.imagen_url}")` }}
                        />
                      )}
                    </div>

                    <div className="py-2 md:py-8 lg:py-0">
                      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.32em] text-neutral-500 sm:text-xs">
                        {formatearFecha(evento.fecha_inicio)}
                      </p>
                      <h3 className="text-[clamp(2.5rem,3.5vw,3.5rem)] uppercase leading-[0.98] tracking-[-0.055em]">
                        {palabrasTitulo.length > 0 && (
                          <span className="font-light italic">
                            {palabrasTitulo.join(" ")}{" "}
                          </span>
                        )}
                        <span className="font-extrabold not-italic">
                          {palabraDestacada}
                        </span>
                      </h3>
                      {evento.descripcion && (
                        <p className="mt-4 max-w-[42rem] whitespace-pre-line text-base leading-7 text-neutral-600 sm:text-[17px] sm:leading-[1.65]">
                          {evento.descripcion}
                        </p>
                      )}
                      {evento.lugar && (
                        <p className="mt-4 border-t border-black/10 pt-3 text-xs font-semibold uppercase tracking-[0.2em] text-neutral-700">
                          {evento.lugar}
                        </p>
                      )}
                    </div>
                  </article>

                  <section
                    aria-labelledby={`oradores-titulo-${evento.id}`}
                    className="relative left-1/2 w-screen -translate-x-1/2 bg-black px-5 py-10 text-white md:px-8 md:py-12"
                  >
                    <div className="mx-auto max-w-[1450px]">
                      <h2
                        id={`oradores-titulo-${evento.id}`}
                        className="mb-6 text-4xl uppercase leading-none tracking-[-0.06em] sm:text-5xl"
                      >
                        <span className="font-light italic">Oradores </span>
                        <span className="font-extrabold text-[#F5BE52]">
                          invitados
                        </span>
                      </h2>
                      {evento.oradores.length > 0 ? (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          {evento.oradores.map((orador) => (
                            <article
                              key={orador.id}
                              className="min-h-[240px] rounded-2xl border border-[#F5BE52]/30 bg-white/[0.03] p-5 transition-colors hover:border-[#F5BE52]/70 hover:bg-white/[0.06] md:p-6"
                            >
                              <h3 className="text-xl font-bold leading-tight text-[#F5BE52]">
                                {orador.nombre}
                              </h3>
                              {orador.descripcion && (
                                <p className="mt-4 whitespace-pre-line text-[15px] leading-6 text-neutral-300">
                                  {orador.descripcion}
                                </p>
                              )}
                            </article>
                          ))}
                        </div>
                      ) : (
                        <p className="rounded-2xl border border-[#F5BE52]/25 bg-white/[0.03] px-6 py-6 text-center text-sm text-neutral-400">
                          Aún no hay oradores anunciados para este evento.
                        </p>
                      )}
                    </div>
                  </section>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex min-h-[250px] flex-col items-center justify-center border border-black/10 bg-white/50 px-6 text-center">
            <h3 className="text-2xl font-semibold tracking-tight">
              Próximamente
            </h3>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-neutral-500">
              Estamos preparando nuevas actividades. Los próximos eventos
              aparecerán aquí.
            </p>
          </div>
        )}
      </section>

      {/* INFORMES Y SITIO OFICIAL */}
      <section aria-label="Informes del congreso" className="bg-white px-5 py-12 md:px-8 md:py-16">
        <div className="mx-auto grid max-w-[1330px] gap-5 md:grid-cols-2">
          <a
            href="https://wa.me/529511691671?text=%C2%A1Hola%21+Dios+les+bendiga.+%F0%9F%99%8C%0A%0AEncontr%C3%A9+el+evento+Cielos+Abiertos+a+trav%C3%A9s+del+sitio+web+de+la+Iglesia+Monte+Si%C3%B3n%2C+en+la+secci%C3%B3n+de+Eventos%3A%0A%0A%F0%9F%8C%90+https%3A%2F%2Fmontesion-kfw.vercel.app%2Feventos%0A%0AMe+gustar%C3%ADa+recibir+m%C3%A1s+informaci%C3%B3n+sobre+esta+velada+juvenil.+%C2%BFPodr%C3%ADan+compartirme%2C+por+favor%2C+los+detalles+de%3A%0A%0A%F0%9F%93%85+Fecha+y+horario.%0A%F0%9F%93%8D+Ubicaci%C3%B3n+exacta.%0A%E2%9C%A8+Actividades+y+din%C3%A1micas.%0A%F0%9F%99%8C+Informaci%C3%B3n+general+para+asistir.%0A%0ATambi%C3%A9n+quisiera+conocer+si+hay+alguna+indicaci%C3%B3n+especial+que+deba+tener+en+cuenta.%0A%0A%C2%A1Muchas+gracias%21+Espero+poder+acompa%C3%B1arlos.+%F0%9F%98%8A"
            target="_blank"
            rel="noreferrer"
            className="relative flex min-h-[110px] items-center gap-5 overflow-hidden rounded-2xl border border-transparent bg-[#F6F6F6] px-7 py-6 shadow-[0_8px_24px_rgba(0,0,0,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5BE52] md:px-8"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-7 w-7 shrink-0 text-[#F5BE52]">
              <path d="M20.5 11.7a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.5-4.9a8.4 8.4 0 1 1 16-3.9Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M8.4 8.1c.2-.5.4-.5.7-.5h.5c.2 0 .4.1.5.4l.8 1.8c.1.2.1.4-.1.6l-.6.7c-.2.2-.2.4 0 .6.5.9 1.2 1.6 2.1 2.1.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.7.8c.3.1.4.3.4.5 0 .3-.2 1.1-.6 1.4-.4.4-1 .6-1.6.5-1-.2-2.2-.7-3.5-1.8-1-.9-1.8-2.1-2-3.1-.2-.9.1-1.7.5-2.1Z" fill="currentColor" />
            </svg>
            <span>
              <span className="block text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Informes</span>
              <span className="mt-2 block text-base text-[#111111]">WhatsApp: 951 169 1671</span>
            </span>
          </a>

          <div className="group relative isolate flex min-h-[110px] items-center gap-5 overflow-hidden rounded-2xl border border-transparent bg-[#F6F6F6] px-7 py-6 shadow-[0_8px_24px_rgba(0,0,0,0.04)] transition-colors duration-300 hover:bg-[#F5BE52] md:px-8">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="relative z-10 h-7 w-7 shrink-0 text-[#F5BE52]">
              <path d="M13.5 4H20v6.5M19.5 4.5l-9 9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="relative z-10">
              <span className="block text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Sitio oficial</span>
              <span className="mt-2 block text-base text-[#111111]">Conoce todos los detalles del congreso</span>
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
