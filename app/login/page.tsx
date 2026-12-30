import { Suspense } from "react"
import { redirect } from "next/navigation"
import { readAdminContext } from "@/lib/session"
import { requireBiometricSession } from "@/lib/biometric/session"
import { communityNext } from "@/app/comunidad/model"
import AuthContent from "./auth-content"

type Props = { searchParams: Promise<{ next?: string | string[] }> }

async function LoginAccess({ searchParams }: Props) {
  const admin = (await readAdminContext())?.state
  if (admin) redirect(admin.verified && !admin.mustChange ? "/perfil" : "/login/admin")
  const next = communityNext((await searchParams).next)
  if (await requireBiometricSession().catch(() => null)) redirect(next ?? "/perfil")
  return <AuthContent next={next} />
}

export default function LoginPage(props: Props) {
  return (
    <Suspense fallback={<main className="auth-screen min-h-screen" />}>
      <LoginAccess {...props} />
    </Suspense>
  )
}
