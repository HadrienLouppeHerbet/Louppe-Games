"use client";
import GameHero from "@/components/GameHero";
import StudentBar from "@/components/StudentBar";
import { useSession } from "@/lib/client";
import { GAMES } from "@/lib/games";

export default function Games() {
  const { session } = useSession();
  return (
    <>
      <StudentBar session={session} />
      <main className="container village-page" style={{ maxWidth: 1240 }}>
        <section className="center" style={{ margin: "12px 0 8px" }}>
          <h1>{session?.student ? `Bonjour ${session.student.prenom} !` : "Bienvenue !"}</h1>
          <p className="muted" style={{ margin: 0, fontSize: "1.05rem" }}>Choisis le jeu ouvert par ton formateur.</p>
        </section>
        <div className="heroes">
          {GAMES.map((g, i) => (
            <GameHero key={g.slug} game={g} index={i} />
          ))}
        </div>
      </main>
    </>
  );
}
