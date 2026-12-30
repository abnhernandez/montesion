"use client"

import Image from "next/image"
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react"
import {
  ArrowDown, ArrowUpRight, Camera, Check, ChevronLeft, ChevronRight, CirclePlay,
  FolderOpen, ImageIcon, Images, LayoutGrid, Link2, LockKeyhole, Play, Plus, Share2, Upload, X,
} from "lucide-react"
import { albumVelada, cargas, detectarMedio, extensionCarga, type Medio } from "./medios"
import { enviarRecuerdo, finalizarCarga, iniciarCarga, revisarRecuerdo, vistaAlbum } from "./acciones"
import type { Aporte } from "./archivo"

const filtros = {
  todo: { texto: "Todo", Icono: LayoutGrid },
  foto: { texto: "Fotos", Icono: ImageIcon },
  video: { texto: "Videos", Icono: CirclePlay },
  album: { texto: "Álbumes", Icono: Images },
}

function Compartir() {
  const [estado, setEstado] = useState("")
  async function compartir() {
    const url = window.location.origin + "/velada"
    try {
      if (navigator.share) {
        await navigator.share({ title: "Cielos Abiertos · Monte Sion", url })
        return
      }
      await navigator.clipboard.writeText(url)
      setEstado("Enlace copiado")
      setTimeout(() => setEstado(""), 2200)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        window.prompt("Copia el enlace de la velada", url)
      }
    }
  }
  return (
    <button className="ca-compartir" onClick={compartir} aria-label={estado || "Compartir"}>
      {estado ? <Check size={17} /> : <Share2 size={16} />}
      <span aria-live="polite">{estado || "Compartir"}</span>
    </button>
  )
}

function Portada({ medio }: { medio: Medio }) {
  const [fallo, setFallo] = useState(false)
  if (!fallo && medio.portada) {
    return <Image src={medio.portada} fill alt="" unoptimized referrerPolicy="no-referrer"
      loading={medio.portada.startsWith("/velada/") ? "eager" : "lazy"}
      onError={() => setFallo(true)} className={medio.vertical ? "ca-vertical" : undefined} />
  }
  if (!fallo && medio.tipo === "video" && !medio.visor) {
    return <video src={medio.url + "#t=0.1"} muted playsInline preload="metadata"
      aria-hidden="true" onError={() => setFallo(true)} />
  }
  return <Image src="/velada/cielos-abiertos.webp" fill alt="" unoptimized loading="eager" />
}

function Dialogo({ titulo, cerrar, mover, children }: {
  titulo: string
  cerrar: () => void
  mover?: (direccion: number) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialogo = ref.current!
    dialogo.showModal()
    return () => dialogo.close()
  }, [])
  return (
    <dialog ref={ref} className="ca-dialogo" aria-label={titulo} onCancel={cerrar}
      onClick={e => { if (e.target === e.currentTarget) cerrar() }}
      onKeyDown={e => {
        if (e.target instanceof HTMLVideoElement) return
        if (e.key === "ArrowRight") mover?.(1)
        if (e.key === "ArrowLeft") mover?.(-1)
      }}>
      <div className={mover ? "ca-visor" : "ca-formulario"}>
        <button className="ca-cerrar" onClick={cerrar} aria-label="Cerrar"><X /></button>
        {children}
      </div>
    </dialog>
  )
}

function Reproductor({ medio }: { medio: Medio }) {
  const [error, setError] = useState(false)
  const [vertical, setVertical] = useState(medio.vertical)
  return (
    <div className="ca-pantalla" data-vertical={vertical} data-foto={medio.tipo === "foto"}>
      {error ? <p>No se pudo cargar el archivo. Prueba abrir el enlace original.</p>
        : medio.visor ? (
          <iframe src={medio.visor} title={medio.titulo} allowFullScreen
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin" />
        ) : medio.tipo === "video" ? (
          <video src={medio.url} controls autoPlay playsInline poster={medio.portada}
            onLoadedMetadata={({ currentTarget: v }) => setVertical(v.videoHeight > v.videoWidth)}
            aria-label={medio.titulo} onError={() => setError(true)} />
        ) : (
          <Image src={medio.url} fill alt={medio.titulo} unoptimized
            referrerPolicy="no-referrer" onError={() => setError(true)} />
        )}
    </div>
  )
}

