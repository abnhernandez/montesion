import { notFound } from "next/navigation";
import CampTicketCard from "@/components/CampTicketCard";
import { getCampTicketByTicketId } from "@/lib/repository";
import { buildCampTicketViewModel } from "@/lib/ticket";

export default async function CampTicketPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  const registration = await getCampTicketByTicketId(
    ticketId.toUpperCase()
  );

  if (!registration) {
    notFound();
  }

  const ticket = await buildCampTicketViewModel(registration);

  return (
    <main className="min-h-screen bg-[#08110b] px-5 py-16 text-white md:px-8 md:py-24">
      <div className="mx-auto max-w-5xl">
        <p className="mb-6 text-xs font-semibold uppercase tracking-[0.25em] text-[#d9b65d]">
          Ticket digital
        </p>
        <CampTicketCard ticket={ticket} />
      </div>
    </main>
  );
}
