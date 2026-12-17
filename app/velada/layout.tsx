import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Velada Juvenil 2026 | Monte Sion",
  description:
    "Una noche, una generación, un encuentro con Dios. Sábado 26 de diciembre desde las 9:00 PM en Iglesia Cristiana Monte Sion.",
  openGraph: {
    title: "Velada Juvenil 2026 — Monte Sion",
    description: "Sábado 26 de diciembre · Desde las 9:00 PM · Entrada libre",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}