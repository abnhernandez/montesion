import { Suspense } from "react"
import localFont from "next/font/local"
import type { Metadata } from "next"
import { getAdminSession } from "@/lib/session"
import { arteOriginal } from "./medios"
import { galeria, aportes } from "./archivo"
import { Galeria, Revision } from "./galeria"
import "./recuerdos.css"

const anton = localFont({ src: "./anton.woff2", variable: "--anton" })
const dm = localFont({ src: "./dm-sans.woff2", weight: "100 1000" })
const title = "Cielos Abiertos · Velada Juvenil 2026 | Monte Sion"
const description = "Revive la velada del 26 de diciembre en Monte Sion, Atzompa. Explora los videos, abre los álbumes y comparte tus recuerdos."

export const metadataRecuerdos: Metadata = {
  title, description,
  openGraph: { title, description, type: "website", images: [arteOriginal] },
}

async function Pendientes() {
  if (!await getAdminSession()) return null
  const lista = await aportes("pendientes")
  return lista.length ? <Revision lista={lista} /> : null
}

export default async function Recuerdos() {
  const medios = await galeria()
  return (
    <div className={`ca-pagina ${dm.className} ${anton.variable}`} id="inicio">
      <Galeria medios={medios} />
      <Suspense fallback={null}><Pendientes /></Suspense>
    </div>
  )
}
