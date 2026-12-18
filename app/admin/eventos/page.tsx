
import { redirect } from "next/navigation";

import { getAdminSession } from "@/lib/session";
import { createAdminDb } from "@/lib/supabase/admin";
import EventosDashboard from "@/components/EventosDashboard";

export const instant = false;

export const metadata = {
  title: "Gestión de eventos | Monte Sion",
  robots: {
    index: false,
    follow: false,
  },
};

export type EventoAdmin = {
  id: string;
  titulo: string;
  descripcion: string | null;
  lugar: string | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  imagen_url: string | null;
  estado: string;
  created_at: string | null;
  oradorIds: string[];
};

export type OradorAdmin = {
  id: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  evento_id: string | null;
};

export default async function AdminEventosPage() {
  // Verificar sesión administrativa
  const admin = await getAdminSession();

  if (!admin) {
    redirect("/login/admin");
  }

  // Conexión privada con Supabase
  const db = createAdminDb();

  // Consultar eventos reales
  const { data, error } = await db
    .from("eventos")
    .select(`
      id,
      titulo,
      descripcion,
      lugar,
      fecha_inicio,
      fecha_fin,
      imagen_url,
      estado,
      created_at
    `)
    .order("fecha_inicio", {
      ascending: false,
    })
    .limit(200);

  const { data: oradoresData, error: oradoresError } = await db
    .from("oradores_invitados")
    .select("id, nombre, descripcion, activo, evento_id")
    .eq("activo", true)
    .order("orden", { ascending: true })
    .order("nombre", { ascending: true });

  if (oradoresError) {
    console.error(
      "[ADMIN EVENTOS] Error consultando oradores:",
      oradoresError.message
    );
  }

  const oradores = (oradoresData ?? []) as OradorAdmin[];
  const oradoresPorEvento = new Map<string, string[]>();
  for (const orador of oradores) {
    if (!orador.evento_id) continue;
    const ids = oradoresPorEvento.get(orador.evento_id) ?? [];
    ids.push(orador.id);
    oradoresPorEvento.set(orador.evento_id, ids);
  }

  const eventos = (data ?? []).map((evento) => ({
    ...evento,
    oradorIds: oradoresPorEvento.get(evento.id) ?? [],
  })) as EventoAdmin[];

  if (error) {
    console.error(
      "[ADMIN EVENTOS] Error consultando Supabase:",
      error.message
    );
  }

  return (
    <EventosDashboard
      eventos={eventos}
      oradores={oradores}
      error={
        error
          ? "No se pudieron cargar los eventos desde Supabase. Verifica la conexión y los permisos."
          : null
      }
    />
  );
}