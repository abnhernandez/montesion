import { Suspense } from "react";
import { notFound } from "next/navigation";
import { listModeration } from "./actions";
import Panel from "./Panel";
import "../community.css";
export const metadata = {
  title: "Moderación · Monte Sion",
  robots: { index: false, follow: false },
};
async function Private() {
  const initial = await listModeration({ view: "content" });
  if (!initial) notFound();
  return <Panel initial={initial} />;
}
export default function Page() {
  return (
    <Suspense
      fallback={
        <main className="msc">
          <div className="ms-state">Verificando acceso…</div>
        </main>
      }
    >
      <Private />
    </Suspense>
  );
}
