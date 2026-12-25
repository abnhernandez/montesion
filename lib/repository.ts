import "server-only";

import { CAMP_EVENT } from "@/lib/constants";
import type {
  CampRegistrationPayload,
} from "@/lib/types";
import { buildTicketUrl, generateTicketId } from "@/lib/utils";
import { guardianAttachment } from "@/lib/storage";

export async function buildCampRegistration(payload: CampRegistrationPayload) {
  const ticketId = generateTicketId();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const attachment =
    payload.isMinor && payload.guardianIdFile
      ? await guardianAttachment(payload.guardianIdFile, ticketId)
      : null;

  const insertPayload = {
    id,
    event_start: CAMP_EVENT.dateRangeIso.startsAt,
    created_at: createdAt,
    ticket_id: ticketId,
    qr_payload: buildTicketUrl(ticketId),
    status: "registered" as const,
    first_name: payload.firstName,
    last_name: payload.lastName,
    birth_date: payload.birthDate,
    age: payload.age,
    is_minor: payload.isMinor,
    curp: payload.curp,
    gender: "H",
    attendance_confirmation: payload.attendanceConfirmation,
    needs_transport: payload.needsTransport,
    interested_in_baptism: payload.interestedInBaptism,
    church_name: payload.churchName,
    city: "No especificada",
    camp_role: payload.campRole,
    has_allergies: payload.hasAllergies,
    allergies_details: payload.allergiesDetails,
    email: `sin-correo+${ticketId.toLowerCase()}@camp.local`,
    phone: payload.phone,
    emergency_name: payload.emergencyName,
    emergency_phone: payload.emergencyPhone,
    emergency_relationship: payload.emergencyRelationship,
    emergency_address: payload.emergencyAddress,
    guardian_name: payload.guardianName,
    guardian_relationship: payload.guardianRelationship,
    guardian_curp: payload.guardianCurp,
    guardian_phone: payload.guardianPhone,
    guardian_email: payload.guardianEmail,
    guardian_signature_data_url: payload.guardianSignatureDataUrl,
    guardian_id_path: attachment?.path ?? null,
    terms_accepted: payload.termsAccepted,
  };

  return { payload: { registration: insertPayload, attachment }, file: payload.guardianIdFile };
}
