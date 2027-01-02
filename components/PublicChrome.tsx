
"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type PublicChromeProps = {
  children: ReactNode;
  navbar: ReactNode;
  footer: ReactNode;
};

export default function PublicChrome({
  children,
  navbar,
  footer,
}: PublicChromeProps) {
  const pathname = usePathname();

  const isAdmin =
    pathname === "/admin" ||
    pathname.startsWith("/admin/");
  const isAuth = pathname === "/login" || pathname.startsWith("/login/");
  const isSchool = pathname.startsWith("/iglesias/");
  const isCommunity =
    pathname === "/comunidad" || pathname.startsWith("/comunidad/");
  const requiresDevice = pathname === "/camp/acceso" ||
    pathname === "/velada/asistencias" || pathname.startsWith("/camp/ticket/");

  if (isAdmin || isAuth || isSchool || isCommunity) {
    return <>{children}</>;
  }

  return (
    <div className={`min-h-screen flex-col bg-black text-white ${requiresDevice ? "hidden has-[[data-access-ready]]:flex" : "flex"}`}>
      {navbar}

      <main className="flex-1">
        {children}
      </main>

      {footer}
    </div>
  );
}