const tiposArchivo = {
  foto: { texto: "Foto", Icono: ImageIcon, prefijo: "image/", formatos: "JPG, PNG o WebP" },
  video: { texto: "Video", Icono: CirclePlay, prefijo: "video/", formatos: "MP4, WebM o MOV" },
}

function Formulario({ cerrar, publicado }: { cerrar: () => void; publicado: (url: string) => void }) {
  const [archivo, setArchivo] = useState<{ file: File; url: string; tipo: keyof typeof tiposArchivo } | null>(null)
  const [progreso, setProgreso] = useState(0)
  const peticion = useRef<XMLHttpRequest | null>(null)
  const [url, setUrl] = useState("")
  const [previa, setPrevia] = useState<Medio | null>(null)
  const [error, setError] = useState("")
  const [listo, setListo] = useState(false)
  const [enviando, iniciar] = useTransition()
  const medio = archivo ? null : previa?.url === url.trim() ? previa : detectarMedio(url)

  useEffect(() => () => { if (archivo) URL.revokeObjectURL(archivo.url) }, [archivo])
  useEffect(() => () => {
    peticion.current?.abort()
    peticion.current = null
  }, [])

  useEffect(() => {
    if (archivo || detectarMedio(url)?.tipo !== "album") return
    let activo = true
    const espera = setTimeout(async () => {
      const album = await vistaAlbum(url).catch(() => null)
      if (activo) setPrevia(album)
    }, 450)
    return () => { activo = false; clearTimeout(espera) }
  }, [url, archivo])

  function elegir(file: File, tipo: "foto" | "video") {
    setError("")
    const { prefijo, formatos } = tiposArchivo[tipo]
    if (!file.type.startsWith(prefijo) || !extensionCarga(file.type, file.size)) {
      setArchivo(null)
      setUrl("")
      setError(`Elige un archivo ${formatos} de hasta ${cargas.limiteMB} MB.`)
      return
    }
    setArchivo({ file, tipo, url: URL.createObjectURL(file) })
  }

  async function subir(file: File, datos: FormData) {
    const xhr = new XMLHttpRequest()
    peticion.current = xhr
    const resultado = await iniciarCarga(file.type, file.size, String(datos.get("titulo") ?? ""), datos.get("permiso") === "on")
    if (!resultado.carga) return resultado
    if (peticion.current !== xhr) return { error: "Carga cancelada." }
    const { nombre, url } = resultado.carga
    await new Promise<void>((resolve, reject) => {
      xhr.open("PUT", url)
      xhr.setRequestHeader("Content-Type", file.type)
      xhr.upload.onprogress = e => { if (e.lengthComputable) setProgreso(Math.round(e.loaded * 100 / e.total)) }
      xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject()
      xhr.onerror = xhr.onabort = () => reject()
      xhr.send(file)
    })
    return finalizarCarga(nombre)
  }

  function enviar(datos: FormData) {
    setError("")
    setProgreso(0)
    iniciar(async () => {
      try {
        const resultado = archivo ? await subir(archivo.file, datos) : await enviarRecuerdo(datos)
        if (resultado.error !== null) return setError(resultado.error)
        publicado(resultado.url)
        setListo(true)
      } catch {
        setError("Comprueba tu conexión e inténtalo de nuevo.")
      }
    })
  }

  return (
    <Dialogo titulo="Agregar recuerdo" cerrar={cerrar}>
      {listo ? <div role="status">
        <Check size={32} />
        <h2>¡Recuerdo publicado!</h2>
        <p>Gracias por compartir este momento de la velada.</p>
        <button className="ca-primario" onClick={() => {
          cerrar()
          document.getElementById("galeria")?.scrollIntoView()
        }}>Ver en la galería</button>
      </div> :
        <form onSubmit={e => { e.preventDefault(); enviar(new FormData(e.currentTarget)) }}>
          <h2>Agregar recuerdo</h2>
          <p>Comparte un enlace o sube una foto o un video de hasta {cargas.limiteMB} MB.</p>
          <fieldset disabled={enviando}>
            <div className="ca-opciones" role="group" aria-label="Tipo de recuerdo">
              <button type="button" aria-pressed={!archivo} onClick={() => {
                setArchivo(null); setError("")
              }}><Link2 size={20} /> Enlace</button>
              {(["foto", "video"] as const).map(tipo => {
                const { Icono, texto, prefijo } = tiposArchivo[tipo]
                return <label key={tipo} data-activo={archivo?.tipo === tipo}>
                  <Icono size={20} /> {texto}
                  <input type="file" accept={Object.values(cargas.formatos).filter(mime => mime.startsWith(prefijo)).join(",")}
                    onChange={e => {
                      const file = e.target.files?.[0]
                      if (file) elegir(file, tipo)
                      e.target.value = ""
                    }} />
                </label>
              })}
            </div>
            {!archivo && <>
              <label>Enlace público
                <input name="enlace" type="url" placeholder="https://…" required maxLength={1500}
                  value={url} onChange={e => { setUrl(e.target.value); setError("") }} />
              </label>
              {!url && <p className="ca-ayuda">YouTube, Google Fotos, Drive o un enlace directo a una foto o video.</p>}
              {url && !medio && <p role="status">Usa un enlace compartido compatible o la dirección HTTPS de un archivo.</p>}
              {medio && <div className="ca-previa" aria-live="polite">
                <div><Portada key={medio.portada ?? medio.url} medio={medio} /></div>
                <div><strong>{medio.sitio}</strong>
                  <p>{medio.acceso ? "Revisa los permisos del enlace" : medio.titulo}</p>
                </div>
              </div>}
              {medio?.sitio === "Google Drive" && medio.visor &&
                <label className="ca-casilla"><input type="checkbox" name="video" />Es un video</label>}
            </>}
            {archivo && <div className="ca-previa" aria-live="polite">
              <div>{archivo.tipo === "foto"
                ? <Image src={archivo.url} alt="" fill unoptimized />
                : <video src={archivo.url + "#t=0.1"} muted playsInline preload="metadata" />}</div>
              <div><strong>{archivo.file.name}</strong>
                <p>{(archivo.file.size / 1024 / 1024).toFixed(2)} MB · Toca {tiposArchivo[archivo.tipo].texto} para cambiar</p>
              </div>
            </div>}
            <label>Título <span>(opcional)</span>
              <input name="titulo" type="text" maxLength={72} placeholder="Un momento que recuerdes" />
            </label>
            <label className="ca-casilla">
              <input name="permiso" type="checkbox" required />
              Tengo permiso para compartir este contenido en la galería pública.
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="ca-primario" aria-live="polite" disabled={(!archivo && !medio) || enviando}>
              <Upload size={18} /> {enviando ? archivo && progreso < 100 ? `Subiendo… ${progreso}%` : "Publicando…" : "Publicar recuerdo"}
            </button>
          </fieldset>
        </form>}
    </Dialogo>
  )
}

