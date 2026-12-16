import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-5 py-12 text-stone-900">
      <section className="w-full max-w-3xl rounded-3xl border border-stone-200 bg-white p-7 shadow-sm sm:p-12">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">CivicProof · Public works, with proof</p>
        <h1 className="mt-5 max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">Report an issue. Track the fix.</h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-stone-600">Share a photo and location of a civic issue. Reports are reviewed by ward staff, with evidence kept private and repair updates recorded.</p>
        <Link href="/report" className="mt-8 inline-flex min-h-12 items-center rounded-xl bg-emerald-800 px-6 py-3 font-semibold text-white hover:bg-emerald-900 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-800">Report an issue</Link>
        <p className="mt-8 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">CivicProof is a demo, not an emergency service. Stay away from hazards and contact local emergency services if anyone is in danger.</p>
      </section>
    </main>
  );
}
