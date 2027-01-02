"use server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  communityAuthor,
  isProfileId,
  pageSize,
  type Action,
  type Data,
  type Entry,
  type Person,
  type Query,
} from "./model";

function publicName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (
    !name || Array.from(name).length > 120 || /[@\p{C}]/u.test(name) ||
    !/[\p{L}\p{N}]/u.test(name) ||
    /^(monte sion|comunidad monte sion|monte sion atzompa)$/i.test(name)
  ) return null;
  return name;
}

// Compatibilidad con instalaciones que todavía no tienen 07-perfiles.sql.
// Solo se usan lecturas autorizadas para esta sesión. No se devuelve el muro completo.
async function profileFromFeed(
  db: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  peer: string,
  offset: number,
): Promise<Data> {
  async function read(view: "feed" | "members", start: number): Promise<Data> {
    const { data, error } = await db.rpc("ms_community_read", {
      p: { view, offset: start },
    });
    if (error || !data) throw new Error("community_read");
    return data;
  }
  const base = await read("feed", 0);
  let person = peer === communityAuthor.id ? communityAuthor : undefined;
  if (base.me?.id === peer) person = base.me;
  const posts = new Map<string, Entry>();
  // Limitar el trabajo por petición durante la transición al índice por autor.
  for (let page = 0; ; page++) {
    if (page >= 20) throw new Error("profile_index_required");
    const feed = page ? await read("feed", page * pageSize("feed")) : base;
    if (feed.viewer !== base.viewer || feed.verified !== base.verified)
      throw new Error("session_changed");
    for (const entry of feed.items as Entry[]) {
      if ((entry.author?.id ?? communityAuthor.id) !== peer) continue;
      person ??= entry.author ?? communityAuthor;
      posts.set(entry.id, entry);
    }
    if (!feed.more) break;
  }
  if (!person && base.verified && !base.restricted) {
    for (let page = 0; page < 20; page++) {
      const members = await read("members", page * pageSize("members"));
      person = (members.items as Person[]).find((m) => m.id === peer);
      if (person || !members.more) break;
    }
  }
  const entries = [...posts.values()];
  const end = offset + pageSize("profile");
  return {
    ...base,
    spaces: undefined,
    items: entries.slice(offset, end),
    more: entries.length > end,
    profile: person ? {
      person,
      posts: entries.length,
      comments: entries.reduce((n, e) => n + e.comments, 0),
      reactions: entries.reduce((n, e) =>
        n + Object.values(e.counts).reduce((sum, count) => sum + count, 0), 0),
    } : null,
  };
}

// Los RPC derivan al autor con auth.uid() y comprueban la sesión biométrica
// en la propia transacción. Nunca se usa service_role en esta ruta.
export async function readCommunity(query: Query): Promise<Data | null> {
  try {
    if (JSON.stringify(query).length > 1600) return null;
    const db = await createSupabaseServerClient();
    const profile = query.view === "profile";
    const { peer, offset = 0 } = query;
    if (profile && (!isProfileId(peer) || !Number.isInteger(offset) ||
      offset < 0 || offset > 100000 || offset % pageSize("profile"))) return null;
    const { data: result, error } = await db.rpc(
      profile ? "ms_community_profile" : "ms_community_read",
      { p: profile ? { peer, offset } : query },
    );
    const data = profile && error?.code === "PGRST202" && peer
      ? await profileFromFeed(db, peer, offset)
      : result;
    if (!data) {
      console.error("[Comunidad] lectura", error?.code);
      return null;
    }
    if (!data.verified && !data.restricted)
      data.pending = !!(await db.auth.getClaims()).data?.claims?.sub;
    if (data.verified && !data.restricted) {
      // Antes de aplicar 06-nombre-cuenta, solo está disponible el nombre de Auth.
      if (!Object.hasOwn(data, "accountName")) {
        const { data: { user }, error } = await db.auth.getUser();
        if (error || !user) return null;
        data.accountName = publicName(user.user_metadata?.full_name) ??
          publicName(user.user_metadata?.name);
      } else {
        data.accountName = publicName(data.accountName);
      }
      // Un perfil anterior conserva su id. El miembro confirma antes de
      // sustituir el nombre visible en sus intervenciones anteriores.
      if (data.me?.name !== data.accountName) data.me = null;
    }
    return data as Data;
  } catch {
    return null;
  }
}
const errors: Record<string, string> = {
  verify_session: "Vuelve a iniciar sesión para continuar.",
  slow_down: "Espera un minuto antes de continuar.",
  name_taken: "No se pudo vincular el nombre de tu cuenta. Contacta con soporte.",
  invalid_name: "Revisa el nombre de tu cuenta en Mi perfil.",
  profile_required: "Continúa con el nombre de tu cuenta para participar.",
  gone: "El contenido cambió o ya no está disponible.",
  already_linked: "Ya existe una solicitud entre ustedes. Revisa Amigos.",
  friends_only: "Se necesita una amistad activa.",
  empty: "Escribe algo antes de enviar.",
  too_long: "Reduce la longitud del texto.",
};
export async function writeCommunity(
  action: Action,
  actor: string | null,
): Promise<{
  error?: string;
  id?: string;
  expired?: boolean;
  notice?: string;
}> {
  try {
    if (!action || JSON.stringify(action).length > 18000)
      return { error: errors.too_long };
    const db = await createSupabaseServerClient();
    let p: (Action & { actor: string | null }) | { op: "profile"; name: string };
    if (action.op === "profile") {
      // Descartar cualquier nombre enviado por el navegador, incluso desde
      // versiones anteriores del formulario.
      const current = await readCommunity({ view: "forums" });
      if (!current?.verified || current.restricted || (current.viewer ?? current.me?.id ?? null) !== actor)
        return { error: errors.verify_session, expired: true };
      if (!current.accountName) return { error: errors.invalid_name };
      p = { op: "profile", name: current.accountName };
    } else {
      p = { ...action, actor };
    }
    const { data, error } = await db.rpc("ms_community_write", { p });
    if (!error && data?.ok)
      return { id: data.id ?? undefined, notice: data.notice ?? undefined };
    if (error?.message === "restricted")
      return { error: "Tu cuenta está en modo de lectura.", expired: true };
    if (error?.code === "42501" || error?.message === "verify_session")
      return { error: errors.verify_session, expired: true };
    if (error?.message === "profile_required")
      return { error: errors.profile_required, expired: true };
    if (error && Object.hasOwn(errors, error.message))
      return { error: errors[error.message] };
    console.error("[Comunidad] escritura", error?.code);
    return {
      error: "No se pudo guardar. Revisa el contenido y vuelve a intentarlo.",
    };
  } catch {
    return {
      error: "Se perdió la conexión. Comprueba si el cambio se guardó.",
    };
  }
}
