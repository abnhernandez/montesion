"use client";
import { useState } from "react";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import BiometricConfirmButton from "@/components/biometric-confirm-button";
import {
  listModeration,
  readBranch,
  beginModeration,
  finishModeration,
} from "./actions";
import type { Tree, Query, List, Target, Tab, Decision } from "./types";

const tabs = {
  content: "Contenido",
  reports: "Reportes privados",
  members: "Faltas por usuario",
  audit: "Auditoría",
};
const date = (s: string) =>
  new Date(s).toLocaleString("es-MX", { timeZone: "America/Mexico_City" });
export default function Panel({ initial }: { initial: List }) {
  const [query, setQuery] = useState<Query>({ view: "content" });
  const [data, set] = useState<List | null>(initial);
  const [tree, show] = useState<Tree | null>(null);
  const [busy, wait] = useState(false),
    [status, note] = useState("");
  async function load(q: Query, message = "") {
    wait(true);
    show(null);
    setQuery(q);
    note(message);
    try {
      set(await listModeration(q));
    } catch {
      set(null);
    } finally {
      wait(false);
    }
  }
  async function open(row: Target) {
    wait(true);
    note("");
    try {
      const t = await readBranch({ kind: row.kind, id: row.id });
      if (t) {
        show(t);
        window.scrollTo(0, 0);
      } else note("El contenido cambió o ya no tienes acceso.");
    } catch {
      note("No fue posible cargar el contenido.");
    } finally {
      wait(false);
    }
  }
  const offset = query.offset || 0;
  return (
    <main className="msc">
      <div className="ms-wrap ms-main ms-mod ms-column">
        <div className="ms-row">
          <h2>
            <ShieldCheck size={21} /> Moderación
          </h2>
          <a href="/comunidad">Comunidad</a>
        </div>
        {status && <p role="status">{status}</p>}
        {tree ? (
          <>
            <button className="ms-soft" onClick={() => show(null)}>
              <ArrowLeft size={16} />
              Volver sin cambios
            </button>
            <Review
              tree={tree}
              done={() =>
                load(
                  { ...query, offset: 0 },
                  "Eliminación registrada en auditoría.",
                )
              }
            />
          </>
        ) : (
          <>
            <nav className="ms-actions">
              {(Object.keys(tabs) as Tab[]).map((view) => (
                <button
                  key={view}
                  disabled={busy}
                  className={query.view === view ? "ms-primary" : "ms-soft"}
                  onClick={() => load({ view })}
                >
                  {tabs[view]}
                </button>
              ))}
            </nav>
            <form
              key={query.view}
              className="ms-search"
              onSubmit={(ev) => {
                ev.preventDefault();
                void load({
                  view: query.view,
                  q: String(new FormData(ev.currentTarget).get("q")),
                });
              }}
            >
              <input
                name="q"
                aria-label="Buscar"
                maxLength={80}
                defaultValue={query.q}
                placeholder="Buscar por nombre o contenido"
              />
              <button className="ms-primary" disabled={busy}>
                Buscar
              </button>
            </form>
            {query.view === "members" && (
              <small>
                Faltas graves acumuladas · 1 aviso · 2 suspensión de 24 h · 3 de
                7 días · 4 de 30 días · 5 expulsión
              </small>
            )}
            {busy ? (
              <p>Cargando…</p>
            ) : !data ? (
              <p>Verifica tus sesiones e inténtalo de nuevo.</p>
            ) : !data.rows.length ? (
              <p>Sin resultados.</p>
            ) : (
              data.rows.map((r) =>
                "body" in r ? (
                  <article className="ms-panel" key={r.kind + r.id}>
                    <div className="ms-row">
                      <b>{r.name}</b>
                      <small>
                        {r.place} · {date(r.created)}
                      </small>
                    </div>
                    <p className="ms-clamp">{r.body}</p>
                    <div className="ms-row">
                      <small>Faltas graves · {r.strikes}</small>
                      <button className="ms-soft" onClick={() => open(r)}>
                        Revisar
                      </button>
                    </div>
                  </article>
                ) : "operation_id" in r ? (
                  <article className="ms-panel" key={r.operation_id}>
                    <b>
                      {r.alias} · {r.penalty}
                    </b>
                    <p>{r.reason}</p>
                    <small>
                      {date(r.created)} · {r.total} elementos · {r.strikes}{" "}
                      faltas graves acumuladas
                    </small>
                    <details>
                      <summary>Detalle de auditoría</summary>
                      <small>
                        Admin {r.admin_id} · Operación {r.operation_id} ·{" "}
                        {r.kind} #{r.target} · IDs {r.deleted_ids.join(", ")}
                      </small>
                    </details>
                  </article>
                ) : (
                  <div className="ms-panel ms-row" key={r.id}>
                    <b>
                      {r.alias} · {r.strikes}
                    </b>
                    <small>
                      {r.expelled
                        ? "Expulsión permanente"
                        : r.blocked_until
                          ? "Suspendido hasta " + date(r.blocked_until)
                          : "Sin suspensión activa"}
                    </small>
                  </div>
                ),
              )
            )}
            <div className="ms-row">
              <button
                disabled={busy || !offset}
                onClick={() => load({ ...query, offset: offset - 30 })}
              >
                Anterior
              </button>
              <button
                disabled={busy || !data?.more}
                onClick={() => load({ ...query, offset: offset + 30 })}
              >
                Siguiente
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
function Review({ tree, done }: { tree: Tree; done: () => void }) {
  const [root, ...children] = tree.rows;
  const [scope, choose] = useState<Decision["scope"]>("one");
  const [selected, select] = useState<string[]>([]);
  const [reason, type] = useState(""),
    [serious, mark] = useState(false);
  const decision: Decision = {
    id: root.id,
    kind: root.kind,
    version: tree.version,
    scope,
    selected,
    reason,
    serious,
  };
  return (
    <section className="ms-panel ms-column">
      <h3>
        {root.name} · {root.place}
      </h3>
      <p>{root.body}</p>
      <label>
        Motivo del aviso privado
        <textarea
          value={reason}
          onChange={(e) => type(e.target.value)}
          placeholder="Explica la norma infringida sin incluir datos privados"
          maxLength={500}
          rows={3}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={serious}
          onChange={(e) => mark(e.target.checked)}
        />{" "}
        Registrar una falta grave a {root.name}
      </label>
      <strong>
        {serious
          ? "Falta " + (root.strikes + 1) + " · " + root.next
          : "Eliminar sin aumentar el contador"}
      </strong>
      {!!children.length && (
        <>
          <label>
            Alcance de la eliminación
            <select
              value={scope}
              onChange={(e) => choose(e.target.value as Decision["scope"])}
            >
              <option value="one">Solo este mensaje</option>
              <option value="all">
                Este y todas sus respuestas ({children.length})
              </option>
              <option value="some">Este y las respuestas que seleccione</option>
            </select>
          </label>
          <small>
            Los demás autores no recibirán faltas. Las respuestas conservadas
            perderán cualquier cita del mensaje retirado.
          </small>
          <div className="ms-branches">
            {children.map((r) => (
              <label
                key={r.id}
                style={{ marginLeft: Math.min(r.depth - 1, 4) * 12 }}
              >
                <input
                  type="checkbox"
                  disabled={scope !== "some"}
                  checked={
                    scope === "all" ||
                    (scope === "some" && selected.includes(r.id))
                  }
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, r.id]
                        : selected.filter((id) => id !== r.id),
                    )
                  }
                />
                <b>{r.name}</b> · {r.body}
              </label>
            ))}
          </div>
        </>
      )}
      <div className="ms-confirm">
        <BiometricConfirmButton
          key={JSON.stringify(decision)}
          label="Revisar eliminación"
          disabled={
            reason.trim().length < 5 || (scope === "some" && !selected.length)
          }
          prepare={() => beginModeration(decision)}
          finish={finishModeration}
          onSuccess={done}
        />
      </div>
    </section>
  );
}
