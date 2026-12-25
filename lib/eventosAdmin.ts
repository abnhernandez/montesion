import "server-only";

const ESTADOS = [
  "publicado",
  "borrador",
  "cancelado",
] as const;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fechaOaxaca(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const fecha = new Date(`${value}:00-06:00`);

  if (Number.isNaN(fecha.getTime())) {
    return null;
  }

  const comprobacion = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const parts = Object.fromEntries(
    comprobacion.map(({ type, value }) => [type, value])
  );

  if (
    `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}` !==
    value
  ) {
    return null;
  }

  return fecha.toISOString();
}

function leer(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function leerOradores(formData: FormData): string[] {
  return Array.from(
    new Set(
      formData
        .getAll("oradores")
        .filter((value): value is string => typeof value === "string")
        .filter((value) => UUID.test(value))
    )
  );
}

function leerNuevosOradores(formData: FormData): Array<{ nombre: string; descripcion: string }> {
  const texto = leer(formData, "nuevos_oradores");

  return texto
    .split(/\r?\n/)
    .map((linea) => {
      const [nombreRaw, ...descripcionPartes] = linea.split("|");
      const nombre = nombreRaw.trim();
      const descripcion = descripcionPartes.join("|").trim();

      if (!nombre) return null;
      if (nombre.length > 180 || descripcion.length > 10000) return null;
      return { nombre, descripcion };
    })
    .filter(
      (orador): orador is { nombre: string; descripcion: string } =>
        orador !== null
    )
    .slice(0, 20);
}

export function eventInput(kind: string, form: FormData) {
  const id = kind === "admin.event.create" ? null : leer(form, "id")
  if (id !== null && !UUID.test(id)) throw new Error("Identificador inválido.")
  if (kind === "admin.event.delete") return { id }

  const titulo = leer(form, "titulo")
  const descripcion = leer(form, "descripcion")
  const lugar = leer(form, "lugar")
  const estado = leer(form, "estado")
  const inicio = fechaOaxaca(leer(form, "fecha_inicio"))
  const finRaw = leer(form, "fecha_fin")
  const fin = finRaw ? fechaOaxaca(finRaw) : null
  const imagen = leer(form, "imagen_url")
  if (!titulo || titulo.length > 180 || descripcion.length > 10000 || lugar.length > 500)
    throw new Error("Revisa el título, la descripción y el lugar.")
  if (!ESTADOS.some((value) => value === estado)) throw new Error("Estado inválido.")
  if (!inicio || (finRaw && !fin) || (fin && new Date(fin) <= new Date(inicio)))
    throw new Error("Verifica el inicio y la finalización del evento.")
  if (imagen && (imagen.length > 2000 || !URL.canParse(imagen) || !["http:", "https:"].includes(new URL(imagen).protocol)))
    throw new Error("La imagen debe ser una URL HTTP o HTTPS válida.")
  return { id, titulo, descripcion: descripcion || null, lugar: lugar || null,
    estado, inicio, fin, imagen_url: imagen || null, speakers: leerOradores(form),
    newSpeakers: leerNuevosOradores(form) }
}
