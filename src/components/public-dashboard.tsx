"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { categoryLabels, formatTime, statusLabels, type PublicTicket } from "@/lib/display";

const PublicMap = dynamic(() => import("./public-map"), { ssr: false, loading: () => <div className="h-80 rounded-2xl bg-stone-100" /> });

export function PublicDashboard() {
  const [tickets, setTickets] = useState<PublicTicket[]>([]);
  const [refreshed, setRefreshed] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState("all");
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/tickets", { signal: controller.signal, cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "The map could not be loaded.");
        setTickets(body.tickets); setRefreshed(body.refreshedAt); setError("");
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "The map could not be loaded."); }
    };
    void refresh();
    const timer = window.setInterval(refresh, 10_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);
  const visible = tickets.filter((ticket) => (filter === "all" || (filter === "active" ? ticket.status !== "resolved" : ticket.status === "resolved")) && (category === "all" || ticket.category === category));
  return <main className="dashboard-shell">
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="dashboard-heading"><div><p className="card-kicker">PUBLIC VIEW</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Civic issue map</h1>
        <p className="mt-2">See reported issues and repair progress. Locations are rounded for public privacy.</p></div>
        <Link href="/report" className="glass-button primary">Report an issue ↗</Link></header>
      <div className="dashboard-panel flex flex-wrap gap-4">
        <label className="text-sm font-semibold">Status<select value={filter} onChange={(event) => setFilter(event.target.value)} className="mt-1 block min-h-11 rounded-lg border border-stone-300 bg-white px-3">
          <option value="all">All</option><option value="active">Active</option><option value="resolved">Resolved</option></select></label>
        <label className="text-sm font-semibold">Category<select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 block min-h-11 rounded-lg border border-stone-300 bg-white px-3">
          <option value="all">All categories</option>{Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
      <div className="dashboard-map"><PublicMap tickets={visible} />
        <aside className="dashboard-panel map-summary"><span className="card-kicker">MAP OVERVIEW</span>
          <h2>{visible.length} visible tickets</h2><p>{visible.filter((t) => t.possibleCritical).length} possible critical hazards</p>
        </aside>
      </div>
      <section className="dashboard-panel" aria-labelledby="ticket-list"><div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ticket-list" className="text-xl font-semibold">Ticket list ({visible.length})</h2>
        <p className="text-xs text-stone-600">{refreshed ? `Updated ${formatTime(refreshed)} IST` : "Loading tickets…"}</p></div>
        {refreshed && !visible.length && <p className="mt-3 text-stone-600">No tickets match these filters.</p>}
        <ul className="dashboard-grid">{visible.map((ticket) => <li key={ticket.id} className="dashboard-panel">
          <Link href={`/tickets/${ticket.id}`} className="text-lg font-semibold text-emerald-900 underline underline-offset-4">{categoryLabels[ticket.category] ?? "Civic issue"}</Link>
          <p className="mt-1 text-sm text-stone-700">{statusLabels[ticket.status] ?? ticket.status} · {ticket.reportCount} report{ticket.reportCount === 1 ? "" : "s"}</p>
          {ticket.possibleCritical && <p className="mt-2 text-sm font-semibold text-red-800">Possible critical hazard</p>}
          {ticket.demo && <p className="mt-2 text-xs font-semibold text-amber-900">Synthetic demo data</p>}
        </li>)}</ul>
      </section>
    </div>
  </main>;
}
