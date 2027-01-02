import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  Reply,
  Flag,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Coffee,
  Copy,
  Heart,
  HeartHandshake,
  MessageCircle,
  MessagesSquare,
  Music2,
  Palette,
  Pencil,
  Send,
  SmilePlus,
  Trash2,
  UserPlus,
  Users,
  X,
  Sunrise,
} from "lucide-react";
import MonteSionLogo from "@/components/MonteSionLogo";
import {
  forums,
  rooms,
  reactions,
  communityAuthor,
  profileQuery,
  url,
  type Action,
  type Query,
  type Data,
  type Person,
  type Entry,
  type Message,
  type Forum,
  type Reaction,
  type Topic,
  type Room,
  type Intent,
} from "./model";

export const context = createContext<{
  data: Data;
  busy: boolean;
  go: (q: Query, intent?: Intent) => void;
  navigate: (q: Query) => void;
  participate: (action?: Intent, target?: Query) => boolean;
  intent?: Intent;
  notify: (s: string) => void;
  act: (a: Action, after?: Query) => Promise<boolean>;
}>(null!);
export const keys = <K extends string>(o: Record<K, unknown>) =>
  Object.keys(o) as K[];
export function TopicIcon({ slug }: { slug: Topic }) {
  const Icon = {
    vida: Users,
    biblia: BookOpen,
    musica: Music2,
    oracion: Heart,
    servicio: HeartHandshake,
    general: Coffee,
    jovenes: Sunrise,
    creativos: Palette,
  }[slug];
  return (
    <span className={"ms-icon " + slug}>
      <Icon size={19} />
    </span>
  );
}
export function Spaces({
  room = false,
  full = false,
  current,
}: {
  room?: boolean;
  full?: boolean;
  current?: Topic;
}) {
  const { data, go } = useContext(context);
  const names = room ? rooms : forums;
  return (
    <div className="ms-spaces">
      {(Object.keys(names) as Topic[]).map((slug) => {
        const info = data.spaces?.find((s) => s.slug === slug);
        const [label, desc] = { ...forums, ...rooms }[slug];
        return (
          <button
            key={slug}
            aria-current={current === slug ? "page" : undefined}
            onClick={() => go({ view: room ? "chat" : "feed", topic: slug })}
          >
            <TopicIcon slug={slug} />
            <span className="ms-grow">
              <b>{label}</b>
              {(full || room) && (
                <small>{room && info?.last ? info.last : desc}</small>
              )}
            </span>
            {!room && <small>{info?.total ?? 0}</small>}
            {room ? <ArrowUpRight size={16} /> : <ChevronRight size={15} />}
          </button>
        );
      })}
    </div>
  );
}
const forumPrompts: Record<Forum, string> = {
  vida: "Preséntate y cuéntanos qué te gusta hacer en tu tiempo libre.",
  biblia:
    "Comparte un pasaje que te haya inspirado o una pregunta sobre la Biblia.",
  musica: "¿Qué alabanza te gustaría compartir con la comunidad?",
  oracion: "Comparte una petición de oración o un motivo de gratitud.",
  servicio: "Propón una forma de ayudar a nuestra comunidad.",
};

