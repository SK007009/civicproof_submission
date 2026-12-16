import Link from "next/link";

export default function Home() {
  return <main className="glass-home">
    <div className="glass-ribs" aria-hidden="true" />
    <section className="home-content">
      <div className="eyebrow"><span className="live-dot" /> CIVICPROOF / PUBLIC WORKS</div>
      <h1>See the issue.<br /><span>Track the fix.</span></h1>
      <p>Report civic issues with a photo and location. Follow progress on the public map and help ward teams act on the evidence.</p>
      <div className="home-actions">
        <Link className="glass-button primary" href="/report">Report an issue <span aria-hidden="true">↗</span></Link>
        <Link className="glass-button" href="/map">Explore public map</Link>
      </div>
    </section>
    <aside className="home-glass-card">
      <span className="card-kicker">CIVIC WORKFLOW</span>
      <div><b>01</b><span>Share a photo and location</span></div>
      <div><b>02</b><span>Ward staff review the evidence</span></div>
      <div><b>03</b><span>Follow the repair status</span></div>
    </aside>
    <p className="home-foot">CivicProof demo · Keep away from hazards and contact local emergency services if anyone is in danger.</p>
  </main>;
}
