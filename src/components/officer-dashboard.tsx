"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiJson, postJson } from "@/lib/client-api";
import { categoryLabels, slaText, statusLabels } from "@/lib/display";

type QueueTicket = { id: string; category: string; severity: string; possible_critical: boolean; status: string; sla_due_at: string; resolved_at: string | null; reportCount: number; score: number; needsReview: boolean };

export function OfficerDashboard() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tickets, setTickets] = useState<QueueTicket[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("active");
  useEffect(() => {
    let active = true;
    apiJson<{ authenticated: boolean }>("/api/officer/session").then((data) => { if (active) setSignedIn(data.authenticated); })
      .catch((err) => { if (active) { setError(err.message); setSignedIn(false); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    const load = async () => {
      try { const data = await apiJson<{ tickets: QueueTicket[] }>("/api/officer/tickets"); if (active) { setTickets(data.tickets); setError(""); } }
      catch (err) { if (active) setError(err instanceof Error ? err.message : "Queue unavailable."); }
    };
    void load(); const timer = window.setInterval(load, 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [signedIn]);
  const login = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await apiJson("/api/officer/login", postJson({ email, password })); setPassword(""); setSignedIn(true); }
    catch (err) { setError(err instanceof Error ? err.message : "Sign-in failed."); }
    finally { setBusy(false); }
  };
  const logout = async () => {
    setBusy(true);
    try { await apiJson("/api/officer/logout", postJson({})); setSignedIn(false); setTickets([]); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Sign-out failed."); }
    finally { setBusy(false); }
  };
  const visible = tickets.filter((ticket) => filter === "all" || (filter === "active" ? ticket.status !== "resolved" : ticket.status === "resolved"));
  return <main className="min-h-screen bg-stone-50 px-4 py-8 text-stone-900 sm:px-6"><div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Ward workspace</p>
      <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Officer queue</h1></div>
      {signedIn && <button disabled={busy} onClick={logout} className="min-h-11 rounded-lg border border-stone-300 bg-white px-4 font-semibold">Sign out</button>}</header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
    {signedIn === null && <p role="status">Checking your session…</p>}
    {signedIn === false && <form onSubmit={login} className="max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6">
      <h2 className="text-xl font-semibold">Sign in</h2><p className="text-sm text-stone-600">Use the Supabase account provisioned for your ward.</p>
      <label className="block text-sm font-semibold">Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3" /></label>
      <label className="block text-sm font-semibold">Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3" /></label>
      <button disabled={busy} className="min-h-11 rounded-lg bg-emerald-800 px-5 font-semibold text-white">{busy ? "Signing in…" : "Sign in"}</button>
    </form>}
    {signedIn && <><label className="block text-sm font-semibold">Queue filter<select value={filter} onChange={(e) => setFilter(e.target.value)} className="mt-1 min-h-11 rounded-lg border border-stone-300 bg-white px-3">
      <option value="active">Active</option><option value="resolved">Resolved</option><option value="all">All</option></select></label>
      <p className="text-sm text-stone-600">{visible.length} tickets · possible critical hazards always appear first.</p>
      {!visible.length && <p className="rounded-lg border border-stone-200 bg-white p-4">No tickets in this view.</p>}
      <ul className="grid gap-3 lg:grid-cols-2">{visible.map((ticket) => <li key={ticket.id} className="rounded-xl border border-stone-200 bg-white p-5">
        <Link href={`/officer/tickets/${ticket.id}`} className="text-lg font-semibold text-emerald-900 underline underline-offset-4">{categoryLabels[ticket.category] ?? "Civic issue"} · {ticket.id.slice(0, 8).toUpperCase()}</Link>
        <p className="mt-2 text-sm">{statusLabels[ticket.status]} · {ticket.severity} · {ticket.reportCount} reports</p>
        <p className="mt-1 text-sm text-stone-600">{slaText(ticket.sla_due_at, ticket.resolved_at)} · {ticket.score.toFixed(1)} priority points</p>
        {ticket.possible_critical && <p className="mt-2 font-semibold text-red-800">Possible critical hazard</p>}
        {ticket.needsReview && <p className="mt-2 font-semibold text-amber-900">Evidence review needed</p>}
      </li>)}</ul></>}
  </div></main>;
}
