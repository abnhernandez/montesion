"use server"

import { createHash } from "node:crypto"
import { headers } from "next/headers"
import { revalidatePath, updateTag } from "next/cache"
import { assertAdminOrigin, getAdminSession } from "@/lib/session"
import { buzon, conPortada, etiqueta } from "./archivo"
import { prepararArchivo, publicarArchivo } from "./cargas"
import { detectarMedio, extensionCarga, oficiales } from "./medios"

const recientes = new Map<string, number>()

async function permitir(accion: string, intervalo: number) {
  const origen = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local"
  const clave = accion + origen
  const ahora = Date.now()
  if ((recientes.get(clave) ?? 0) > ahora) return false
  if (recientes.size >= 2000) {
    for (const [k, fin] of recientes) if (fin <= ahora) recientes.delete(k)
    if (recientes.size >= 2000) return false
  }
  recientes.set(clave, ahora + intervalo)
  return true
}

export async function vistaAlbum(url: string) {
  const medio = detectarMedio(url)
  if (medio?.tipo !== "album" || !await permitir("vista", 800)) return null
  return conPortada(medio)
}

function actualizarGaleria() {
  updateTag(etiqueta)
  revalidatePath("/velada")
}

export async function iniciarCarga(tipo: string, bytes: number, titulo: string, permiso: boolean) {
  const extension = extensionCarga(tipo, bytes)
  if (!extension || typeof titulo !== "string" || permiso !== true) {
    return { error: "Revisa el archivo y confirma que tienes permiso para publicarlo." }
  }
  if (!await permitir("enviar", 15000)) {
    return { error: "Espera unos segundos antes de subir otro recuerdo." }
  }
  const carga = await prepararArchivo(extension, titulo).catch(() => null)
  if (!carga) return { error: "No se pudo iniciar la carga. Inténtalo de nuevo." }
  return { error: null, carga }
}

export async function finalizarCarga(nombre: string) {
  const url = await publicarArchivo(nombre).catch(() => null)
  if (!url) return { error: "No pudimos verificar o publicar el archivo. Revisa su formato e inténtalo de nuevo." }
  actualizarGaleria()
  return { error: null, url }
}

export async function enviarRecuerdo(datos: FormData) {
  const medio = detectarMedio(String(datos.get("enlace") ?? ""))
  if (!medio || datos.get("permiso") !== "on") {
    return { error: "Revisa el enlace y confirma que tienes permiso para compartirlo." }
  }
  if (oficiales.some(item => item.url === medio.url)) {
    return { error: "Este enlace ya está en la galería." }
  }
  if (!await permitir("enviar", 15000)) {
    return { error: "Espera unos segundos antes de enviar otro recuerdo." }
  }
  const titulo = String(datos.get("titulo") ?? "").trim().slice(0, 72)
  const { url, sitio, visor } = medio
  const tipo = sitio === "Google Drive" && visor && datos.get("video") === "on" ? "video" : medio.tipo
  const nombre = createHash("sha256").update(url).digest("hex") + ".json"
  const { error } = await buzon().upload("publicados/" + nombre, JSON.stringify({ titulo, url, tipo }), {
    contentType: "application/json", upsert: false,
  })
  if (error) {
    if (error.status === 409 || error.statusCode === "409" ||
        ("code" in error && ["Duplicate", "ResourceAlreadyExists"].includes(String(error.code)))) {
      return { error: "Este enlace ya está en la galería." }
    }
    return { error: "No pudimos guardar el enlace. Inténtalo de nuevo." }
  }
  actualizarGaleria()
  return { error: null, url }
}

export async function revisarRecuerdo(id: string, decision: "publicar" | "archivar") {
  await assertAdminOrigin()
  if (!await getAdminSession() || !/^[a-f0-9]{64}\.json$/.test(id) ||
      !["publicar", "archivar"].includes(decision)) return false
  const destino = decision === "publicar" ? "publicados" : "archivados"
  const { error } = await buzon().move("pendientes/" + id, destino + "/" + id)
  if (error) return false
  actualizarGaleria()
  return true
}
