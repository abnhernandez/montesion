import { useContext } from "react";
import { ArrowLeft, Link2, Plus, Settings } from "lucide-react";
import { CommunityPhoto } from "./landscape";
import {
  communityAuthor,
  home,
  profileQuery,
  url,
  type Entry,
  type Query,
} from "./model";
import {
  Avatar,
  Card,
  context,
  Editor,
  FriendActions,
  relationship,
} from "./parts";

export default function MemberProfile({
  query,
  back,
  compose,
  toggleComposer,
}: {
  query: Query;
  back: () => void;
  compose: boolean;
  toggleComposer: () => void;
}) {
  const { data, go, notify } = useContext(context);
  const { profile } = data;
  if (!profile)
    return (
      <section className="ms-panel ms-state">
        <h1>Perfil no disponible</h1>
        <button className="ms-soft" onClick={back}>
          <ArrowLeft size={18} /> Volver
        </button>
      </section>
    );
  const { person, posts, reactions, comments } = profile;
  const brand = person.id === communityAuthor.id;
  const own = person.id === data.me?.id;
  const firstPage = profileQuery(person);
  async function copyProfile() {
    try {
      await navigator.clipboard.writeText(location.origin + url(firstPage));
      notify("Enlace del perfil copiado");
    } catch {
      notify("Puedes copiar la dirección del perfil desde tu navegador.");
    }
  }
  return (
    <>
      <section className="ms-member" aria-label="Perfil de comunidad">
        <div className="ms-member-cover">
          <CommunityPhoto />
          <div className="ms-row">
            <button aria-label="Volver" onClick={back}>
              <ArrowLeft size={20} />
            </button>
            <span className="ms-eyebrow">Comunidad</span>
            <button aria-label="Copiar enlace del perfil" onClick={copyProfile}>
              <Link2 size={20} />
            </button>
          </div>
        </div>
        <div className="ms-member-info">
          <div className="ms-row">
            <Avatar person={brand ? null : person} />
            <div className="ms-actions">
              {own ? (
                <a className="ms-soft" href="/perfil">
                  <Settings size={16} /> Mi cuenta
                </a>
              ) : (
                <FriendActions person={person} />
              )}
            </div>
          </div>
          <h1>{person.name}</h1>
          <p>
            {brand
              ? "Monte Sion Atzompa"
              : own
                ? "Mi perfil"
                : relationship[person.relation]}
          </p>
          <dl aria-label="Actividad en sus publicaciones">
            <div>
              <dt>Publicaciones</dt>
              <dd>{posts}</dd>
            </div>
            <div>
              <dt>Reacciones</dt>
              <dd>{reactions}</dd>
            </div>
            <div>
              <dt>Comentarios</dt>
              <dd>{comments}</dd>
            </div>
          </dl>
        </div>
      </section>
      <div className="ms-row ms-heading">
        <h2>Publicaciones</h2>
        {own && (
          <button
            className="ms-primary"
            aria-expanded={compose}
            onClick={toggleComposer}
          >
            <Plus size={17} /> Publicar
          </button>
        )}
      </div>
      {own && compose && (
        <div className="ms-panel">
          <Editor after={firstPage} close={toggleComposer} />
        </div>
      )}
      {(data.items as Entry[]).map((entry) => (
        <Card key={entry.id} entry={entry} />
      ))}
      {!data.items.length && !(own && compose) && (
        <div className="ms-panel ms-state">
          {query.offset ? (
            <button className="ms-soft" onClick={() => go(firstPage)}>
              Ver las más recientes
            </button>
          ) : own ? (
            "Aún no has publicado. Comparte tu primera publicación con la comunidad."
          ) : (
            <>
              Aún no hay publicaciones en este perfil.
              <button className="ms-soft" onClick={() => go(home)}>
                Explorar el muro
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