export function Galeria({ medios }: { medios: Medio[] }) {
  const [filtro, setFiltro] = useState<keyof typeof filtros>("todo")
  const [seleccion, setSeleccion] = useState<Medio | null>(null)
  const [agregar, setAgregar] = useState(false)
  const [reciente, setReciente] = useState("")
  const visibles = medios.filter(m => filtro === "todo" || m.tipo === filtro)
  const posicion = visibles.findIndex(m => m.url === reciente)
  if (posicion > 0) visibles.unshift(...visibles.splice(posicion, 1))
  const reproducibles = visibles.filter(m => m.tipo !== "album")
  const secuencia = reproducibles.some(m => m.url === seleccion?.url)
    ? reproducibles : medios.filter(m => m.tipo !== "album")

  function mover(direccion: number) {
    const pos = secuencia.findIndex(m => m.url === seleccion?.url)
    setSeleccion(secuencia[(pos + direccion + secuencia.length) % secuencia.length])
  }

  return (
    <>
      <section className="ca-hero" aria-labelledby="titulo-velada">
        <Image src="/velada/cielos-abiertos.webp" alt="" fill unoptimized
          loading="eager" fetchPriority="high" className="ca-fondo" />
        <div className="ca-ancho">
          <Compartir />
          <p className="ca-fecha">Velada juvenil <span /> <time dateTime="2026-12-26">26 dic 2026</time></p>
          <h1 id="titulo-velada">CIELOS
            <svg viewBox="0 0 96 84" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round">
              <path d="M8 46Q17 22 28 6M29 57Q48 33 70 22M44 75Q65 66 90 65" strokeWidth="8" />
            </svg>
            <br />ABIERTOS
          </h1>
          <p className="ca-gracias">Gracias por ser parte de esta noche en Monte Sion.</p>
          <div className="ca-acciones">
            <a className="ca-primario" href={albumVelada} target="_blank" rel="noopener noreferrer">
              <Camera size={18} /> Búscate en las fotos
            </a>
            <a href="#galeria">Ver galería <ArrowDown size={17} /></a>
          </div>
        </div>
      </section>

      <section className="ca-ancho ca-galeria" id="galeria" aria-labelledby="titulo-galeria">
        <div className="ca-barra">
          <h2 id="titulo-galeria">Momentos</h2>
          <div className="ca-filtros" role="group" aria-label="Filtrar momentos">
            {(Object.keys(filtros) as (keyof typeof filtros)[]).map(tipo => {
              if (tipo !== "todo" && !medios.some(m => m.tipo === tipo)) return null
              const { texto, Icono } = filtros[tipo]
              return (
                <button key={tipo} aria-pressed={tipo === filtro} onClick={() => setFiltro(tipo)}>
                  <Icono size={16} />{texto}
                </button>
              )
            })}
          </div>
          {filtro !== "todo" && <button className="ca-agregar" onClick={() => setAgregar(true)}>
            <Plus size={19} /> Agregar recuerdo
          </button>}
        </div>
        <div className="ca-collage" data-completo={filtro === "todo" && visibles.length >= 3}>
          {filtro === "todo" && <button className="ca-tarjeta ca-carga" onClick={() => setAgregar(true)}>
            <Upload width={36} height={24} viewBox="-6 0 36 24" strokeWidth={1.4} aria-hidden="true" />
            <strong>{cargas.titulo}</strong>
            <small>Enlace, foto o video</small>
          </button>}
          {visibles.map(m => {
            const { Icono } = filtros[m.tipo]
            const contenido = <>
              <Portada medio={m} />
              <span className="ca-etiqueta"><Icono size={15} />{m.sitio}</span>
              {m.tipo === "video" && <span className="ca-play"><Play fill="currentColor" size={21} /></span>}
              <span className="ca-pie">
                <span>{m.titulo}{m.acceso && <small><LockKeyhole size={12} /> Requiere acceso</small>}</span>
                {m.tipo === "album" && <ArrowUpRight size={22} />}
              </span>
            </>
            return m.tipo === "album"
              ? <a key={m.url} className="ca-tarjeta" href={m.url} target="_blank" rel="noopener noreferrer">{contenido}</a>
              : <button key={m.url} className="ca-tarjeta" onClick={() => setSeleccion(m)}>{contenido}</button>
          })}
        </div>
      </section>

      {agregar && <Formulario cerrar={() => setAgregar(false)}
        publicado={url => { setReciente(url); setFiltro("todo") }} />}
      {seleccion && <Dialogo titulo={seleccion.titulo} cerrar={() => setSeleccion(null)} mover={mover}>
        <Reproductor medio={seleccion} key={seleccion.url} />
        <div className="ca-controles">
          <div aria-live="polite">
            <strong>{seleccion.titulo}</strong>
            <a href={seleccion.url} target="_blank" rel="noopener noreferrer">
              {seleccion.sitio}<ArrowUpRight size={15} />
            </a>
          </div>
          {secuencia.length > 1 && <>
            <button aria-label="Anterior" onClick={() => mover(-1)}><ChevronLeft /></button>
            <button aria-label="Siguiente" onClick={() => mover(1)}><ChevronRight /></button>
          </>}
        </div>
      </Dialogo>}
    </>
  )
}

export function Revision({ lista }: { lista: Aporte[] }) {
  const [ocupado, iniciar] = useTransition()
  const [error, setError] = useState(false)
  function revisar(id: string, accion: "publicar" | "archivar") {
    iniciar(async () => {
      const ok = await revisarRecuerdo(id, accion).catch(() => false)
      setError(!ok)
    })
  }
  return (
    <section className="ca-ancho ca-revision">
      <h2>En revisión</h2>
      {error && <p role="alert">No se pudo actualizar el aporte. Verifica tu sesión.</p>}
      {lista.map(({ id, medio }) => (
        <div key={id}>
          <a href={medio.url} target="_blank" rel="noopener noreferrer">
            <FolderOpen size={18} /> {medio.titulo} · {medio.sitio} <ArrowUpRight size={16} />
          </a>
          <button disabled={ocupado} onClick={() => revisar(id, "publicar")}>Publicar</button>
          <button disabled={ocupado} onClick={() => revisar(id, "archivar")}>Archivar</button>
        </div>
      ))}
    </section>
  )
}
