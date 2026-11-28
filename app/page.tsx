import Link from "next/link";
import TopBar from "@/components/TopBar";
import { GAMES } from "@/lib/games";

export default function Home() {
  return (
    <>
      <TopBar right={<Link className="btn ghost small" href="/admin">Espace professeur</Link>} />
      <main className="container">
        <section className="center" style={{ margin: "24px 0 32px" }}>
          <h1>Choose a game</h1>
          <p className="muted">Pick the game your teacher opened, then join a room with your nickname.</p>
        </section>
        <div className="grid">
          {GAMES.map((g) => (
            <Link key={g.slug} href={`/${g.slug}`} className="card game-card">
              <div className="emoji">{g.emoji}</div>
              <div className="row between">
                <h2 style={{ margin: 0 }}>{g.name}</h2>
                <span className="badge gold">{g.subject}</span>
              </div>
              <p className="muted" style={{ margin: 0 }}>{g.description}</p>
              <span className="btn" style={{ alignSelf: "flex-start" }}>Play →</span>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
