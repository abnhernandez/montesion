import CampTicketAccess from "@/components/camp-ticket-access"

export default async function CampTicketPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = await params
  return <CampTicketAccess ticketId={ticketId} />
}
