import "server-only"
import { redirect } from "next/navigation"
import { CampAuthError, requireMemberRole } from "@/lib/auth"

export async function requireStaff() {
  try {
    return await requireMemberRole(["staff", "admin"])
  } catch (error) {
    if (error instanceof CampAuthError && error.status === 401) redirect("/login")
    redirect("/no-autorizado")
  }
}
