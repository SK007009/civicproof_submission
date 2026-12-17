import Link from "next/link";

export function SiteNav() {
  return <header className="site-header">
    <nav aria-label="Main navigation" className="site-nav">
      <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true">◈</span> CivicProof</Link>
      <div className="nav-links">
        <Link href="/report">Report</Link>
        <Link href="/map">Public map</Link>
        <Link href="/officer">Officer workspace</Link>
        <Link href="/signup" className="nav-signup">Sign up</Link>
        <Link href="/signin">Sign in</Link>
      </div>
    </nav>
  </header>;
}
