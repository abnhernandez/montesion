import "server-only"

import { after } from "next/server"
import { createTransport } from "nodemailer"
import { supportEmail } from "@/lib/admin-email"
import type { AdminKind } from "@/lib/biometric/operation-types"

const notices: Partial<Record<AdminKind | "registration", string>> = {
  registration: "Se registró un dispositivo administrativo.",
  "admin.password": "Se cambió una contraseña administrativa.",
  "admin.create": "Se creó una cuenta administrativa.",
  "admin.manage": "Se realizó una operación de gestión de cuenta.",
  "admin.revoke": "Se revocó un dispositivo administrativo.",
  "admin.revoke_all": "Se revocaron los dispositivos de una cuenta.",
  "admin.activate": "Se emitió un código de activación.",
  "admin.link": "Se autorizó una vinculación opcional con una cuenta de miembro.",
  "admin.unlink": "Se retiró una vinculación opcional con una cuenta de miembro.",
}

// El destinatario y el contenido nunca proceden del formulario. La cuenta
// individual puede carecer de correo o no haber demostrado su titularidad.
export function notifySupport(event: AdminKind | "registration") {
  const message = notices[event]
  const host = process.env.MONTE_SION_SMTP_HOST
  if (!message || !host) return
  const timestamp = new Date().toISOString()
  after(async () => {
    try {
      const address = supportEmail()
      const user = process.env.MONTE_SION_SMTP_USER
      const pass = process.env.MONTE_SION_SMTP_PASSWORD
      const port = Number(process.env.MONTE_SION_SMTP_PORT ?? "465")
      if (!address || !user || !pass || ![465, 587].includes(port)) {
        throw new Error("Configuración de avisos incompleta.")
      }
      const transport = createTransport({
        host, port, secure: port === 465, requireTLS: true, auth: { user, pass },
        disableFileAccess: true, disableUrlAccess: true, connectionTimeout: 5000,
        greetingTimeout: 5000, socketTimeout: 10000,
      })
      await transport.sendMail({
        from: address, to: address, subject: "Monte Sion · Seguridad administrativa",
        text: [message, timestamp, "Consulta la actividad administrativa y verifica cualquier cambio inesperado."].join("\n"),
      })
    } catch {
      console.error("[admin] No se pudo enviar el aviso institucional.", event)
    }
  })
}
