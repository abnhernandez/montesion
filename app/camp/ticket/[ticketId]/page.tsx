import CampTicketAccess from "@/components/camp-ticket-access"

export default async function CampTicketPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = await params
  return (
    <main className="min-h-screen bg-[#08110b] px-5 py-16 text-white md:px-8 md:py-24">
      <div className="mx-auto max-w-5xl">
        <h1 className="mb-6 text-xs font-semibold uppercase tracking-[0.25em] text-[#d9b65d]">Ticket digital</h1>
        <CampTicketAccess ticketId={ticketId} />
      </div>
    </main>
  )
}
