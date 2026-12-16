import Link from "next/link";

export function SiteNav() {
  return <header className="border-b border-stone-200 bg-white text-stone-900">
    <nav aria-label="Main navigation" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <Link href="/" className="text-xl font-bold tracking-tight text-emerald-900">CivicProof</Link>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold">
        <Link href="/report" className="text-emerald-800 hover:underline">Report</Link>
        <Link href="/map" className="text-emerald-800 hover:underline">Public map</Link>
        <Link href="/officer" className="text-emerald-800 hover:underline">Officer workspace</Link>
      </div>
    </nav>
  </header>;
}
