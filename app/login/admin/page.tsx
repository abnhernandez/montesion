
import Link from "next/link";
import { redirect } from "next/navigation";
import AdminLogin from "@/components/loginAdmin";
import { readAdminContext } from "@/lib/session";
import { AdminAuthentication, AdminDeviceButton, ChangeInitialPassword } from "@/components/admin-device";
import { adminLogout } from "@/lib/logoutAdmin";
import { supportEmail } from "@/lib/admin-email";
import { requireBiometricSession } from "@/lib/biometric/session";

export const instant = false;

export const metadata = {
  title: "Acceso administrativo",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLoginPage() {
  const admin = (await readAdminContext())?.state;
  const email = supportEmail();

  if (admin?.verified && !admin.mustChange) redirect("/perfil");
  if (admin?.registered && !admin.verified) return <AdminAuthentication />;
  if (!admin && await requireBiometricSession().catch(() => null)) {
    redirect("/perfil");
  }

  return (
    <main className="auth-screen">
      <div className="w-full max-w-md">
        {!admin ? <AdminLogin redirectTo="/login/admin" /> : <section className="auth-layout">
          <header className="auth-header">
            <p className="mb-3 text-sm">@{admin.username}</p>
            <h1 className="text-3xl font-semibold">{admin.verified ? "Cambia tu contraseña" : "Verifica tu identidad"}</h1>
          </header>
          <div className="auth-panel space-y-5 p-5 sm:p-7">
            {admin.verified ? <ChangeInitialPassword /> : <>
              <p className="text-sm">Solicita a Administración General un código para tu primer dispositivo. Caduca en 15 minutos.</p>
              <AdminDeviceButton mode="first" />
            </>}
            <form action={adminLogout}><button className="text-sm underline">Cancelar y cerrar sesión</button></form>
          </div>
        </section>}
        <p className="mt-4 text-center text-sm">
          {email ? <a href={"mailto:" + email + "?subject=Recuperaci%C3%B3n%20de%20acceso"}>Solicitar ayuda de acceso a {email}</a>
            : <Link href="/soporte">Ayuda de acceso</Link>}
        </p>
      </div>
    </main>
  );
}
