"use client";
import { GameChalet, SoonChalet } from "@/components/Chalet";
import StudentBar from "@/components/StudentBar";
import { useSession } from "@/lib/client";
import { GAMES } from "@/lib/games";

export default function Games() {
  const { session } = useSession();
  return (
    <>
      <StudentBar session={session} />
      <main className="container village-page">
        <section className="center" style={{ margin: "12px 0 8px" }}>
          <h1>{session?.student ? `Bonjour ${session.student.prenom} !` : "Bienvenue !"}</h1>
          <p className="muted" style={{ margin: 0, fontSize: "1.05rem" }}>
            Entre dans le chalet du jeu ouvert par ton formateur.
          </p>
        </section>
        <div className="village">
          {GAMES.map((g) => (
            <GameChalet key={g.slug} href={`/${g.slug}`} emoji={g.emoji} name={g.name} subject={g.subject} description={g.short} />
          ))}
          <SoonChalet />
        </div>
      </main>
    </>
  );
}
