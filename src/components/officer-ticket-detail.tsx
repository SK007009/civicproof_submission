"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiJson, postJson } from "@/lib/client-api";
import { categoryLabels, formatTime, slaText, statusLabels } from "@/lib/display";

type Report = { id: string; original_note: string; location_source: string; accuracy_m: number | null; classifier_status: string; normalized_summary: string | null; classification_reason: string | null; reason_codes: string[]; created_at: string; citizenTrust?: number | null };
type Media = { id: string; report_id: string | null; public_approved: boolean };
type Event = { id: string; event_type: string; reason: string | null; created_at: string; new_state: unknown };
type Detail = {
  ticket: { id: string; category: string; severity: string; possibleCritical: boolean; status: string; version: number; slaDueAt: string; resolvedAt: string | null };
  reports: Report[]; before: Media[]; after: Media[]; events: Event[];
};
const nextStatus: Record<string, string> = { open: "acknowledged", acknowledged: "in_progress", in_progress: "resolved", resolved: "open" };
const reviewCodes = ["EXACT_REUSE", "NEAR_REUSE", "EXIF_GPS_MISMATCH", "EXIF_TIME_ODD", "INTEGRITY_LOOKUP_UNAVAILABLE"];

export function OfficerTicketDetail({ id }: { id: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [repairNote, setRepairNote] = useState("");
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [severity, setSeverity] = useState<string | null>(null);
  const [critical, setCritical] = useState<boolean | null>(null);
  const [dismissCritical, setDismissCritical] = useState(false);
  const draftCategory = category ?? detail?.ticket.category ?? "uncertain";
  const draftSeverity = severity ?? detail?.ticket.severity ?? "uncertain";
  const draftCritical = draftCategory === "open_manhole" || draftCategory === "live_wire" || draftSeverity === "critical" || (critical ?? detail?.ticket.possibleCritical ?? false);
  const load = useCallback(async () => {
    try { const data = await apiJson<Detail>(`/api/officer/tickets/${id}`); setDetail(data); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Ticket unavailable."); }
  }, [id]);
  useEffect(() => {
    let active = true;
    apiJson<Detail>(`/api/officer/tickets/${id}`).then((data) => { if (active) { setDetail(data); setError(""); } })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Ticket unavailable."); });
    return () => { active = false; };
  }, [id]);
  const run = async (url: string, options: RequestInit) => {
    setBusy(true); setError(""); setMessage("");
    try { await apiJson(url, options); setMessage("Action saved."); setReason(""); setPrivacyChecked(false); await load(); return true; }
    catch (err) { setError(err instanceof Error ? err.message : "Action failed."); return false; }
    finally { setBusy(false); }
  };
  const submitRepair = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) { setError("Choose an after photo."); return; }
    const formElement = event.currentTarget;
    const form = new FormData(); form.set("image", file); form.set("note", repairNote);
    if (await run(`/api/officer/tickets/${id}/repair`, { method: "POST", body: form })) {
      setFile(null); setRepairNote(""); formElement.reset();
    }
  };
  const approve = (mediaId: string) => run(`/api/officer/tickets/${id}/approve`, postJson({ mediaId, reason }));
  const review = (reportId: string, action: object) => run(`/api/officer/reports/${reportId}/review`, postJson({ ...action, reason }));
  const photo = (media: Media, label: string) => <div key={media.id} className="space-y-2 rounded-xl border border-stone-200 bg-white p-3">
    <Image src={`/api/officer/media/${media.id}?ticketId=${id}`} alt={`Private ${label.toLowerCase()} evidence for officer review`} width={640} height={480} unoptimized className="h-auto w-full rounded-lg" />
    {media.public_approved ? <p className="text-sm font-semibold text-emerald-800">Approved for public display</p> : <button type="button" disabled={busy || !privacyChecked || reason.trim().length < 3} onClick={() => approve(media.id)} className="min-h-10 rounded-lg border border-emerald-800 px-3 text-sm font-semibold text-emerald-900 disabled:opacity-50">Approve photo</button>}
  </div>;
  return <main className="min-h-screen bg-stone-50 px-4 py-8 text-stone-900 sm:px-6"><div className="mx-auto max-w-5xl space-y-6">
    <Link href="/officer" className="text-sm font-semibold text-emerald-800 underline">← Officer queue</Link>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{message}</p>}
    {!detail && !error && <p role="status">Loading ticket…</p>}
    {detail && <>
      <header><p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Officer ticket · {id.slice(0, 8).toUpperCase()}</p>
        <h1 className="mt-1 text-3xl font-semibold">{categoryLabels[detail.ticket.category] ?? "Civic issue"}</h1>
        <p className="mt-2">{statusLabels[detail.ticket.status]} · {detail.ticket.severity} · version {detail.ticket.version}</p>
        <p className="mt-1 text-sm text-stone-600">{slaText(detail.ticket.slaDueAt, detail.ticket.resolvedAt)} · Due {formatTime(detail.ticket.slaDueAt)} IST</p>
        {detail.ticket.possibleCritical && <p className="mt-3 rounded-lg bg-red-50 p-3 font-semibold text-red-900">Possible critical hazard. Review does not suppress priority.</p>}
      </header>
      <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-5"><h2 className="text-xl font-semibold">Review actions</h2>
        <label className="block text-sm font-semibold">Reason for action<textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="Record why you are taking this action" className="mt-1 w-full rounded-lg border border-stone-300 p-3" /></label>
        {nextStatus[detail.ticket.status] && <button disabled={busy || reason.trim().length < 3} onClick={() => run(`/api/officer/tickets/${id}/status`, postJson({ version: detail.ticket.version, status: nextStatus[detail.ticket.status], reason }))} className="min-h-11 rounded-lg bg-emerald-800 px-4 font-semibold text-white disabled:opacity-50">Move to {statusLabels[nextStatus[detail.ticket.status]]}</button>}
        {detail.ticket.status === "in_progress" && <p className="text-sm text-stone-600">Resolution requires approved before and after photos.</p>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={privacyChecked} onChange={(e) => setPrivacyChecked(e.target.checked)} className="mt-1" /><span>I inspected the selected photo and it contains no faces, plates or other identifying details. Approval publishes a metadata stripped copy.</span></label>
      </section>
      <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-5"><h2 className="text-xl font-semibold">Review classification</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Category<select value={draftCategory} onChange={(e) => setCategory(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3">
            {Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="text-sm font-semibold">Severity<select value={draftSeverity} onChange={(e) => setSeverity(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3">
            {["critical", "high", "medium", "low", "uncertain"].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draftCritical} disabled={draftCategory === "open_manhole" || draftCategory === "live_wire" || draftSeverity === "critical"} onChange={(e) => setCritical(e.target.checked)} />Possible critical hazard</label>
        {detail.ticket.possibleCritical && !draftCritical && <label className="flex items-start gap-2 text-sm text-red-900"><input type="checkbox" checked={dismissCritical} onChange={(e) => setDismissCritical(e.target.checked)} /><span>I reviewed the evidence and explicitly dismiss the critical flag.</span></label>}
        <button disabled={busy || reason.trim().length < 3 || (detail.ticket.possibleCritical && !draftCritical && !dismissCritical)} onClick={async () => {
          if (await run(`/api/officer/tickets/${id}/classification`, postJson({ version: detail.ticket.version, category: draftCategory, severity: draftSeverity, possibleCritical: draftCritical, dismissCritical, reason }))) {
            setCategory(null); setSeverity(null); setCritical(null); setDismissCritical(false);
          }
        }} className="min-h-11 rounded-lg border border-emerald-800 px-4 font-semibold text-emerald-900 disabled:opacity-50">Save reviewed classification</button>
      </section>
      <section className="space-y-3"><h2 className="text-xl font-semibold">Before photos</h2><div className="grid gap-3 sm:grid-cols-2">{detail.before.map((media) => photo(media, "Before"))}</div></section>
      <section className="space-y-3"><h2 className="text-xl font-semibold">After photos</h2><div className="grid gap-3 sm:grid-cols-2">{detail.after.map((media) => photo(media, "After"))}</div>
        {detail.ticket.status === "in_progress" && <form onSubmit={submitRepair} className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
          <label className="block text-sm font-semibold">New after photo (up to 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" /></label>
          <label className="block text-sm font-semibold">Repair note<input value={repairNote} maxLength={500} onChange={(e) => setRepairNote(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3" /></label>
          <button disabled={busy} className="min-h-11 rounded-lg bg-emerald-800 px-4 font-semibold text-white">Attach after photo</button></form>}
      </section>
      <section className="space-y-3"><h2 className="text-xl font-semibold">Reports and review</h2>
        {detail.reports.map((report) => <article key={report.id} className="space-y-2 rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-600">{formatTime(report.created_at)} IST · {report.location_source} location{report.accuracy_m !== null ? ` · ±${Math.round(report.accuracy_m)} m` : ""}</p>
          <p className="whitespace-pre-wrap">{report.original_note || "No note provided."}</p>
          <p className="text-sm text-stone-700">{report.normalized_summary ?? "No AI summary"} · analysis {report.classifier_status}</p>
          {report.classification_reason && <p className="text-sm text-stone-600">{report.classification_reason}</p>}
          <p className="break-words text-xs text-stone-600">Signals: {report.reason_codes.join(", ") || "none"}</p>
          <p className="text-sm font-semibold">Photo evidence: {report.reason_codes.find(code => code.startsWith("EVIDENCE_SCORE:"))?.split(":")[1] ? `${report.reason_codes.find(code => code.startsWith("EVIDENCE_SCORE:"))?.split(":")[1]}/100` : "Not scored"} · Citizen trust: {report.citizenTrust == null ? "Insufficient review history or unavailable" : `${report.citizenTrust}/100`}</p>
          {report.reason_codes.filter((code) => code.startsWith("MATCH_REVIEW:")).map((code) => <div key={code} className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-2 text-sm">
            <Link href={`/officer/tickets/${code.split(":")[1]}`} className="font-semibold underline">Inspect candidate</Link>
            <button disabled={busy || reason.trim().length < 3} onClick={() => review(report.id, { action: "reassign", targetId: code.split(":")[1], version: detail.ticket.version })} className="rounded border border-amber-800 px-2 py-1 disabled:opacity-50">Link to candidate</button>
            <button disabled={busy || reason.trim().length < 3} onClick={() => review(report.id, { action: "keep" })} className="rounded border border-amber-800 px-2 py-1 disabled:opacity-50">Keep separate</button></div>)}
          {report.reason_codes.filter((code) => reviewCodes.includes(code)).map((code) => <div key={code} className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-2 text-sm">
            <span>{code}</span>{([ ["dismissed", "Dismiss flag"], ["confirmed_abuse", "Confirm abuse after review"] ] as const).map(([decision, label]) => <button key={decision} disabled={busy || reason.trim().length < 3} onClick={() => review(report.id, { action: "flag", code, decision })} className="rounded border border-amber-800 px-2 py-1 disabled:opacity-50">{label}</button>)}</div>)}
          <div className="flex flex-wrap gap-2"><input aria-label="Target ticket UUID for reassignment or undo" placeholder="Target ticket UUID" value={targetId} onChange={(e) => setTargetId(e.target.value)} className="min-h-10 flex-1 rounded-lg border border-stone-300 px-2" />
            <button disabled={busy || reason.trim().length < 3 || !targetId} onClick={() => review(report.id, { action: "reassign", targetId, version: detail.ticket.version })} className="rounded-lg border border-stone-300 px-3 text-sm font-semibold disabled:opacity-50">Reassign with reason</button></div>
        </article>)}
      </section>
      <section><h2 className="text-xl font-semibold">Audit history</h2><ol className="mt-3 space-y-2">{detail.events.map((event) => <li key={event.id} className="rounded-lg border border-stone-200 bg-white p-3 text-sm">
        <span className="font-semibold">{event.event_type.replaceAll("_", " ")}</span> · {formatTime(event.created_at)} IST{event.reason && <p className="text-stone-600">{event.reason}</p>}</li>)}</ol></section>
    </>}
  </div></main>;
}
