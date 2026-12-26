"use client"

import { prepareCampTicket, finishCampTicket } from "@/lib/camp-actions"
import { readAccess } from "@/lib/biometric/access-client"
import CampTicketCard from "./CampTicketCard"
import AutomaticAccess from "./automatic-access"

export default function CampTicketAccess({ ticketId }: { ticketId: string }) {
  return (
    <AutomaticAccess key={ticketId} prepare={() => readAccess(prepareCampTicket(ticketId), finishCampTicket)}>
      {ticket => (
        <main className="min-h-screen bg-[#08110b] px-5 py-16 text-white md:px-8 md:py-24">
          <div className="mx-auto max-w-5xl">
            <h1 className="mb-6 text-xs font-semibold uppercase tracking-[0.25em] text-[#d9b65d]">Ticket digital</h1>
            <CampTicketCard ticket={ticket} />
          </div>
        </main>
      )}
    </AutomaticAccess>
  )
}
