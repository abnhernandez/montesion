import { useEffect, useRef } from "react";
import { ArrowRight, Bookmark, MessageCircle, Users, X } from "lucide-react";
import {
  reactions,
  url,
  type Intent,
  type Query,
  type Reaction,
} from "./model";
import { CommunityPhoto } from "./landscape";

export type Access = { query: Query; intent?: Intent };

export function accessUrl(
  { query, intent }: Access,
  mode: "login" | "register" | "verify",
) {
  const params = new URLSearchParams();
  if (mode !== "login") params.set("mode", mode);
  params.set("next", url(query, intent));
  return "/login?" + params;
}

function invitation({ query, intent }: Access) {
  if (intent?.startsWith("react-")) {
    const [emoji, label] = reactions[intent.split("-")[2] as Reaction];
    return {
      icon: emoji,
      title: label,
      text: "Al volver, confirma tu reacción en la conversación.",
    };
  }
  if (intent?.startsWith("comment"))
    return {
      icon: <MessageCircle />,
      title:
        intent === "comment" ? "Deja un comentario" : "Responde al comentario",
      text: "Volverás a esta conversación para escribir tu respuesta.",
    };
  if (intent === "post")
    return {
      icon: <MessageCircle />,
      title: "Comparte con la comunidad",
      text: "Al volver, podrás escribir tu publicación y elegir un foro.",
    };
  if (intent?.startsWith("chat"))
    return {
      icon: <MessageCircle />,
      title: "Participa en el chat",
      text: "Volverás a esta sala para escribir tu mensaje.",
    };
  if (query.filter || intent?.startsWith("save-"))
    return {
      icon: <Bookmark />,
      title: query.filter ? "Tus guardados" : "Guarda esta publicación",
      text: "Ten a mano las conversaciones que quieres volver a leer.",
    };
  return {
    icon: <Users />,
    title: "Conecta con tus amigos",
    text: "Encuentra personas de la comunidad y conversa en privado con tus amigos.",
  };
}

export function AccessDialog({
  access,
  pending,
  close,
}: {
  access: Access;
  pending: boolean;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { icon, title, text } = invitation(access);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="ms-access"
      aria-labelledby="ms-invite-title"
      aria-describedby="ms-invite-description"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div>
        <div className="ms-cover">
          <CommunityPhoto />
          <span>Monte Sion Atzompa</span>
          <button aria-label="Cerrar" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="ms-welcome">
          <span aria-hidden="true">{icon}</span>
          <h2 id="ms-invite-title">{title}</h2>
          <p id="ms-invite-description">
            {pending
              ? "Confirma tu identidad para continuar."
              : "Crea una cuenta o inicia sesión para continuar."}{" "}
            {text}
          </p>
          {!pending && (
            <a className="ms-primary" href={accessUrl(access, "register")}>
              Crear cuenta <ArrowRight size={17} />
            </a>
          )}
          <a
            className={pending ? "ms-primary" : "ms-soft"}
            href={accessUrl(access, pending ? "verify" : "login")}
          >
            {pending ? "Verificar sesión" : "Iniciar sesión"}
          </a>
        </div>
      </div>
    </dialog>
  );
}
