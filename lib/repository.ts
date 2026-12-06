import "server-only";

import { getSupabasePublicClient } from "@/lib/supabase-public";
import type {
  CampRegistrationPayload,
  CampRegistrationRecord,
  CampTicketSource,
} from "@/lib/types";
import { buildTicketUrl, generateTicketId } from "@/lib/utils";
import { uploadGuardianIdentification } from "@/lib/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const CAMP_TABLE = "camp_registrations";

type CampRegistrationRow = {
  id: string;
  ticket_id: string;
  qr_payload: string;
  status: "registered" | "checked_in";
  checked_in_at: string | null;
  checked_in_by: string | null;
  created_at: string;
  first_name: string;
  last_name: string;
  birth_date: string;
  age: number;
  is_minor: boolean;
  curp: string;
  attendance_confirmation: CampRegistrationRecord["attendanceConfirmation"];
  needs_transport: boolean;
  interested_in_baptism: boolean;
  church_name: string;
  camp_role: CampRegistrationRecord["campRole"];
  has_allergies: boolean;
  allergies_details: string;
  phone: string;
  emergency_name: string;
  emergency_phone: string;
  emergency_relationship: string;
  emergency_address: string;
  guardian_name: string;
  guardian_relationship: CampRegistrationRecord["guardianRelationship"];
  guardian_curp: string;
  guardian_phone: string;
  guardian_email: string;
  guardian_signature_data_url: string;
  guardian_id_path: string | null;
  terms_accepted: boolean;
};

function mapCampRow(row: CampRegistrationRow): CampRegistrationRecord {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    qrPayload: row.qr_payload,
    status: row.status,
    checkedInAt: row.checked_in_at,
    checkedInBy: row.checked_in_by,
    createdAt: row.created_at,
    firstName: row.first_name,
    lastName: row.last_name,
    birthDate: row.birth_date,
    age: row.age,
    isMinor: row.is_minor,
    curp: row.curp,
    attendanceConfirmation: row.attendance_confirmation,
    needsTransport: row.needs_transport,
    interestedInBaptism: row.interested_in_baptism,
    churchName: row.church_name,
    campRole: row.camp_role,
    hasAllergies: row.has_allergies,
    allergiesDetails: row.allergies_details,
    phone: row.phone,
    emergencyName: row.emergency_name,
    emergencyPhone: row.emergency_phone,
    emergencyRelationship: row.emergency_relationship,
    emergencyAddress: row.emergency_address,
    guardianName: row.guardian_name,
    guardianRelationship: row.guardian_relationship,
    guardianCurp: row.guardian_curp,
    guardianPhone: row.guardian_phone,
    guardianEmail: row.guardian_email,
    guardianSignatureDataUrl: row.guardian_signature_data_url,
    guardianIdPath: row.guardian_id_path,
    termsAccepted: row.terms_accepted,
  };
}

export async function createCampRegistration(payload: CampRegistrationPayload) {
  const supabase = getSupabasePublicClient();
  const ticketId = generateTicketId();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const guardianIdPath =
    payload.isMinor && payload.guardianIdFile
      ? await uploadGuardianIdentification(payload.guardianIdFile, ticketId)
      : null;

  const insertPayload = {
    id,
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
    guardian_id_path: guardianIdPath,
    terms_accepted: payload.termsAccepted,
  };

  const { error } = await supabase.from(CAMP_TABLE).insert(insertPayload);

  if (error) {
    throw new Error(`No se pudo guardar el registro: ${error.message}`);
  }

  return mapCampRow({
    ...insertPayload,
    checked_in_at: null,
    checked_in_by: null,
  });
}

export async function getCampTicketByTicketId(
  ticketId: string
): Promise<CampTicketSource | null> {
  const { data, error } = await getSupabasePublicClient()
    .rpc("get_camp_ticket", { p_ticket_id: ticketId })
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo consultar el ticket: ${error.message}`);
  }

  return data
    ? {
        ticketId: data.ticket_id,
        firstName: data.first_name,
        lastName: data.last_name,
        checkedInAt: data.checked_in_at,
        isMinor: data.is_minor,
        campRole: data.camp_role,
        createdAt: data.created_at,
      }
    : null;
}

export async function listCampRegistrations() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from(CAMP_TABLE)
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`No se pudo cargar el panel: ${error.message}`);
  }

  return (data as CampRegistrationRow[]).map(mapCampRow);
}

export async function markCampRegistrationCheckedIn(
  ticketId: string,
  checkedInBy: string
) {
  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from(CAMP_TABLE)
    .select("*")
    .eq("ticket_id", ticketId)
    .maybeSingle();

  if (existingError) {
    throw new Error(`No se pudo consultar el ticket: ${existingError.message}`);
  }

  if (!existing) {
    return null;
  }

  if (existing.checked_in_at) {
    return {
      registration: mapCampRow(existing as CampRegistrationRow),
      alreadyCheckedIn: true,
    };
  }

  const checkedInAt = new Date().toISOString();
  const { data, error } = await supabase
    .from(CAMP_TABLE)
    .update({
      status: "checked_in",
      checked_in_at: checkedInAt,
      checked_in_by: checkedInBy,
    })
    .eq("ticket_id", ticketId)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`No se pudo registrar el check-in: ${error?.message ?? ""}`);
  }

  return {
    registration: mapCampRow(data as CampRegistrationRow),
    alreadyCheckedIn: false,
  };
}
