import Link from "next/link";
import {
  ArrowRight,
  Heart,
  HandHeart,
  Church,
  Globe,
  Users,
  Building,
  CreditCard,
  Landmark,
  Wallet,
  Banknote,
  ShieldCheck,
  Clock3,
} from "lucide-react";

import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Donar | Monte Sion",
  description:
    "Tu generosidad nos ayuda a continuar compartiendo el amor de Jesús.",
};

export const instant = false;

const CHURCH_ID =
  "19fb0054-dda8-4073-94bb-ba7fa1da72ca";

const icons = {
  heart: Heart,
  "hand-heart": HandHeart,
  church: Church,
  globe: Globe,
  users: Users,
  building: Building,
  "credit-card": CreditCard,
  landmark: Landmark,
  wallet: Wallet,
  banknote: Banknote,
};

function getIcon(name: string | null) {
  return icons[name as keyof typeof icons] ?? Heart;
}

export default async function DonarPage() {
  await connection();

  const supabase = await createSupabaseServerClient();

  const [
    settingsResult,
    categoriesResult,
    methodsResult,
    campaignsResult,
  ] = await Promise.all([
    supabase
      .from("donation_settings")
      .select(`
        title,
        description,
        enabled,
        currency,
        support_phone,
        privacy_url
      `)
      .eq("church_id", CHURCH_ID)
      .maybeSingle(),

    supabase
      .from("donation_categories")
      .select("id, name, description, icon")
      .eq("church_id", CHURCH_ID)
      .eq("enabled", true)
      .order("position"),

    supabase
      .from("donation_methods")
      .select(`
        id,
        name,
        description,
        instructions,
        provider,
        icon
      `)
      .eq("church_id", CHURCH_ID)
      .eq("enabled", true)
      .order("position"),

    supabase
      .from("donation_campaigns")
      .select(`
        id,
        title,
        description,
        cover_url,
        goal_amount,
        currency
      `)
      .eq("church_id", CHURCH_ID)
      .eq("status", "published")
      .order("created_at", { ascending: false }),
  ]);

  if (
    settingsResult.error ||
    categoriesResult.error ||
    methodsResult.error ||
    campaignsResult.error
  ) {
    throw new Error(
      "No se pudo cargar la información de donaciones."
    );
  }

  const settings = settingsResult.data;
  const categories = categoriesResult.data ?? [];
  const methods = methodsResult.data ?? [];
  const campaigns = campaignsResult.data ?? [];

  const enabled = settings?.enabled === true;

  const supportPhone =
    settings?.support_phone ?? "+529512091644";

  const privacyUrl =
    settings?.privacy_url ?? "/privacidad";

  return (
    <main className="min-h-screen bg-[#101010] text-white">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center px-6 pb-16 pt-16 sm:pt-20">

        {/* ENCABEZADO */}

        <section className="flex w-full max-w-xl flex-col items-center text-center">

          <h1 className="text-[43px] font-semibold leading-[1.08] tracking-[-0.045em] sm:text-[54px]">
            {!settings?.title ||
            settings.title === "Gracias por tu generosidad" ? (
              <>
                Gracias por tu
                <span className="block font-normal text-[#E7DCC5]">
                  generosidad
                </span>
              </>
            ) : (
              settings.title
            )}
          </h1>

          <p className="mt-8 max-w-md text-[15px] leading-[1.8] text-neutral-300">
            {settings?.description ||
              "Tu aporte sostiene la misión de Monte Sion."}
          </p>

          {enabled && methods.length > 0 ? (
            <Link
              href="#formas-de-donar"
              className="mt-9 flex h-[60px] w-full items-center justify-center gap-3 rounded-[20px] bg-[#857a5d] px-6 text-[15px] font-semibold text-white transition hover:bg-[#AD8545]"
            >
              Formas de donar
              <ArrowRight size={18} />
            </Link>
          ) : (
            <div className="mt-9 flex w-full items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-5 text-sm text-neutral-400">
              <Clock3 size={18} />
              Próximamente estarán disponibles las donaciones.
            </div>
          )}

        </section>

        {/* CATEGORÍAS */}

        {enabled && categories.length > 0 && (
          <section className="mt-16 w-full max-w-xl">

            <h2 className="text-xl font-semibold tracking-tight">
              Destino de tu aportación
            </h2>

            <p className="mt-2 text-sm text-neutral-400">
              Conoce las áreas que puedes apoyar.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">

              {categories.map((category) => {
                const Icon = getIcon(category.icon);

                return (
                  <article
                    key={category.id}
                    className="rounded-2xl border border-white/10 bg-white/[0.025] p-5"
                  >
                    <Icon
                      size={24}
                      strokeWidth={1.5}
                      className="text-[#E7DCC5]"
                    />

                    <h3 className="mt-4 text-sm font-semibold">
                      {category.name}
                    </h3>

                    <p className="mt-2 text-xs leading-relaxed text-neutral-400">
                      {category.description}
                    </p>
                  </article>
                );
              })}

            </div>
          </section>
        )}

        {/* CAMPAÑAS */}

        {enabled && campaigns.length > 0 && (
          <section className="mt-16 w-full max-w-xl">

            <h2 className="text-xl font-semibold tracking-tight">
              Campañas especiales
            </h2>

            <div className="mt-6 space-y-4">

              {campaigns.map((campaign) => (
                <article
                  key={campaign.id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]"
                >
                  {campaign.cover_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={campaign.cover_url}
                      alt=""
                      loading="lazy"
                      className="h-48 w-full object-cover"
                    />
                  )}

                  <div className="p-5">
                    <h3 className="text-lg font-semibold">
                      {campaign.title}
                    </h3>

                    <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                      {campaign.description}
                    </p>

                    {campaign.goal_amount && (
                      <p className="mt-4 text-sm text-[#E7DCC5]">
                        Meta:{" "}
                        {new Intl.NumberFormat("es-MX", {
                          style: "currency",
                          currency: campaign.currency,
                        }).format(
                          Number(campaign.goal_amount)
                        )}
                      </p>
                    )}
                  </div>
                </article>
              ))}

            </div>
          </section>
        )}

        {/* MÉTODOS DE DONACIÓN */}

        {enabled && methods.length > 0 && (
          <section
            id="formas-de-donar"
            className="mt-16 w-full max-w-xl scroll-mt-24"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Formas de donar
            </h2>

            <p className="mt-2 text-sm text-neutral-400">
              Consulta los métodos disponibles.
            </p>

            <div className="mt-6 space-y-3">

              {methods.map((method) => {
                const Icon = getIcon(method.icon);

                return (
                  <details
                    key={method.id}
                    className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]"
                  >
                    <summary className="flex cursor-pointer list-none items-center gap-4 p-5 [&::-webkit-details-marker]:hidden">

                      <Icon
                        size={24}
                        strokeWidth={1.5}
                        className="shrink-0 text-[#E7DCC5]"
                      />

                      <div className="flex-1">
                        <h3 className="text-sm font-semibold">
                          {method.name}
                        </h3>

                        <p className="mt-1 text-xs text-neutral-400">
                          {method.description}
                        </p>
                      </div>

                      <ArrowRight
                        size={17}
                        className="text-neutral-400 transition-transform group-open:rotate-90"
                      />

                    </summary>

                    <div className="border-t border-white/10 p-5">

                      <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-300">
                        {method.instructions ||
                          "Este método todavía está en configuración."}
                      </p>

                    </div>
                  </details>
                );
              })}

            </div>
          </section>
        )}

        {/* PORTAL DEL DONANTE */}

        <section className="mt-12 flex flex-col items-center gap-4 text-center">

          <Link
            href="/conexion"
            className="text-[13px] text-neutral-300 underline decoration-neutral-600 underline-offset-4 transition hover:text-[#E7DCC5]"
          >
            Ya soy donante · Entrar a mi portal →
          </Link>

          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <ShieldCheck size={15} />
            No solicitamos datos de tarjetas en esta página.
          </div>

        </section>

        {/* PIE DE PÁGINA */}

        <footer className="mt-16 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[12px] text-neutral-400">

          <Link
            href={privacyUrl}
            className="underline decoration-neutral-600 underline-offset-4 transition hover:text-white"
          >
            Aviso de privacidad
          </Link>

          <span className="text-neutral-600">·</span>

          <Link
            href={`https://wa.me/${supportPhone.replace(/\D/g, "")}`}
            className="underline decoration-neutral-600 underline-offset-4 transition hover:text-white"
          >
            Soporte: {supportPhone}
          </Link>

        </footer>

      </div>
    </main>
  );
}