"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronRight,
  LayoutGrid,
  MessagesSquare,
  MessageCircle,
  Plus,
  Search,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { readCommunity, writeCommunity } from "./actions";
import {
  home,
  forums,
  pageSize as sizeFor,
  parseView,
  profileQuery,
  url,
  type Query,
  type Data,
  type Entry,
  type Action,
  type Forum,
  type Intent,
} from "./model";
import { AccessDialog, accessUrl, type Access } from "./access";
import { CommunityPhoto } from "./landscape";
import MemberProfile from "./MemberProfile";
import {
  Stamp,
  Avatar,
  Card,
  Chat,
  context,
  Editor,
  EmptyForum,
  People,
  Spaces,
  Thread,
} from "./parts";

export default function Community({
  initialData,
  initialQuery,
  initialIntent,
}: {
  initialData: Data | null;
  initialQuery: Query;
  initialIntent?: Intent;
}) {
  const [data, setData] = useState(initialData),
    [query, setQuery] = useState(initialQuery);
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false);
  const [error, setError] = useState(false),
    [toast, setToast] = useState("");
  const [search, setSearch] = useState(false),
    [compose, setCompose] = useState(initialIntent === "post");
  const [access, setAccess] = useState<Access>();
  const [intent, setIntent] = useState(initialIntent);
  const positions = useRef(new Map<string, number>());
  const cover = useRef<HTMLElement>(null);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const restore = useRef<number | "profile" | "sections" | undefined>(
    undefined,
  );
  const version = useRef(0),
    lock = useRef(false),
    reading = useRef(false);
  const { view, topic, offset = 0, filter } = query;
  const isFeed = view === "feed",
    isProfile = view === "profile",
    isPeople = view === "members" || view === "friends",
    isChat = view === "chat" || view === "dm";
  const landing = isFeed && !topic && !filter && !query.q;
  const hasSession = !!(data?.verified || data?.pending || data?.restricted);
  const searchInHeader = hasSession && landing;
  const pageSize = sizeFor(view);
  const login = accessUrl(
    { query, intent },
    data?.pending ? "verify" : "login",
  );
  const register = accessUrl({ query, intent }, "register");

  const load = useCallback(
    async (
      q: Query,
      clear = false,
      resume?: Intent,
      scrollTop: number | "sections" = 0,
    ) => {
      const seq = ++version.current;
      reading.current = true;
      if (clear) setLoading(true);
      let response: Data | null = null;
      try {
        response = await readCommunity(q);
      } catch {
        /* Error recuperable de red */
      }
      if (seq !== version.current) return;
      reading.current = false;
      setLoading(false);
      setError(!response);
      if (clear) {
        setQuery(q);
        setIntent(resume);
        setCompose(resume === "post");
        setSearch(false);
        restore.current =
          response?.verified && !response.me
            ? "profile"
            : resume
              ? undefined
              : scrollTop;
      }
      // Un error temporal no debe destruir el borrador de una publicación.
      if (
        response ||
        clear ||
        ["dm", "rooms", "members", "friends"].includes(q.view) ||
        q.filter
      )
        setData(response);
      else setToast("Conexión interrumpida. Reintentando…");
    },
    [],
  );
  const go = useCallback(
    (q: Query, resume?: Intent, push = true) => {
      const here = location.pathname + location.search;
      if (push && here !== url(q)) {
        positions.current.set(here, window.scrollY);
        history.pushState({ fromCommunity: true }, "", url(q));
      }
      setAccess(undefined);
      void load(
        q,
        true,
        resume,
        push ? "sections" : positions.current.get(here),
      );
    },
    [load],
  );
  useLayoutEffect(() => {
    if (loading || restore.current === undefined) return;
    // Al cambiar de sección, muestra el contenido sin repetir la portada.
    if (restore.current === "profile") {
      document.getElementById("ms-continue")?.focus();
    } else {
      const top =
        restore.current === "sections"
          ? (cover.current?.offsetHeight ?? 0)
          : restore.current;
      window.scrollTo({ top, behavior: "instant" });
    }
    restore.current = undefined;
  }, [query, loading]);
  useEffect(() => {
    if (data?.me && new URLSearchParams(location.search).has("continuar"))
      history.replaceState(null, "", url(query));
  }, [data?.me, query]);
  useEffect(() => {
    function back() {
      if (location.pathname !== "/comunidad") return;
      go(parseView(new URLSearchParams(location.search)), undefined, false);
    }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [go]);
  useEffect(() => {
    function refresh() {
      if (!document.hidden && !lock.current && !reading.current)
        void load(query);
    }
    const timer = setInterval(
      refresh,
      isChat && !offset
        ? 4000
        : view === "thread" || view === "rooms" || isPeople
          ? 15000
          : 60000,
    );
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [load, query, isChat, offset, view, isPeople]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Los visitantes pueden explorar. Solo el servidor autoriza escrituras.
  function participate(action?: Intent, target = query) {
    if (!data || data.restricted || loading) return false;
    if (!data.verified) {
      setAccess({ query: target, intent: action });
      return false;
    }
    if (!data.me) {
      if (url(target) !== url(query)) go(target, action);
      else {
        setIntent(action);
        setCompose(action === "post");
        document.getElementById("ms-continue")?.focus();
      }
      return false;
    }
    return true;
  }

  function navigate(q: Query) {
    if (
      (q.filter ||
        q.view === "friends" ||
        q.view === "members" ||
        q.view === "dm") &&
      !participate(undefined, q)
    )
      return;
    go(q);
  }

  async function act(a: Action, after?: Query) {
    if (lock.current || loading || !data?.verified || data.restricted)
      return false;
    if (!data.me && a.op !== "profile") {
      document.getElementById("ms-continue")?.focus();
      return false;
    }
    lock.current = true;
    setBusy(true);
    const seq = ++version.current;
    reading.current = false;
    try {
      const r = await writeCommunity(a, data.viewer ?? data.me?.id ?? null);
      if (seq !== version.current) return false;
      if (r.error) {
        setToast(r.error);
        if (r.expired) await load(query, true);
        return false;
      }
      if (after && url(after) !== url(query)) go(after);
      else {
        if (after) setQuery(after);
        await load(after ?? query);
      }
      if (a.op === "report") setToast("Reporte enviado a moderación");
      if (a.op === "request") setToast("Solicitud enviada");
      if (a.op === "accept") setToast("Ya pueden enviarse mensajes privados");
      return true;
    } catch {
      setToast("No se pudo confirmar el cambio. Comprueba tu conexión.");
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function nav(
    label: string,
    icon: ReactNode,
    q: Query,
    selected: boolean,
    count = 0,
  ) {
    return (
      <button
        aria-current={selected ? "page" : undefined}
        onClick={() => navigate(q)}
      >
        {icon}
        {label}
        {count > 0 && <i>{count}</i>}
      </button>
    );
  }
  const title = filter
    ? "Guardados"
    : topic && isFeed
      ? forums[topic as Forum][0]
      : {
          feed: query.q ? "Resultados" : "Publicaciones",
          forums: "Foros",
          rooms: "Chats públicos",
          chat: "Sala",
          dm: "Mensaje privado",
          friends: "Amigos",
          members: "Personas",
          profile: "Perfil",
          thread: "Conversación",
        }[view];
  const backTo: Query =
    view === "dm"
      ? { view: "friends" }
      : view === "chat"
        ? { view: "rooms" }
        : topic && isFeed
          ? { view: "forums" }
          : view === "thread" && data?.post?.forum
            ? { view: "feed", topic: data.post.forum }
            : home;
  function toggleComposer() {
    if (participate("post")) setCompose(!compose);
  }
  function back() {
    if (history.state?.fromCommunity) history.back();
    else go(backTo);
  }
  const searchButton = (
    <button
      ref={searchToggle}
      aria-label={search ? "Cerrar búsqueda" : "Buscar"}
      aria-expanded={search}
      className="ms-round"
      onClick={() => setSearch(!search)}
    >
      {search ? <X size={20} /> : <Search size={20} />}
      <span>{search ? "Cerrar" : "Buscar"}</span>
    </button>
  );
  const searchForm = (
    <form
      key={url(query)}
      className="ms-search"
      role="search"
      onSubmit={(ev) => {
        ev.preventDefault();
        const q = String(new FormData(ev.currentTarget).get("q")).trim();
        if (searchInHeader && !q) return;
        go({ ...query, offset: 0, q });
      }}
      onKeyDown={(ev) => {
        if (ev.key === "Escape" && search) {
          setSearch(false);
          searchToggle.current?.focus();
        }
      }}
    >
      {searchInHeader && (
        <button aria-label="Buscar publicaciones"><Search size={18} /></button>
      )}
      <input
        key={search ? "open" : "default"}
        autoFocus={search}
        aria-label="Buscar en comunidad"
        name="q"
        enterKeyHint="search"
        defaultValue={query.q}
        maxLength={80}
        placeholder={isPeople ? "Nombre de la cuenta" : "Buscar publicaciones…"}
      />
      {!searchInHeader && <button className="ms-soft">Buscar</button>}
      {query.q && (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={() => go({ ...query, offset: 0, q: undefined })}
        >
          <X size={17} />
        </button>
      )}
    </form>
  );
  const publishButton = isFeed && !data?.restricted && !filter && (
    <button
      className="ms-primary"
      aria-label="Publicar"
      aria-expanded={compose && !!data?.me}
      onClick={toggleComposer}
    >
      <Plus size={17} />
      <span>Publicar</span>
    </button>
  );
  const heading = data && (
    <div className="ms-row ms-heading">
      <div className="ms-actions">
        {!landing && (
          <button className="ms-back" aria-label="Volver" onClick={back}>
            <ArrowLeft size={19} />
          </button>
        )}
        <h2>{title}</h2>
      </div>
      <div className="ms-actions">
        {(isFeed || isPeople) && !query.q && searchButton}
        {publishButton}
        {isPeople && data.verified && (
          <button
            className="ms-soft"
            onClick={() =>
              go({
                view: view === "members" ? "friends" : "members",
              })
            }
          >
            {view === "friends" ? "Buscar amigos" : "Mis amigos"}
          </button>
        )}
      </div>
    </div>
  );
  const hero = data && !hasSession && !isProfile && (
    <section ref={cover} className={landing ? "ms-hero" : "ms-hero ms-compact"}>
      <div className="ms-photo-frame">
        <CommunityPhoto />
      </div>
      <div className="ms-wrap">
        <div>
          {landing && <span className="ms-eyebrow">Monte Sion Atzompa</span>}
          <h1>Comunidad</h1>
          {landing && (
            <p>Comparte tu fe, haz preguntas y encuentra con quién orar.</p>
          )}
        </div>
        <div className="ms-account">
          <a className="ms-primary" href={register}>
            Crear cuenta <ArrowRight size={17} />
          </a>
          <a className="ms-login" href={login}>Iniciar sesión</a>
        </div>
      </div>
    </section>
  );
  return (
    <main className={isProfile ? "msc ms-member-page" : "msc"}>
      {hero}
      <nav className="ms-nav" aria-label="Comunidad">
        {nav(
          "Muro",
          <LayoutGrid />,
          home,
          (isFeed && !topic && !filter) || view === "thread",
        )}
        {nav(
          "Foros",
          <MessagesSquare />,
          { view: "forums" },
          view === "forums" || (isFeed && !!topic),
        )}
        {nav(
          "Chats",
          <MessageCircle />,
          { view: "rooms" },
          view === "rooms" || isChat,
        )}
        {!data?.restricted &&
          nav(
            "Amigos",
            <Users />,
            { view: "friends" },
            isPeople,
            data?.requests,
          )}
        {!data?.restricted &&
          nav(
            "Guardados",
            <Bookmark />,
            { view: "feed", filter: "saved" },
            !!filter,
          )}
      </nav>
      {data && hasSession && !isProfile ? (
        <header className="ms-header ms-session">
          <div className="ms-wrap" data-search={landing && search}>
            <h1>
              <button
                aria-label="Comunidad, ir al muro"
                onClick={() => landing && !offset ? window.scrollTo(0, 0) : go(home)}
              >
                <Avatar person={null} />
                Comunidad
              </button>
            </h1>
            {landing && searchForm}
            <div className="ms-actions">
              {landing && searchButton}
              {landing && data.verified && publishButton}
              <div className="ms-account">
                {data.restricted ? (
                  <span>Solo lectura</span>
                ) : data.pending ? (
                  <a className="ms-verify" href={login}>Verificar sesión</a>
                ) : data.me ? (
                  <button
                    className="ms-identity"
                    aria-label={`Mi perfil de comunidad · ${data.me.name}`}
                    onClick={() => go(profileQuery(data.me))}
                  >
                    <Avatar person={data.me} />
                    <span><b>{data.me.name}</b><small>Mi perfil</small></span>
                    <ChevronRight size={16} />
                  </button>
                ) : (
                  <a className="ms-identity" href="/perfil" aria-label="Mi cuenta">
                    <span className="ms-avatar"><UserRound size={20} /></span>
                    <span><b>{data.accountName ?? "Mi cuenta"}</b><small>Configurar perfil</small></span>
                    <ChevronRight size={16} />
                  </a>
                )}
              </div>
            </div>
          </div>
        </header>
      ) : landing && heading && (
        <header className="ms-header">
          <div className="ms-wrap">{heading}</div>
        </header>
      )}
      {loading && (
        <div className="ms-progress" role="status" aria-label="Cargando…" />
      )}
      <div className="ms-wrap ms-main" aria-busy={loading} inert={loading}>
        {data ? (
          <context.Provider
            value={{
              data,
              busy,
              go,
              navigate,
              participate,
              intent: data.me ? intent : undefined,
              act,
              notify: setToast,
            }}
          >
            {data.viewer && (
              <PrivateNotice
                key={`notice-${data.viewer}`}
                id={data.notice?.id}
                next={() => load(query)}
              />
            )}
            {data.restricted && (
              <div className="ms-panel ms-profile">
                {data.expelled ? (
                  "Tu cuenta está expulsada de Comunidad. Solo puedes leer el contenido público."
                ) : (
                  <>
                    Participación suspendida hasta <Stamp date={data.until!} />.
                  </>
                )}
              </div>
            )}
            {data.verified && !data.restricted && !data.me && (
              <section className="ms-panel ms-profile">
                {data.accountName ? (
                  <>
                    <div className="ms-grow">
                      <h3>Continuar como {data.accountName}</h3>
                      <small>
                        {data.viewer
                          ? "El nombre de tu cuenta aparecerá también en tus publicaciones y mensajes anteriores."
                          : "El nombre de tu cuenta aparecerá en tus publicaciones y mensajes."}
                      </small>
                    </div>
                    <button
                      id="ms-continue"
                      className="ms-primary"
                      disabled={busy}
                      onClick={() => act({ op: "profile" })}
                    >
                      Continuar <ArrowRight size={16} />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="ms-grow">
                      Completa tu nombre en Mi perfil para participar.
                    </p>
                    <a id="ms-continue" className="ms-primary" href="/perfil">
                      Mi perfil
                    </a>
                  </>
                )}
              </section>
            )}
            <div
              key={data.me?.id ?? "guest"}
              className={"ms-layout" + (!isFeed ? " ms-single" : "")}
            >
              <section className="ms-column">
                {!landing && !isProfile && heading}
                {!searchInHeader && (search || query.q) && searchForm}
                {compose && data.me && isFeed && !filter && (
                  <div className="ms-panel">
                    <Editor
                      topic={topic as Forum | undefined}
                      close={() => setCompose(false)}
                    />
                  </div>
                )}
                {data.denied ? (
                  <div className="ms-panel ms-state">
                    {data.restricted ? (
                      "Solo puedes consultar contenido público."
                    ) : data.verified ? (
                      data.me ? (
                        "Esta conversación no está disponible. Comprueba tu lista de amigos."
                      ) : (
                        "Continúa con tu cuenta para ver esta sección."
                      )
                    ) : (
                      <button
                        className="ms-primary"
                        onClick={() => participate()}
                      >
                        Acceder a {title.toLowerCase()}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {isProfile && (
                      <MemberProfile
                        key={query.peer}
                        query={query}
                        back={back}
                        compose={compose}
                        toggleComposer={toggleComposer}
                      />
                    )}
                    {isFeed &&
                      (data.items as Entry[]).map((e) => (
                        <Card key={e.id} entry={e} />
                      ))}
                    {view === "thread" &&
                      (data.post ? (
                        <Thread key={data.post.id} post={data.post} />
                      ) : (
                        <div className="ms-panel ms-state">
                          <button className="ms-soft" onClick={() => go(home)}>
                            Explorar publicaciones
                          </button>
                        </div>
                      ))}
                    {(view === "forums" || view === "rooms") && (
                      <section className="ms-panel">
                        <Spaces full room={view === "rooms"} />
                      </section>
                    )}
                    {view === "rooms" && !data.restricted && (
                      <button
                        className="ms-panel ms-row"
                        onClick={() => navigate({ view: "friends" })}
                      >
                        <Users size={18} />
                        Mensajes privados con amigos
                        <ChevronRight size={18} />
                      </button>
                    )}
                    {!!data.inbox?.length && (
                      <>
                        <h2>Conversaciones privadas</h2>
                        <section className="ms-panel ms-spaces ms-inbox">
                          {data.inbox.map((m) => (
                            <button
                              key={m.person.id}
                              onClick={() =>
                                go({ view: "dm", peer: m.person.id })
                              }
                            >
                              <Avatar person={m.person} />
                              <div className="ms-grow">
                                <b>{m.person.name}</b>
                                <small>
                                  {m.own ? "Tú: " : ""}
                                  {m.body}
                                </small>
                              </div>
                              <Stamp date={m.created} />
                            </button>
                          ))}
                        </section>
                      </>
                    )}
                    {isChat && <Chat key={url(query) + offset} query={query} />}
                    {isPeople && !!data.items.length && <People />}
                    {isFeed &&
                      !data.items.length &&
                      !query.q &&
                      !filter &&
                      !compose && (
                        <EmptyForum
                          topic={topic as Forum | undefined}
                          start={toggleComposer}
                        />
                      )}
                    {(isPeople || (isFeed && (query.q || filter))) &&
                      !data.items.length && (
                        <div className="ms-panel ms-state">
                          {query.q
                            ? "Sin resultados para esta búsqueda."
                            : filter
                              ? "Todavía no has guardado publicaciones."
                              : view === "friends"
                                ? "Busca a alguien para enviar tu primera solicitud."
                                : "Todavía no hay otros miembros."}
                        </div>
                      )}
                    {(data.more || offset > 0) &&
                      (!isProfile || data.profile) && (
                        <div className="ms-row">
                          <button
                            className="ms-soft"
                            disabled={!offset}
                            onClick={() =>
                              go({
                                ...query,
                                offset: Math.max(0, offset - pageSize),
                              })
                            }
                          >
                            ← {isChat ? "Más recientes" : "Anterior"}
                          </button>
                          <small>Página {offset / pageSize + 1}</small>
                          <button
                            className="ms-soft"
                            disabled={!data.more}
                            onClick={() =>
                              go({ ...query, offset: offset + pageSize })
                            }
                          >
                            {isChat ? "Anteriores" : "Siguiente"} →
                          </button>
                        </div>
                      )}
                  </>
                )}
              </section>
              {isFeed && (
                <aside className="ms-column">
                  <section className="ms-panel">
                    <div className="ms-row">
                      <h3>Foros</h3>
                      <button
                        aria-label="Ver todos los foros"
                        onClick={() => go({ view: "forums" })}
                      >
                        <ArrowRight size={17} />
                      </button>
                    </div>
                    <Spaces current={topic} />
                  </section>
                  <section className="ms-panel">
                    <div className="ms-row">
                      <h3>Chats públicos</h3>
                      <button
                        aria-label="Ver todos los chats"
                        onClick={() => go({ view: "rooms" })}
                      >
                        <ArrowRight size={17} />
                      </button>
                    </div>
                    <Spaces room />
                  </section>
                </aside>
              )}
            </div>
          </context.Provider>
        ) : (
          <div className="ms-panel ms-state" role="status">
            {loading ? (
              "Cargando…"
            ) : (
              <>
                {error
                  ? "Se perdió la conexión."
                  : "No pudimos cargar la comunidad."}{" "}
                <button className="ms-soft" onClick={() => load(query, true)}>
                  Reintentar
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {access && !data?.verified && !data?.restricted && (
        <AccessDialog
          access={access}
          pending={!!data?.pending}
          close={() => setAccess(undefined)}
        />
      )}
      {toast && (
        <div className="ms-toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}

// El servidor entrega cada aviso a una única pestaña visible, incluso con varias sesiones abiertas.
function PrivateNotice({ id, next }: { id?: string; next: () => void }) {
  const [notice, set] = useState<string>();
  useEffect(() => {
    if (!id || notice) return;
    let live = true,
      started = false;
    const read = async () => {
      if (document.hidden || started || !live) return;
      started = true;
      try {
        const r = await writeCommunity({ op: "ack", id }, null);
        if (live && r.notice) set(r.notice);
      } catch {
        started = false;
      }
    };
    const t = setTimeout(read, 250);
    document.addEventListener("visibilitychange", read);
    return () => {
      live = false;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", read);
    };
  }, [id, notice]);
  if (!notice) return null;
  return (
    <div className="ms-panel ms-profile" role="status">
      <div className="ms-grow">
        <b>Aviso privado de moderación</b>
        <p>{notice}</p>
      </div>
      <button
        className="ms-soft"
        onClick={() => {
          set(undefined);
          next();
        }}
      >
        Entendido
      </button>
    </div>
  );
}
