import Link from "next/link";
import { ReportSession } from "@/components/report-session";

export default function ReportPage() {
  return (
    <main className="min-h-screen bg-stone-50 px-4 py-8 text-stone-900 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm font-semibold text-emerald-800 underline underline-offset-4">← CivicProof home</Link>
        <header className="mb-8 mt-5">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Citizen report</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Help your ward see the issue</h1>
          <p className="mt-3 leading-7 text-stone-600">Add a clear photo, choose its location, and tell us what you noticed. The system may suggest a category; ward staff make the final decision.</p>
        </header>
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
          <ReportSession />
        </div>
      </div>
    </main>
  );
}
