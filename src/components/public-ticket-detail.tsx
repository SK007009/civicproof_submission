"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { categoryLabels, formatTime, slaText, statusLabels, type PublicTicket } from "@/lib/display";

type Detail = { ticket: PublicTicket; before: string[]; after: string[]; timeline: Array<{ type: string; at: string; status: string | null }> };
export function PublicTicketDetail({ id }: { id: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`/api/tickets/${id}`, { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Ticket unavailable.");
        setDetail(body); setError("");
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Ticket unavailable."); }
    };
    void load(); const timer = window.setInterval(load, 10_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [id]);
  return <main className="min-h-screen bg-stone-50 px-4 py-8 text-stone-900 sm:px-6"><div className="mx-auto max-w-4xl space-y-6">
    <Link href="/map" className="text-sm font-semibold text-emerald-800 underline">← Public map</Link>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
    {!detail && !error && <p role="status">Loading ticket…</p>}
    {detail && <>
      <header><p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Ticket {detail.ticket.id.slice(0, 8).toUpperCase()}</p>
        <h1 className="mt-1 text-3xl font-semibold">{categoryLabels[detail.ticket.category] ?? "Civic issue"}</h1>
        <p className="mt-2">{statusLabels[detail.ticket.status]} · {detail.ticket.reportCount} reports</p>
        {detail.ticket.demo && <p className="mt-2 text-sm font-semibold text-amber-900">Synthetic demo data</p>}
        {detail.ticket.possibleCritical && <p className="mt-3 rounded-lg bg-red-50 p-3 font-semibold text-red-900">Possible critical hazard</p>}
      </header>
      <section className="rounded-xl border border-stone-200 bg-white p-5"><h2 className="text-lg font-semibold">Service target</h2>
        <p className="mt-1">{slaText(detail.ticket.slaDueAt, detail.ticket.resolvedAt)}</p><p className="text-sm text-stone-600">Demo target · Due {formatTime(detail.ticket.slaDueAt)} IST</p></section>
      <section className="grid gap-5 sm:grid-cols-2">{([ ["Before", detail.before], ["After", detail.after] ] as const).map(([label, images]) =>
        <div key={label} className="space-y-2"><h2 className="text-lg font-semibold">{label}</h2>
          {images.length ? images.map((image) => <Image key={image} src={`/api/public/media/${image}`} alt={`${label} repair evidence`} width={640} height={480} unoptimized className="h-auto w-full rounded-xl" />)
            : <p className="rounded-xl border border-dashed border-stone-300 p-5 text-sm text-stone-600">No approved {label.toLowerCase()} photo yet.</p>}</div>)}</section>
      <section><h2 className="text-xl font-semibold">Timeline</h2><ol className="mt-3 space-y-2">{detail.timeline.map((event, index) => <li key={`${event.at}-${index}`} className="rounded-lg border border-stone-200 bg-white p-3 text-sm">
        <span className="font-semibold">{event.type === "status_changed" ? statusLabels[event.status ?? ""] ?? "Status changed" : event.type === "report_linked" ? "Report linked" : "Ticket created"}</span>
        <span className="ml-2 text-stone-600">{formatTime(event.at)} IST</span></li>)}</ol></section>
    </>}
  </div></main>;
}
