import { Suspense } from "react";
import { connection } from "next/server";
import { readCommunity } from "./actions";
import { parseIntent, parseView } from "./model";
import Community from "./Community";
import "./community.css";

export const metadata = {
  title: "Comunidad | Monte Sion Atzompa",
  description:
    "Explora los foros y las salas de conversación de Monte Sion Atzompa.",
};
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
async function Content({ searchParams }: Props) {
  // La consulta depende de la sesión y se ejecuta solo al recibir la petición.
  await connection();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    if (typeof value === "string") params.set(key, value);
  const query = parseView(params);
  return (
    <Community
      key={params.toString()}
      initialQuery={query}
      initialIntent={parseIntent(params.get("continuar"))}
      initialData={await readCommunity(query)}
    />
  );
}
export default function Page(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="msc">
          <div className="ms-state" role="status">
            Cargando comunidad…
          </div>
        </main>
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
