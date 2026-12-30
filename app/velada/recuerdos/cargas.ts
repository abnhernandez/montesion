import "server-only"

import { randomBytes } from "node:crypto"
import { createAdminDb } from "@/lib/supabase/admin"
import { extensionCarga } from "./medios"

const patron = /^ms-[a-f0-9]{32}_([\w-]{0,288})\.([a-z0-9]{3,4})$/

// El nombre conserva el título en UTF-8 sin exponer el nombre original del dispositivo.
export function tituloCarga(nombre: string) {
  const partes = nombre.match(patron)
  return partes ? Buffer.from(partes[1], "base64url").toString("utf8").slice(0, 72) : null
}

export async function prepararArchivo(extension: string, titulo: string) {
  const texto = Buffer.from(titulo.trim().slice(0, 72)).toString("base64url")
  const nombre = `ms-${randomBytes(16).toString("hex")}_${texto}.${extension}`
  const { data } = await createAdminDb().storage.from("velada-cargas")
    .createSignedUploadUrl(nombre, { upsert: false })
  return data ? { nombre, url: data.signedUrl } : null
}

function coincideFormato(bytes: Buffer, extension: string) {
  if (bytes.length < 12) return false
  const marca = (inicio: number, fin: number) => bytes.toString("latin1", inicio, fin)
  switch (extension) {
    case "jpg": return bytes.readUIntBE(0, 3) === 0xffd8ff
    case "png": return bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    case "webp": return marca(0, 4) === "RIFF" && marca(8, 12) === "WEBP"
    case "webm": return bytes.readUInt32BE() === 0x1a45dfa3 && bytes.includes("webm")
    case "mov": return ["ftyp", "moov", "mdat", "wide"].includes(marca(4, 8))
    case "mp4": return marca(4, 8) === "ftyp" && !["avif", "heic", "mif1"].includes(marca(8, 12))
    default: return false
  }
}

export async function publicarArchivo(nombre: string) {
  const extension = typeof nombre === "string" && nombre.match(patron)?.[2]
  if (!extension) return null
  const { storage } = createAdminDb()
  const temporal = storage.from("velada-cargas")
  const { data } = await temporal.createSignedUrl(nombre, 60)
  if (!data) return null

  // Comprobar lo que recibió Storage sin descargar el video completo en Next.
  const respuesta = await fetch(data.signedUrl, {
    headers: { Range: "bytes=0-255" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  })
  if (respuesta.status !== 206) {
    await respuesta.body?.cancel()
    return null
  }
  const tipo = respuesta.headers.get("content-type")?.split(";")[0] ?? ""
  const bytes = Number(respuesta.headers.get("content-range")?.split("/")[1])
  if (respuesta.headers.has("content-encoding") || extensionCarga(tipo, bytes) !== extension ||
      !coincideFormato(Buffer.from(await respuesta.arrayBuffer()), extension)) {
    await temporal.remove([nombre])
    return null
  }
  const ruta = "velada/" + nombre
  const { error } = await temporal.move(nombre, ruta, { destinationBucket: "media" })
  return error ? null : storage.from("media").getPublicUrl(ruta).data.publicUrl
}
