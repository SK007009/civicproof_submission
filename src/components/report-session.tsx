"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/client-api";
import { ReportForm } from "./report-form";

export function ReportSession() {
  const [session, setSession] = useState<{ authenticated: boolean; email: string | null } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    apiJson<{ authenticated: boolean; email: string | null }>("/api/session")
      .then(data => { if (active) setSession(data); })
      .catch(() => { if (active) setError("Could not check your sign-in session. Refresh to retry."); });
    return () => { active = false; };
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!session) return <p role="status">Checking your session…</p>;
  if (!session.authenticated) return <div className="space-y-3">
    <p>Sign in as a citizen to upload a photo and submit a report.</p>
    <Link className="underline font-semibold" href="/signin">Sign in</Link>{" · "}
    <Link className="underline font-semibold" href="/signup">Create an account</Link>
  </div>;
  return <><div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-sm">
    <span>Signed in as {session.email}</span>
    <button className="underline" onClick={async () => {
      try { await apiJson("/api/session", { method: "DELETE" }); setSession({ authenticated: false, email: null }); }
      catch { setError("Sign-out failed. Refresh to retry."); }
    }}>Sign out</button>
  </div><ReportForm /></>;
}
