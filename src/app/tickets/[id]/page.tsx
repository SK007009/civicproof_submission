import { PublicTicketDetail } from "@/components/public-ticket-detail";
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  return <PublicTicketDetail id={(await params).id} />;
}
