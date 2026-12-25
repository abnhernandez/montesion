import "server-only";

import { requireBiometricSession } from "@/lib/biometric/session";
import { createAdminDb } from "@/lib/supabase/admin";

export class CampAuthError extends Error {
  constructor(
    message: string,
    public status: 401 | 403 = 401
  ) {
    super(message);
    this.name = "CampAuthError";
  }
}

export async function requireMemberRole(roles: readonly ("admin" | "staff")[]) {
  const session = await requireBiometricSession().catch(() => null);
  if (!session) throw new CampAuthError("No autenticado.", 401);
  const { user } = session;

  // Solo el rol del titular autenticado. La lectura directa de profiles puede estar restringida.
  const { data: profile, error } = await createAdminDb()
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (error) console.error("[camp] profile lookup", error.code);
  if (error || !profile || !roles.includes(profile.role)) {
    throw new CampAuthError("No autorizado.", 403);
  }

  return { ...session, profile };
}

export async function assertCampAdminAccess() {
  return (await requireMemberRole(["admin"])).user;
}