export function EmptyForum({
  topic,
  start,
}: {
  topic?: Forum;
  start: () => void;
}) {
  const { data } = useContext(context);
  return (
    <div className="ms-panel ms-empty">
      <TopicIcon slug={topic ?? "vida"} />
      <h3>Aún no hay publicaciones</h3>
      {!data.restricted && (
        <>
          <p>{forumPrompts[topic ?? "vida"]}</p>
          <button className="ms-primary" onClick={start}>
            Iniciar conversación
          </button>
        </>
      )}
    </div>
  );
}
export function Avatar({ person }: { person: Person | null }) {
  return person ? (
    <span className="ms-avatar" aria-hidden="true">
      {person.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => Array.from(w)[0])
        .join("")
        .toUpperCase()}
    </span>
  ) : (
    <span className="ms-avatar ms-brand" aria-hidden="true">
      <MonteSionLogo size={46} />
    </span>
  );
}
function Author({
  person,
  children,
}: {
  person: Person | null;
  children?: ReactNode;
}) {
  const { go } = useContext(context);
  const target = profileQuery(person);
  const name = person?.name ?? communityAuthor.name;
  return (
    <a
      className={children ? "ms-author" : "ms-name"}
      href={url(target)}
      aria-label={`Ver perfil de ${name}`}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        go(target);
      }}
    >
      {children ? (
        <>
          <Avatar person={person} />
          <span className="ms-grow">
            <b>{name}</b>
            {children}
          </span>
        </>
      ) : (
        name
      )}
    </a>
  );
}
export function Stamp({ date }: { date: string }) {
  const label = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Mexico_City",
  }).format(new Date(date));
  return (
    <time dateTime={date} title="Hora de Oaxaca" suppressHydrationWarning>
      {label}
    </time>
  );
}
function Picker({ entry: e }: { entry: Entry }) {
  const { act, busy, data, participate, intent } = useContext(context);
  const suggested = intent?.startsWith(`react-${e.id}-`)
    ? intent.split("-")[2]
    : undefined;
  const [open, setOpen] = useState(!!suggested);
  const [optimistic, setOptimistic] = useState<Reaction | null | undefined>();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function close(ev: PointerEvent) {
      if (!box.current?.contains(ev.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const mine = optimistic === undefined ? e.mine : optimistic;
  const counts = { ...e.counts };
  if (mine !== e.mine) {
    if (e.mine) counts[e.mine] = (counts[e.mine] ?? 1) - 1;
    if (mine) counts[mine] = (counts[mine] ?? 0) + 1;
  }
  const sorted = keys(reactions)
    .filter((k) => counts[k])
    .sort((a, b) => counts[b]! - counts[a]!);
  const total = sorted.reduce((n, k) => n + counts[k]!, 0);
  async function pick(k: Reaction) {
    if (busy) return;
    setOpen(false);
    if (!participate(`react-${e.id}-${k}`)) {
      if (!data.verified) box.current?.querySelector("button")?.focus();
      return;
    }
    const emoji = mine === k ? null : k;
    setOptimistic(emoji);
    try {
      await act({ op: "react", id: e.id, emoji });
    } finally {
      setOptimistic(undefined);
    }
  }
  const detail = sorted
    .map((k) => reactions[k][1] + " · " + counts[k])
    .join(", ");
  return (
    <div
      ref={box}
      className="ms-picker"
      onKeyDown={(ev) => {
        if (ev.key === "Escape") setOpen(false);
      }}
      onBlur={(ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget)) setOpen(false);
      }}
    >
      {!data.restricted ? (
        <button
          className={mine ? "ms-active" : ""}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          title={detail || "Reaccionar"}
        >
          {mine ? reactions[mine][0] : <SmilePlus size={19} />}
          <span>{mine ? reactions[mine][1] : "Reaccionar"}</span>
          {total > 0 && <b>{total}</b>}
        </button>
      ) : (
        <span className="ms-passive" title={detail}>
          <Heart size={17} />
          {total}
        </span>
      )}
      {open && !data.restricted && (
        <div className="ms-tray" role="group" aria-label="Reacciones">
          {keys(reactions).map((k) => {
            const [icon, label] = reactions[k],
              title = mine === k ? "Quitar reacción" : label;
            return (
              <button
                key={k}
                autoFocus={suggested === k}
                disabled={busy}
                title={title}
                aria-label={title}
                aria-pressed={mine === k}
                onClick={() => pick(k)}
              >
                <span>{icon}</span>
                {total > 0 && <small>{counts[k] || "–"}</small>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
export function DeleteButton({
  action,
  children,
  after,
}: {
  action: Action;
  children?: ReactNode;
  after?: Query;
}) {
  const [confirm, set] = useState(false);
  const { act, busy } = useContext(context);
  return confirm ? (
    <span className="ms-actions">
      <button
        disabled={busy}
        className="ms-danger"
        onClick={async () => {
          await act(action, after);
          set(false);
        }}
      >
        ¿Eliminar{children}?
      </button>
      <button aria-label="Cancelar eliminación" onClick={() => set(false)}>
        <X size={16} />
      </button>
    </span>
  ) : (
    <button aria-label="Eliminar" onClick={() => set(true)}>
      <Trash2 size={16} />
    </button>
  );
}
export function Editor({
  entry,
  topic,
  after,
  close,
}: {
  entry?: Entry;
  topic?: Forum;
  after?: Query;
  close: () => void;
}) {
  const { act, busy } = useContext(context);
  const comment = entry && !entry.title;
  return (
    <form
      className="ms-form"
      onSubmit={async (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget),
          title = String(fd.get("title") || "").trim(),
          body = String(fd.get("body")).trim();
        if (!body || (!comment && !title)) return;
        const forum = fd.get("topic") as Forum;
        if (
          await act(
            entry
              ? { op: "edit", id: entry.id, title, body }
              : { op: "post", title, body, topic: forum },
            entry
              ? undefined
              : (after ?? { view: "feed", topic: topic ? forum : undefined }),
          )
        )
          close();
      }}
    >
      <div className="ms-row">
        <h3>{entry ? "Editar" : "Nueva publicación"}</h3>
        <button type="button" aria-label="Cerrar editor" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {!entry && (
        <select aria-label="Foro" name="topic" defaultValue={topic || "vida"}>
          {keys(forums).map((k) => (
            <option key={k} value={k}>
              {forums[k][0]}
            </option>
          ))}
        </select>
      )}
      {!comment && (
        <input
          required
          autoFocus
          maxLength={150}
          name="title"
          aria-label="Título"
          defaultValue={entry?.title || ""}
          placeholder="Título de la conversación"
        />
      )}
      <textarea
        name="body"
        aria-label="Contenido"
        required
        maxLength={4000}
        rows={4}
        defaultValue={entry?.body}
        placeholder="¿Qué quieres compartir?"
      />
      <div className="ms-row">
        <small>Visible para todos. Evita compartir datos personales.</small>
        <button className="ms-primary" disabled={busy}>
          {entry ? "Guardar" : "Publicar"}
        </button>
      </div>
    </form>
  );
}
export function Card({
  entry: e,
  detail = false,
  reply,
  comment,
}: {
  entry: Entry;
  detail?: boolean;
  reply?: (e: Entry) => void;
  comment?: () => void;
}) {
  const { go, act, busy, data, notify, participate, intent } =
    useContext(context);
  const [edit, setEdit] = useState(false);
  const thread: Query = { view: "thread", post: e.id };
  const own = e.author?.relation === "self";
  async function copy() {
    const link = location.origin + url(thread);
    try {
      await navigator.clipboard.writeText(link);
      notify("Enlace copiado");
    } catch {
      go(thread);
      notify("Puedes copiar la dirección de esta página.");
    }
  }
  return (
    <article className={"ms-panel ms-card" + (!e.title ? " ms-comment" : "")}>
      <div className="ms-byline">
        <Author person={e.author}>
          <small>
            <Stamp date={e.created} />
            {e.edited ? " · editado" : ""}
          </small>
        </Author>
        {e.forum && (
          <button
            className={"ms-tag " + e.forum}
            onClick={() => go({ view: "feed", topic: e.forum! })}
          >
            {forums[e.forum][0]}
          </button>
        )}
      </div>
      {edit ? (
        <Editor entry={e} close={() => setEdit(false)} />
      ) : (
        <>
          {e.title && (
            <h3>
              {detail ? (
                e.title
              ) : (
                <button onClick={() => go(thread)}>{e.title}</button>
              )}
            </h3>
          )}
          {e.reply && (
            <blockquote>
              <b>{e.reply.name}</b> · {e.reply.body}
            </blockquote>
          )}
          <p className={detail ? "" : "ms-clamp"}>{e.body}</p>
          {!detail && e.comments > 0 && (
            <button className="ms-discussion" onClick={() => go(thread)}>
              {e.comments === 1
                ? "Ver 1 comentario"
                : `Ver los ${e.comments} comentarios`}
            </button>
          )}
          <div
            className={own && e.title ? "ms-footer ms-own-post" : "ms-footer"}
          >
            <Picker entry={e} />
            {!data.restricted &&
              (e.title ? (
                <button
                  title="Comentar"
                  onClick={() => {
                    if (!participate("comment", thread)) return;
                    if (comment) comment();
                    else go(thread, "comment");
                  }}
                >
                  <MessageCircle size={18} />
                  <span>Comentar</span>
                </button>
              ) : (
                reply && (
                  <button
                    onClick={() => {
                      if (participate(`comment-${e.id}`)) reply(e);
                    }}
                  >
                    <MessageCircle size={16} />
                    Responder
                  </button>
                )
              ))}
            <span className="ms-spacer" />
            {own && (
              <>
                <button aria-label="Editar" onClick={() => setEdit(true)}>
                  <Pencil size={16} />
                </button>
                <DeleteButton
                  action={{ op: "delete", id: e.id }}
                  after={detail && e.title ? { view: "feed" } : undefined}
                >
                  {e.title ? " publicación" : ""}
                </DeleteButton>
              </>
            )}
            {e.title && !data.restricted && (
              <button
                autoFocus={intent === `save-${e.id}`}
                aria-label={
                  e.saved ? "Quitar de guardados" : "Guardar publicación"
                }
                aria-pressed={e.saved}
                disabled={busy}
                onClick={() => {
                  if (participate(`save-${e.id}`))
                    void act({ op: "save", id: e.id, value: !e.saved });
                }}
              >
                <Bookmark size={17} fill={e.saved ? "currentColor" : "none"} />
              </button>
            )}
            {e.title && (
              <button aria-label="Copiar enlace" onClick={copy}>
                <Copy size={16} />
              </button>
            )}
          </div>
        </>
      )}
    </article>
  );
}
export function Thread({ post }: { post: Entry }) {
  const { data, act, busy, participate, intent } = useContext(context);
  const resume = intent?.startsWith("comment");
  const [replyId, set] = useState(resume ? intent?.split("-")[1] : undefined);
  const reply = (data.items as Entry[]).find((m) => m.id === replyId);
  const input = useRef<HTMLTextAreaElement>(null);
  function replyTo(e: Entry) {
    set(e.id);
    input.current?.focus();
  }
  return (
    <>
      <Card
        entry={post}
        detail
        comment={() => {
          set(undefined);
          input.current?.focus();
        }}
      />
      <h2 className="ms-comments">
        Comentarios <small>{post.comments}</small>
      </h2>
      {!data.restricted && !data.me && (
        <button className="ms-prompt" onClick={() => participate("comment")}>
          <Avatar person={null} />
          <span>Escribe un comentario…</span>
          <Send size={17} />
        </button>
      )}
      {data.me && !data.restricted && (
        <form
          className="ms-panel ms-form"
          onSubmit={async (ev) => {
            ev.preventDefault();
            const body = input.current!.value.trim();
            if (
              body &&
              (await act(
                { op: "comment", id: post.id, body, parent: reply?.id },
                { view: "thread", post: post.id },
              ))
            ) {
              if (input.current) input.current.value = "";
              set(undefined);
            }
          }}
        >
          {reply && (
            <div className="ms-row">
              <small>
                En respuesta a {reply.author?.name} · {reply.body.slice(0, 65)}
              </small>
              <button
                type="button"
                aria-label="Cancelar respuesta"
                onClick={() => set(undefined)}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <div className="ms-send">
            <textarea
              ref={input}
              autoFocus={resume}
              required
              aria-label="Comentario"
              rows={2}
              maxLength={4000}
              placeholder="Escribe un comentario público…"
              disabled={busy}
            />
            <button
              className="ms-primary"
              disabled={busy}
              aria-label="Enviar comentario"
            >
              <Send size={17} />
            </button>
          </div>
        </form>
      )}
      {!post.comments && (
        <small>
          Aún no hay comentarios.
          {!data.restricted && " Puedes iniciar la conversación."}
        </small>
      )}
      {(data.items as Entry[]).map((e) => (
        <Card entry={e} key={e.id} detail reply={replyTo} />
      ))}
    </>
  );
}
export const relationship = {
  self: "Tú",
  none: "Miembro",
  sent: "Solicitud enviada",
  received: "Quiere ser tu amigo",
  friend: "Amigos",
};

export function FriendActions({ person }: { person: Person }) {
  const { data, act, navigate, busy, participate } = useContext(context);
  const { id: peer, relation } = person;
  if (data.restricted || relation === "self" || peer === communityAuthor.id)
    return null;
  if (relation === "none")
    return (
      <button
        className="ms-soft"
        disabled={busy}
        onClick={() => {
          if (participate()) void act({ op: "request", peer });
        }}
      >
        <UserPlus size={16} />
        Agregar
      </button>
    );
  if (relation === "friend")
    return (
      <>
        <button
          className="ms-primary"
          onClick={() => navigate({ view: "dm", peer })}
        >
          <MessagesSquare size={16} />
          Mensaje
        </button>
        <Remove peer={peer} />
      </>
    );
  return (
    <>
      {relation === "received" && (
        <button
          className="ms-primary"
          disabled={busy}
          onClick={() => act({ op: "accept", peer })}
        >
          <Check size={16} />
          Aceptar
        </button>
      )}
      <button disabled={busy} onClick={() => act({ op: "remove", peer })}>
        {relation === "sent" ? "Cancelar" : "Rechazar"}
      </button>
    </>
  );
}

export function People() {
  const { data } = useContext(context);
  return (
    <div className="ms-panel ms-people">
      {(data.items as Person[]).map((person) => (
        <div key={person.id} className="ms-row">
          <Author person={person}>
            <small>{relationship[person.relation]}</small>
          </Author>
          <div className="ms-actions">
            <FriendActions person={person} />
          </div>
        </div>
      ))}
    </div>
  );
}
function Remove({ peer }: { peer: string }) {
  const { act, busy } = useContext(context);
  const [confirm, set] = useState(false);
  return confirm ? (
    <>
      <button
        className="ms-danger"
        disabled={busy}
        onClick={() => act({ op: "remove", peer })}
      >
        Confirmar eliminación
      </button>
      <button aria-label="Cancelar" onClick={() => set(false)}>
        <X size={16} />
      </button>
    </>
  ) : (
    <button onClick={() => set(true)}>Quitar</button>
  );
}
export function Chat({ query }: { query: Query }) {
  const { data, act, busy, participate, intent } = useContext(context);
  const viewport = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  const [unseen, set] = useState(false);
  const resume = intent?.startsWith("chat");
  const [parent, setParent] = useState(
    resume ? intent?.split("-")[1] : undefined,
  );
  const [report, setReport] = useState<string>();
  const fieldRef = useRef<HTMLInputElement>(null);
  const messages = (data.items as Message[]).slice().reverse();
  const quoted = messages.find((m) => m.id === parent);
  const tail = messages.at(-1)?.id;
  const peer = data.peer;
  function end() {
    const el = viewport.current;
    if (el) el.scrollTop = el.scrollHeight;
    follow.current = true;
    set(false);
  }
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (follow.current) end();
      else set(true);
    });
    return () => cancelAnimationFrame(id);
  }, [tail]);
  return (
    <section className="ms-panel ms-chat">
      <div className="ms-byline">
        {peer ? (
          <Author person={peer}>
            <small>Conversación privada entre amigos</small>
          </Author>
        ) : (
          <>
            <TopicIcon slug={query.topic!} />
            <div>
              <h3>{rooms[query.topic as Room][0]}</h3>
              <small>Sala pública · Cualquier persona puede leerla</small>
            </div>
          </>
        )}
      </div>
      <div
        className="ms-scroll"
        role="log"
        aria-label="Mensajes"
        ref={viewport}
        onScroll={(ev) => {
          const t = ev.currentTarget;
          follow.current = t.scrollHeight - t.scrollTop - t.clientHeight < 55;
          if (follow.current) set(false);
        }}
      >
        {!messages.length && (
          <div className="ms-empty">
            <span className="ms-icon">
              <MessagesSquare size={22} />
            </span>
            <h3>Aún no hay mensajes</h3>
            {!data.restricted && !query.offset && (
              <p>
                {peer
                  ? "Envía un saludo para empezar la conversación."
                  : "Saluda a la comunidad y cuéntanos cómo va tu día."}
              </p>
            )}
          </div>
        )}
        {messages.map((m) => {
          const mine = m.author.relation === "self";
          return (
            <div className={"ms-bubble" + (mine ? " ms-own" : "")} key={m.id}>
              {!mine && <Author person={m.author} />}
              {m.reply && (
                <blockquote>
                  {m.reply.name} · {m.reply.body}
                </blockquote>
              )}
              <p>{m.body}</p>
              <small>
                <Stamp date={m.created} />
                {!data.restricted && !query.offset && (
                  <button
                    title="Responder"
                    aria-label="Responder mensaje"
                    onClick={() => {
                      if (!participate(`chat-${m.id}`)) return;
                      setParent(m.id);
                      fieldRef.current?.focus();
                    }}
                  >
                    <Reply size={15} />
                  </button>
                )}
                {!mine && peer && (
                  <button
                    aria-label="Reportar mensaje"
                    title="Reportar mensaje"
                    onClick={() => setReport(m.id)}
                  >
                    <Flag size={14} />
                  </button>
                )}
                {mine && <DeleteButton action={{ op: "unsend", id: m.id }} />}
              </small>
            </div>
          );
        })}
      </div>
      {report && messages.some((m) => m.id === report) && (
        <div className="ms-form">
          <p>
            Al reportar, el equipo de moderación podrá revisar este mensaje y
            sus respuestas.
          </p>
          <div className="ms-actions">
            <button
              className="ms-soft"
              onClick={async () => {
                if (await act({ op: "report", id: report }))
                  setReport(undefined);
              }}
            >
              Enviar reporte
            </button>
            <button onClick={() => setReport(undefined)}>Cancelar</button>
          </div>
        </div>
      )}
      {quoted && (
        <div className="ms-row">
          <small>
            En respuesta a {quoted.author.name} · {quoted.body.slice(0, 70)}
          </small>
          <button
            aria-label="Cancelar respuesta"
            onClick={() => setParent(undefined)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {unseen && (
        <button onClick={end} className="ms-soft">
          Ir al último mensaje ↓
        </button>
      )}
      {!data.me && !data.restricted && !query.offset && (
        <button className="ms-prompt" onClick={() => participate("chat")}>
          <span>Escribe un mensaje…</span>
          <Send size={18} />
        </button>
      )}
      {data.me && !data.restricted && !query.offset && (
        <form
          className="ms-send"
          onSubmit={async (ev) => {
            ev.preventDefault();
            const field = ev.currentTarget.elements.namedItem(
                "message",
              ) as HTMLInputElement,
              body = field.value.trim();
            if (
              body &&
              (await act(
                peer
                  ? { op: "dm", parent: quoted?.id, peer: peer.id, body }
                  : {
                      op: "chat",
                      parent: quoted?.id,
                      topic: query.topic as Room,
                      body,
                    },
              ))
            ) {
              setParent(undefined);
              field.value = "";
              end();
              field.focus();
            }
          }}
        >
          <input
            autoComplete="off"
            autoFocus={resume}
            ref={fieldRef}
            name="message"
            required
            maxLength={1500}
            readOnly={busy}
            aria-label="Mensaje"
            placeholder={peer ? "Mensaje privado…" : "Mensaje público…"}
          />
          <button
            disabled={busy}
            className="ms-primary"
            aria-label="Enviar mensaje"
          >
            <Send size={18} />
          </button>
        </form>
      )}
    </section>
  );
}
