import "server-only";

import { CAMP_EVENT } from "@/lib/constants";
import { generateTicketQrDataUrl } from "@/lib/qr";
import type {
  CampTicketSource,
  CampTicketViewModel,
} from "@/lib/types";
import {
  buildFullName,
  buildResponsivaUrl,
  buildTicketUrl,
  formatHumanDateTime,
  formatPhoneForDisplay,
  formatRoleLabel,
} from "@/lib/utils";

export async function buildCampTicketViewModel(
  registration: CampTicketSource
): Promise<CampTicketViewModel> {
  const ticketUrl = buildTicketUrl(registration.ticketId);

  return {
    attendeeName: buildFullName(registration.firstName, registration.lastName),
    ticketId: registration.ticketId,
    ticketUrl,
    responsivaUrl: registration.isMinor
      ? buildResponsivaUrl(registration.ticketId)
      : null,
    qrDataUrl: await generateTicketQrDataUrl(ticketUrl),
    checkedInAt: registration.checkedInAt,
    isMinor: registration.isMinor,
    roleLabel: formatRoleLabel(registration.campRole),
    eventName: `${CAMP_EVENT.name} - ${CAMP_EVENT.theme}`,
    eventDateLabel: CAMP_EVENT.dateLabel,
    location: CAMP_EVENT.location,
    churchName: registration.churchName ?? "",
    phone: registration.phone
      ? formatPhoneForDisplay(registration.phone)
      : "",
    createdAtLabel: formatHumanDateTime(registration.createdAt),
  };
}
