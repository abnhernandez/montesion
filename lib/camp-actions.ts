"use server"

import { prepareOperation, finishOperation } from "@/lib/biometric/operations"
import { finishAuthentication } from "@/lib/biometric"
import { assertCampAdminAccess } from "@/lib/auth"
import type { Assertion } from "@/lib/biometric/operation-types"
import { extractTicketIdFromQrPayload } from "@/lib/utils"
import { buildCampRegistration } from "@/lib/repository"
import { buildCampTicketViewModel } from "@/lib/ticket"
import {
  CAMP_REGISTRATION_CLOSED_MESSAGE,
  CAMP_REGISTRATION_OPEN,
} from "@/lib/constants"
import { normalizeCampRegistration } from "@/lib/utils"
import { campRegistrationSchema } from "@/lib/validation"
import { sendCampConfirmationEmail } from "@/lib/email"
import type {
  CampApiError,
  CampTicketSource,
  CampApiSuccess,
  CampCheckInResponse as CampCheckInSuccessResponse,
} from "@/lib/types"
import { getServerTrackedQueryParams } from "@/lib/query-params-server"
import { logCampaignConversion } from "@/lib/query-params-audit"
import { parseCampRegistrationFormData } from "@/lib/validation"

export type CampRegistrationResponse = Omit<CampApiSuccess, "registration"> | CampApiError

export type CampCheckInResponse =
  | CampCheckInSuccessResponse
  | {
      success: false
      message: string
    }

export async function prepareCampRegistration(formData: FormData) {
  return prepareOperation("camp.register", async () => {
    if (!CAMP_REGISTRATION_OPEN) {
      return {
        ok: false,
        message: CAMP_REGISTRATION_CLOSED_MESSAGE,
      }
    }

    const validation = campRegistrationSchema.safeParse(
      parseCampRegistrationFormData(formData)
    )

    if (!validation.success) {
      return {
        ok: false,
        message: "Revisa los campos marcados antes de continuar.",
        issues: Object.fromEntries(
          Object.entries(validation.error.flatten().fieldErrors).map(
            ([fieldName, messages]) => [
              fieldName,
              Array.isArray(messages) ? messages[0] : undefined,
            ]
          )
        ),
      }
    }

    return buildCampRegistration(normalizeCampRegistration(validation.data))
  })
}

export async function finishCampRegistration(proof: Assertion) {
  if (!CAMP_REGISTRATION_OPEN) return { ok: false as const, message: CAMP_REGISTRATION_CLOSED_MESSAGE }
  const result = await finishOperation<CampTicketSource>("camp.register", proof)
  if (!result.ok) return result
  const registration = result.value
  try {
    const ticket = await buildCampTicketViewModel(registration)

    let emailStatus: "sent" | "skipped" | "failed" = "skipped"

    try {
      emailStatus = await sendCampConfirmationEmail(ticket)
    } catch {
      emailStatus = "failed"
    }

    const trackedParams = await getServerTrackedQueryParams()

    if (Object.keys(trackedParams).length > 0) {
      try {
        await logCampaignConversion({
          conversion: "camp_registration",
          pathname: "/camp",
          params: trackedParams,
          metadata: {
            ticketId: ticket.ticketId,
            emailStatus,
          },
        })
      } catch (error) {
        console.error("No se pudo guardar la conversión del campamento:", error)
      }
    }

    return { ...result, value: { success: true as const, ticket, emailStatus } }
  } catch {
    return { ok: false as const, message: `Registro guardado. Conserva tu folio ${registration.ticketId} para consultar el ticket.` }
  }
}

export async function finishCampAccess(response: Assertion["response"]) {
  const result = await finishAuthentication(response)
  if (result.success) await assertCampAdminAccess()
  return result
}

export async function prepareCampCheckIn(input: string) {
  // La revisión y el consumo de camp.checkin comprueban el rol en PostgreSQL.
  return prepareOperation("camp.checkin", async () => {
    const ticket = extractTicketIdFromQrPayload(input)
    if (!ticket) return { ok: false, message: "Escanea un QR válido o captura un ticket CMS26-..." }
    return { payload: { ticket } }
  })
}

export async function finishCampCheckIn(proof: Assertion) {
  return finishOperation<CampCheckInSuccessResponse>("camp.checkin", proof)
}

export async function prepareCampTicket(ticketId: string) {
  return prepareOperation("camp.ticket", async () => {
    const ticket = extractTicketIdFromQrPayload(ticketId)
    if (!ticket) return { ok: false, message: "Ticket inválido." }
    return { payload: { ticket } }
  })
}

export async function finishCampTicket(proof: Assertion) {
  const result = await finishOperation<CampTicketSource>("camp.ticket", proof)
  return result.ok ? { ...result, value: await buildCampTicketViewModel(result.value) } : result
}
