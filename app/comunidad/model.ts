export const forums = {
  vida: [
    "Vida en comunidad",
    "Conócenos, comparte experiencias y encuentra compañía.",
  ],
  biblia: ["Estudio bíblico", "Preguntas y reflexiones sobre la Palabra."],
  musica: ["Alabanza", "Música, instrumentos y adoración."],
  oracion: ["Oración", "Peticiones y motivos de gratitud."],
  servicio: ["Voluntariado", "Ideas y oportunidades para servir."],
} as const;
export const rooms = {
  general: ["Café de la comunidad", "Un lugar para platicar de todo un poco."],
  jovenes: ["Jóvenes", "Amistades, planes y vida diaria."],
  creativos: ["Creativos", "Ideas para música, diseño y multimedia."],
} as const;
export const reactions = {
  heart: ["❤️", "Me encanta"],
  pray: ["🙏", "Oro contigo"],
  celebrate: ["🙌", "Celebro contigo"],
  like: ["👍", "Me gusta"],
  hug: ["🫂", "Te abrazo"],
  light: ["💡", "Me inspira"],
} as const;
export type Reaction = keyof typeof reactions;
export type Forum = keyof typeof forums;
export type Room = keyof typeof rooms;
export type Topic = Forum | Room;
export type Person = {
  id: string;
  name: string;
  relation: "none" | "self" | "sent" | "received" | "friend";
};
export const communityAuthor: Person = {
  id: "comunidad",
  name: "Comunidad Monte Sion",
  relation: "none",
};
export type Profile = {
  person: Person;
  posts: number;
  comments: number;
  reactions: number;
};
export type Message = {
  id: string;
  body: string;
  author: Person;
  reply?: { name: string; body: string } | null;
  created: string;
};
export type Entry = Omit<Message, "author"> & {
  author: Person | null;
  forum: Forum | null;
  title: string | null;
  reply: { name: string; body: string } | null;
  edited: string | null;
  comments: number;
  saved: boolean;
  mine: Reaction | null;
  counts: Partial<Record<Reaction, number>>;
};
export type View =
  | "feed"
  | "thread"
  | "forums"
  | "rooms"
  | "chat"
  | "dm"
  | "profile"
  | "members"
  | "friends";
export type Query = {
  view: View;
  topic?: Topic;
  q?: string;
  post?: string;
  peer?: string;
  offset?: number;
  filter?: "saved";
};
export type Data = {
  verified: boolean;
  restricted?: boolean;
  expelled?: boolean;
  until?: string | null;
  viewer?: string;
  notice?: { id: string };
  pending?: boolean;
  accountName?: string | null;
  me: Person | null;
  requests: number;
  inbox?: { person: Person; body: string; own: boolean; created: string }[];
  denied?: boolean;
  spaces?: { slug: Topic; total: number; last: string | null }[];
  items: (Entry | Message | Person)[];
  post?: Entry | null;
  peer?: Person;
  profile?: Profile | null;
  more?: boolean;
};
export type Action =
  | { op: "profile" }
  | { op: "post"; topic: Forum; title: string; body: string }
  | { op: "comment"; id: string; parent?: string; body: string }
  | { op: "edit"; id: string; title?: string; body: string }
  | { op: "delete" | "unsend" | "report" | "ack"; id: string }
  | { op: "react"; id: string; emoji: Reaction | null }
  | { op: "save"; id: string; value: boolean }
  | { op: "request" | "accept" | "remove"; peer: string }
  | { op: "chat"; parent?: string; topic: Room; body: string }
  | { op: "dm"; parent?: string; peer: string; body: string };
export const home: Query = { view: "feed" };
export function profileQuery(person: Person | null): Query {
  return { view: "profile", peer: person?.id ?? communityAuthor.id };
}
const memberId = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export function isProfileId(id: unknown): id is string {
  return (
    typeof id === "string" && (id === communityAuthor.id || memberId.test(id))
  );
}
export function parseView(params: URLSearchParams): Query {
  const query = parseRoute(params);
  const offset = Number(params.get("offset"));
  if (offset > 0 && offset <= 100000 && offset % pageSize(query.view) === 0)
    query.offset = offset;
  return query;
}
export function pageSize(view: View) {
  if (view === "chat" || view === "dm") return 40;
  return view === "feed" || view === "profile" ? 12 : 24;
}
function parseRoute(params: URLSearchParams): Query {
  const post = params.get("post"),
    topic = params.get("topic"),
    view = params.get("view"),
    peer = params.get("peer");
  const q = params.get("q")?.slice(0, 80) || undefined;
  if (post && /^\d{1,18}$/.test(post)) return { view: "thread", post };
  if (view === "profile" && isProfileId(peer))
    return { view, peer: peer.toLowerCase() };
  if (view === "dm" && peer && memberId.test(peer)) return { view, peer };
  if (view === "chat" && topic && Object.hasOwn(rooms, topic))
    return { view, topic: topic as Room };
  if (
    view === "forums" ||
    view === "rooms" ||
    view === "friends" ||
    view === "members"
  )
    return { view, q };
  return {
    view: "feed",
    topic: topic && Object.hasOwn(forums, topic) ? (topic as Forum) : undefined,
    q,
    filter: params.get("filter") === "saved" ? "saved" : undefined,
  };
}
// Solo restaura la interfaz. Una URL nunca envía publicaciones ni reacciones.
export type Intent =
  | "post"
  | "comment"
  | "chat"
  | `comment-${string}`
  | `chat-${string}`
  | `save-${string}`
  | `react-${string}-${Reaction}`;

export function parseIntent(value: string | null): Intent | undefined {
  if (!value) return;
  if (/^(post|(?:chat|comment)(?:-\d{1,19})?|save-\d{1,19})$/.test(value))
    return value as Intent;
  const match = /^react-\d{1,19}-([a-z]+)$/.exec(value);
  if (match && Object.hasOwn(reactions, match[1])) return value as Intent;
}

export function url(q: Query, intent?: Intent) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q))
    if (v && !(k === "view" && v === "feed")) params.set(k, String(v));
  if (intent) params.set("continuar", intent);
  return "/comunidad" + (params.size ? "?" + params : "");
}

export function communityNext(value: unknown) {
  if (typeof value !== "string" || !/^\/comunidad(?:\?|$)/.test(value)) return;
  const params = new URLSearchParams(value.slice("/comunidad".length));
  return url(parseView(params), parseIntent(params.get("continuar")));
}
