import { OfficerTicketDetail } from "@/components/officer-ticket-detail";
export default async function OfficerTicketPage({ params }: { params: Promise<{ id: string }> }) {
  return <OfficerTicketDetail id={(await params).id} />;
}
