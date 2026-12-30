import "server-only"

import { cacheLife, cacheTag } from "next/cache"
import { createAdminDb } from "@/lib/supabase/admin"
import { tituloCarga } from "./cargas"
import { detectarMedio, oficiales, type Medio } from "./medios"

export const etiqueta = "velada-recuerdos"

export function buzon() {
  return createAdminDb().storage.from("velada-recuerdos")
}

export type Aporte = { id: string; medio: Medio }

// No se visita una URL arbitraria desde el servidor. Solo se consultan
// las páginas compartidas de Google, comprobando también cada redirección.
export async function conPortada(medio: Medio): Promise<Medio> {
  if (medio.tipo !== "album") return medio
  const signal = AbortSignal.timeout(3500)
  let url = medio.url
  try {
    for (let paso = 0; paso < 3; paso++) {
      if (detectarMedio(url)?.tipo !== "album") break
      const respuesta = await fetch(url, { redirect: "manual", signal })
      const salto = respuesta.headers.get("location")
      if (salto) {
        await respuesta.body?.cancel()
        url = new URL(salto, url).href
        if (new URL(url).hostname === "accounts.google.com") return { ...medio, acceso: true }
        continue
      }
      if (!respuesta.ok || !respuesta.body) break
      const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader()
      let html = ""
      while (html.length < 1_500_000 && !html.includes("</head>")) {
        const { done, value } = await lector.read()
        if (done) break
        html += value
      }
      await lector.cancel()
      const imagen = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)?.[1]
      const miniatura = imagen?.replaceAll("&amp;", "&")
      if (miniatura && /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(miniatura)) {
        return { ...medio, acceso: false, portada: miniatura }
      }
      return { ...medio, acceso: false }
    }
  } catch {
    // El álbum sigue disponible con su portada local si Google no responde.
  }
  return medio
}

async function listar(bucket: ReturnType<typeof buzon>, carpeta: string) {
  const nombres: string[] = []
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket.list(carpeta, {
      offset, limit: 100, sortBy: { column: "created_at", order: "desc" },
    })
    if (error) throw error
    for (const archivo of data) if (archivo.id) nombres.push(archivo.name)
    if (data.length < 100 || carpeta === "pendientes") return nombres
  }
}

export async function aportes(carpeta: "pendientes" | "publicados"): Promise<Aporte[]> {
  const archivos = buzon()
  const nombres = await listar(archivos, carpeta)
  const lista: Aporte[] = []
  for (let i = 0; i < nombres.length; i += 12) {
    const lote = await Promise.all(nombres.slice(i, i + 12).map(async id => {
      if (!/^[a-f0-9]{64}\.json$/.test(id)) return null
      const { data } = await archivos.download(`${carpeta}/${id}`)
      if (!data) return null
      const entrada = await data.text().then(JSON.parse).catch(() => null)
      const medio = detectarMedio(entrada?.url)
      if (!medio || typeof entrada.titulo !== "string") return null
      if (medio.sitio === "Google Drive" && medio.visor && entrada.tipo === "video") medio.tipo = "video"
      medio.titulo = entrada.titulo.slice(0, 72) || medio.titulo
      return { id, medio }
    }))
    for (const aporte of lote) if (aporte) lista.push(aporte)
  }
  return lista
}

async function archivosPropios(): Promise<Medio[]> {
  const media = createAdminDb().storage.from("media")
  const nombres = await listar(media, "velada")
  return nombres.flatMap(name => {
    const medio = detectarMedio(media.getPublicUrl("velada/" + name).data.publicUrl)
    if (!medio) return []
    const titulo = tituloCarga(name) ?? name.replace(/\.[^.]+$/, "").replace(/[_-]/g, " ")
    return [{ ...medio, titulo: titulo || medio.titulo, sitio: "Monte Sion" }]
  })
}

export async function galeria() {
  "use cache"
  cacheLife("minutes")
  cacheTag(etiqueta)
  const [propios, enviados, principales] = await Promise.all([
    archivosPropios().catch(() => []),
    aportes("publicados").catch(() => []),
    Promise.all(oficiales.map(conPortada)),
  ])
  const publicados = await Promise.all(enviados.map(({ medio }) => conPortada(medio)))
  const distintos = new Map<string, Medio>()
  for (const item of [...principales, ...propios, ...publicados]) {
    if (!distintos.has(item.url)) distintos.set(item.url, item)
  }
  return Array.from(distintos.values())
}
