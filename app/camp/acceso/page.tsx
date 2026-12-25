import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import CampCheckInClient from "@/components/CampCheckInClient"
import { assertCampAdminAccess, CampAuthError } from "@/lib/auth"

async function Access() {
  await connection()
  try {
    await assertCampAdminAccess()
  } catch (error) {
    if (error instanceof CampAuthError && error.status === 401) redirect("/login")
    redirect("/no-autorizado")
  }
  return <main className="mx-auto max-w-6xl px-5 py-12 text-white">
    <h1 className="mb-6 text-2xl font-bold">Acceso al campamento</h1>
    <CampCheckInClient />
  </main>
}

export default function CampAccessPage() {
  return <Suspense fallback={<p role="status">Verificando acceso…</p>}><Access /></Suspense>
}
