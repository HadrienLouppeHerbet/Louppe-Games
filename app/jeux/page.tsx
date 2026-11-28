"use client";
import Link from "next/link";
import StudentBar from "@/components/StudentBar";
import { useSession } from "@/lib/client";
import { GAMES } from "@/lib/games";

export default function Games() {
  const { session } = useSession();
  return (
    <>
      <StudentBar session={session} />
      <main className="container">
        <section className="center" style={{ margin: "24px 0 32px" }}>
          <h1>{session?.student ? `Bonjour ${session.student.prenom} !` : "Choisis un jeu"}</h1>
          <p className="muted">Choisis le jeu ouvert par ton formateur, puis rejoins une salle.</p>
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
              <span className="btn" style={{ alignSelf: "flex-start" }}>Jouer →</span>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
