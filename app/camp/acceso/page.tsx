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
  return <CampCheckInClient />
}

export default function CampAccessPage() {
  return <Suspense fallback={null}><Access /></Suspense>
}
