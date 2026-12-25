"use client"

import { useState } from "react"
import { prepareCampTicket, finishCampTicket } from "@/lib/camp-actions"
import type { CampTicketViewModel } from "@/lib/types"
import CampTicketCard from "./CampTicketCard"
import BiometricConfirmButton from "./biometric-confirm-button"

export default function CampTicketAccess({ ticketId }: { ticketId: string }) {
  const [ticket, setTicket] = useState<CampTicketViewModel | null>(null)
  if (ticket?.ticketId === ticketId.toUpperCase()) return <CampTicketCard ticket={ticket} />
  return <BiometricConfirmButton label="Ver mi ticket" prepare={() => prepareCampTicket(ticketId)}
    finish={finishCampTicket} onSuccess={setTicket} />
}
