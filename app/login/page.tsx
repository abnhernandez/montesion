import { Suspense } from "react"
import { redirect } from "next/navigation"
import { readAdminContext } from "@/lib/session"
import { requireBiometricSession } from "@/lib/biometric/session"
import AuthContent from "./auth-content"

async function LoginAccess() {
  const admin = (await readAdminContext())?.state
  if (admin) redirect(admin.verified && !admin.mustChange ? "/perfil" : "/login/admin")
  if (await requireBiometricSession().catch(() => null)) redirect("/perfil")
  return <AuthContent />
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="auth-screen min-h-screen" />}>
      <LoginAccess />
    </Suspense>
  )
}
