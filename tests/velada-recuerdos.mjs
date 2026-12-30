import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import ts from "typescript"
import * as medios from "../app/velada/recuerdos/medios.ts"

const { detectarMedio, oficiales, extensionCarga } = medios

// Ejecutar las acciones sin iniciar Next ni escribir en Supabase.
function cargarServidor(archivo, mocks) {
  const url = new URL(`../app/velada/recuerdos/${archivo}.ts`, import.meta.url)
  const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const local = createRequire(url)
  const exports = {}
  new Function("require", "exports", outputText)(id => mocks[id] ?? local(id), exports)
  return exports
}

function acciones(almacen) {
  const cambios = []
  const cargas = cargarServidor("cargas", {
    "server-only": {}, "./medios": medios,
    "@/lib/supabase/admin": { createAdminDb: () => ({ storage: { from: bucket => almacen[bucket] } }) },
  })
  const funciones = cargarServidor("acciones", {
    "./medios": medios, "./cargas": cargas,
    "./archivo": { buzon: () => almacen["velada-recuerdos"], etiqueta: "velada-recuerdos" },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { updateTag: t => cambios.push(t), revalidatePath: p => cambios.push(p) },
    "@/lib/session": {},
  })
  return { ...funciones, cambios, tituloCarga: cargas.tituloCarga }
}

test("los enlaces oficiales conservan el álbum, la carpeta y el Short vertical", () => {
  assert.equal(oficiales.length, 3)
  assert.equal(oficiales.find(m => m.sitio === "Google Fotos").tipo, "album")
  assert.equal(oficiales.find(m => m.sitio === "Google Drive").tipo, "album")
  const short = oficiales.find(m => m.sitio === "YouTube")
  assert.equal(short.vertical, true)
  assert.match(short.visor, /^https:\/\/www\.youtube-nocookie\.com\/embed\/dDnmgjNDlm4\?/)
  assert.equal(detectarMedio(short.url).portada, short.portada)
})

test("los enlaces nuevos se publican sin sesión ni aprobación y con permiso para compartir", async () => {
  const escritos = []
  const { enviarRecuerdo, cambios } = acciones({
    "velada-recuerdos": { upload: async (...args) => { escritos.push(args); return { error: null } } },
  })
  const datos = new FormData()
  datos.set("enlace", "https://youtu.be/AAAAAAAAAAA?si=prueba")
  assert.ok((await enviarRecuerdo(datos)).error)
  assert.equal(escritos.length, 0)
  datos.set("permiso", "on")
  const resultado = await enviarRecuerdo(datos)
  assert.equal(resultado.url, "https://www.youtube.com/watch?v=AAAAAAAAAAA")
  assert.match(escritos[0][0], /^publicados\/[a-f0-9]{64}\.json$/)
  assert.equal(JSON.parse(escritos[0][1]).url, resultado.url)
  assert.equal(escritos[0][2].upsert, false)
  assert.deepEqual(cambios, ["velada-recuerdos", "/velada"])
})

test("las cargas admiten solo formatos compatibles, con permiso y hasta 50 MB", async () => {
  const { iniciarCarga } = acciones({})
  assert.equal(extensionCarga("image/jpeg", 1024), "jpg")
  assert.equal(extensionCarga("video/mp4", 50 * 1024 * 1024), "mp4")
  for (const [tipo, bytes] of [["video/mp4", 50 * 1024 * 1024 + 1], ["image/png", 0], ["image/svg+xml", 300]]) {
    assert.equal(extensionCarga(tipo, bytes), null)
  }
  assert.match((await iniciarCarga("image/jpeg", 1024, "", false)).error, /permiso/)
})

test("la foto pasa del bucket privado a la galería solo si coincide el contenido", async t => {
  const movidos = [], retirados = []
  const { iniciarCarga, finalizarCarga, tituloCarga, cambios } = acciones({
    "velada-cargas": {
      createSignedUploadUrl: async () => ({ data: { signedUrl: "https://ejemplo.com/subida" } }),
      createSignedUrl: async () => ({ data: { signedUrl: "https://ejemplo.com/lectura" } }),
      move: async (...args) => { movidos.push(args); return { error: null } },
      remove: async nombres => retirados.push(...nombres),
    },
    media: { getPublicUrl: ruta => ({ data: { publicUrl: "https://ejemplo.com/" + ruta } }) },
  })
  const titulo = "Reunión de jóvenes 🌙"
  const { carga } = await iniciarCarga("image/webp", 1000, titulo, true)
  assert.equal(tituloCarga(carga.nombre), titulo)
  assert.ok((await finalizarCarga("../" + carga.nombre)).error)
  const peticion = t.mock.method(globalThis, "fetch", async () => new Response("archivo falso", {
    status: 206, headers: { "content-type": "image/webp", "content-range": "bytes 0-12/13" },
  }))
  assert.ok((await finalizarCarga(carga.nombre)).error)
  assert.deepEqual(retirados, [carga.nombre])
  assert.deepEqual(movidos, [])
  assert.deepEqual(cambios, [])
  const foto = readFileSync(new URL("../public/velada/cielos-abiertos.webp", import.meta.url))
  peticion.mock.mockImplementation(async () => new Response(foto.subarray(0, 256), {
    status: 206, headers: { "content-type": "image/webp", "content-range": "bytes 0-255/" + foto.length },
  }))
  assert.equal((await finalizarCarga(carga.nombre)).error, null)
  assert.deepEqual(movidos, [[carga.nombre, "velada/" + carga.nombre, { destinationBucket: "media" }]])
  assert.deepEqual(cambios, ["velada-recuerdos", "/velada"])
})

test("un video compartido por YouTube se incorpora sin parámetros de seguimiento", () => {
  const video = detectarMedio("https://youtu.be/dDnmgjNDlm4?si=prueba")
  assert.deepEqual(video, detectarMedio("https://www.youtube.com/watch?v=dDnmgjNDlm4"))
  assert.equal(video.tipo, "video")
  assert.equal(video.vertical, false)
})

test("los archivos de Drive conservan su clave y se abren en el visor", () => {
  const medio = detectarMedio("https://drive.google.com/file/d/abc123/view?resourcekey=llave")
  assert.equal(medio.visor, "https://drive.google.com/file/d/abc123/preview?resourcekey=llave")
  assert.match(medio.portada, /thumbnail\?id=abc123/)
})

test("fotos y videos directos conservan la URL pública completa", () => {
  const base = "https://ejemplo.supabase.co/storage/v1/object/public/media/velada/"
  const foto = detectarMedio(base + "Grupo%2001.JPG")
  assert.equal(foto.tipo, "foto")
  assert.equal(foto.portada, foto.url)
  const video = detectarMedio(base + "Noche.mp4?v=1")
  assert.equal(video.tipo, "video")
  assert.equal(video.url, base + "Noche.mp4?v=1")
})

test("se rechazan sitios sin soporte, enlaces privados y protocolos no válidos", () => {
  for (const enlace of [
    "javascript:alert(1)", "http://ejemplo.com/foto.jpg", "https://localhost/album.jpg",
    "https://ejemplo.com/album", "https://youtube.com.ejemplo.com/watch?v=dDnmgjNDlm4",
    "https://usuario:clave@ejemplo.com/foto.jpg", "https://youtube.com/shorts/id",
    "https://ejemplo.supabase.co/storage/v1/object/sign/media/foto.jpg?token=privado",
  ]) assert.equal(detectarMedio(enlace), null)
})
