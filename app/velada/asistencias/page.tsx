import { connection } from "next/server"
import { Suspense } from "react"
import { requireStaff } from "@/lib/auth/require-staff"
import AttendanceReport from "./attendance-report"

async function AsistenciasContent() {
  await connection()
  await requireStaff()
  return <AttendanceReport />
}

export default function AsistenciasPage() {
  return <Suspense fallback={null}><AsistenciasContent /></Suspense>
}
