import "server-only";

import type { CampTicketViewModel } from "@/lib/types";

export async function sendCampConfirmationEmail(ticket: CampTicketViewModel) {
  void ticket;
  return "skipped" as const;
}
