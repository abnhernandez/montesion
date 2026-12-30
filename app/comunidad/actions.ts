"use server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Action, Data, Query } from "./model";

// Los RPC derivan al autor con auth.uid() y comprueban la sesión biométrica
// en la propia transacción. Nunca se usa service_role en esta ruta.
export async function readCommunity(query: Query): Promise<Data | null> {
  try {
    if (JSON.stringify(query).length > 1600) return null;
    const db = await createSupabaseServerClient();
    const { data, error } = await db.rpc("ms_community_read", { p: query });
    if (error || !data) {
      console.error("[Comunidad] lectura", error?.code);
      return null;
    }
    if (!data.verified && !data.restricted)
      data.pending = !!(await db.auth.getClaims()).data?.claims?.sub;
    return data as Data;
  } catch {
    return null;
  }
}
const errors: Record<string, string> = {
  verify_session: "Vuelve a iniciar sesión para continuar.",
  slow_down: "Espera un minuto antes de continuar.",
  name_taken: "Ese nombre ya está en uso. Prueba con otro.",
  invalid_name: "Elige un nombre personal diferente.",
  profile_required: "Elige tu nombre público antes de participar.",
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
    const { data, error } = await db.rpc("ms_community_write", {
      p: { ...action, actor },
    });
    if (!error && data?.ok)
      return { id: data.id ?? undefined, notice: data.notice ?? undefined };
    if (error?.message === "restricted")
      return { error: "Tu cuenta está en modo de lectura.", expired: true };
    if (error?.code === "42501" || error?.message === "verify_session")
      return { error: errors.verify_session, expired: true };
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
