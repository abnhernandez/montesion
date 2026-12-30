export type Medio = {
  tipo: "foto" | "video" | "album"
  sitio: string
  titulo: string
  url: string
  portada?: string
  visor?: string
  vertical?: boolean
  acceso?: boolean
}

const almacenamiento = process.env.NEXT_PUBLIC_SUPABASE_URL ??
  "https://kkvlqxbixubtzoebwupt.supabase.co"

export const arteOriginal = `${almacenamiento}/storage/v1/object/public/media/cielos-abiertos.jpg`

// Se usa tanto para la vista previa como al recibir y publicar un aporte.
export function detectarMedio(valor: string): Medio | null {
  if (typeof valor !== "string" || valor.length > 1500) return null
  let url: URL
  try { url = new URL(valor.trim()) } catch { return null }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null
  const { hostname, pathname, searchParams, href } = url
  const sitio = hostname.replace(/^www\./, "")
  const partes = pathname.split("/").filter(Boolean)
  const [ruta, id] = partes
  const video = { tipo: "video", titulo: "Video de la velada" } as const
  const album = { tipo: "album", titulo: "Álbum de la velada" } as const
  const foto = { tipo: "foto", titulo: "Foto de la velada" } as const

  if (["youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com"].includes(sitio)) {
    const codigo = sitio === "youtu.be" ? ruta : ruta === "watch" ? searchParams.get("v")
      : ["shorts", "embed", "live"].includes(ruta) ? id : null
    if (!codigo || !/^[\w-]{11}$/.test(codigo)) return null
    const vertical = ruta === "shorts"
    return {
      ...video, sitio: "YouTube", vertical,
      url: `https://www.youtube.com/${vertical ? "shorts/" : "watch?v="}${codigo}`,
      portada: `https://i.ytimg.com/vi/${codigo}/${vertical ? "oar2" : "hqdefault"}.jpg`,
      visor: `https://www.youtube-nocookie.com/embed/${codigo}?autoplay=1&playsinline=1&rel=0`,
    }
  }

  if ((hostname === "photos.app.goo.gl" && /^[\w-]{6,}$/.test(ruta ?? "") && partes.length === 1) ||
      (hostname === "photos.google.com" && ["share", "album"].includes(ruta) && id)) {
    return { ...album, url: href, sitio: "Google Fotos" }
  }

  if (hostname === "drive.google.com") {
    const carpeta = pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)/)?.[1]
    if (carpeta) return { ...album, sitio: "Google Drive", url: href }
    const archivo = pathname.match(/^\/file\/d\/([\w-]+)/)?.[1] ??
      (["open", "uc"].includes(ruta) ? searchParams.get("id") : null)
    if (!archivo || !/^[\w-]+$/.test(archivo)) return null
    const clave = searchParams.get("resourcekey")
    const extra = clave ? "resourcekey=" + encodeURIComponent(clave) : ""
    return {
      ...foto, sitio: "Google Drive", url: href,
      visor: `https://drive.google.com/file/d/${archivo}/preview?${extra}`,
      portada: `https://drive.google.com/thumbnail?id=${archivo}&sz=w1000&${extra}`,
    }
  }

  const propio = url.origin === new URL(almacenamiento).origin
  if ((propio || hostname.endsWith(".supabase.co")) &&
      !pathname.startsWith("/storage/v1/object/public/")) return null
  if (!sitio.includes(".") || /(?:\.local|\.internal|\.localhost|\.\d+)$/.test(sitio)) return null
  const origen = propio ? "Monte Sion" : sitio
  if (/\.(mp4|webm|m4v|mov)$/i.test(pathname)) return { ...video, sitio: origen, url: href }
  if (/\.(jpe?g|png|webp|avif|gif)$/i.test(pathname)) {
    return { ...foto, sitio: origen, url: href, portada: href }
  }
  return null
}

export const cargas = {
  titulo: "Subir recuerdo",
  limiteMB: 50,
  formatos: {
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
  },
} as const

export function extensionCarga(tipo: string, bytes: number) {
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > cargas.limiteMB * 1024 * 1024) return null
  return Object.entries(cargas.formatos).find(([, mime]) => mime === tipo)?.[0] ?? null
}

export const albumVelada = "https://photos.app.goo.gl/7Vk31of7r3vXzVni6"

// Añade aquí más enlaces oficiales o sube los archivos al bucket media, carpeta velada/.
export const oficiales: Medio[] = [
  {
    ...detectarMedio(albumVelada)!,
    titulo: "Fotos de la velada",
    portada: arteOriginal,
  },
  {
    ...detectarMedio("https://youtube.com/shorts/dDnmgjNDlm4?si=0ShynKIcxgEIT2Iv")!,
    titulo: "Oré por un capitán en fase terminal",
  },
  {
    ...detectarMedio("https://drive.google.com/drive/folders/1rjNp1GkyfvJmEujRlPbNCajpHZe3u2Ji?usp=drive_link")!,
    titulo: "Carpeta de la velada",
    portada: "/velada/cielos-abiertos.webp",
    acceso: true,
  },
]
