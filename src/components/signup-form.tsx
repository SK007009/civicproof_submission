"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignupForm() {
  const router = useRouter();
  const [role, setRole] = useState<"citizen" | "officer">("citizen");
  const [mode, setMode] = useState<"signup" | "claim">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/signup", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, role, code: role === "officer" ? code : undefined, mode }) });
      const body = await response.json();
      if (!response.ok) { setMessage(body.error ?? "Registration failed."); return; }
      if (body.confirmationRequired) {
        setMessage("Check your email to confirm your account. Then return here to activate officer access if needed.");
        if (role === "officer") setMode("claim");
      } else if (role === "officer") router.push("/officer");
      else router.push("/report");
    } catch { setMessage("Could not connect. Please try again."); }
    finally { setBusy(false); }
  }
  return <form className="signup-card" onSubmit={submit}>
    <h1>{mode === "claim" ? "Activate officer access" : "Create an account"}</h1>
    <p>Choose how you want to use CivicProof.</p>
    <label>Account type<select value={role} onChange={(e) => { setRole(e.target.value as "citizen" | "officer"); setMode("signup"); setMessage(""); }}>
      <option value="citizen">Citizen</option><option value="officer">Officer</option>
    </select></label>
    <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
    <label>Password<input type="password" required minLength={8} autoComplete={mode === "claim" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
    {role === "officer" && <label>Officer secret code<input type="password" required autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} /></label>}
    {message && <p role="status" style={{ marginTop: 12 }}>{message}</p>}
    <button disabled={busy}>{busy ? "Please wait…" : mode === "claim" ? "Activate officer access" : "Sign up"}</button>
    {role === "officer" && <button type="button" onClick={() => { setMode(mode === "signup" ? "claim" : "signup"); setMessage(""); }}>
      {mode === "signup" ? "Activate an existing account" : "Create a new account"}
    </button>}
    <p style={{ marginTop: 16 }}><Link href="/officer">Officer sign in</Link></p>
  </form>;
}
