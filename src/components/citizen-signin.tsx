"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson, postJson } from "@/lib/client-api";

export function CitizenSignin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <form className="signup-card" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await apiJson("/api/session", postJson({ email, password })); router.push("/report"); router.refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Sign-in failed."); }
    finally { setBusy(false); }
  }}>
    <h1>Citizen sign in</h1><p>Sign in to submit a civic report.</p>
    <label>Email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
    <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    <p className="mt-4"><Link href="/signup" className="underline">Create an account</Link></p>
  </form>;
}
