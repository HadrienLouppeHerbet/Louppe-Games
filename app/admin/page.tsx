"use client";
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import GameHero from "@/components/GameHero";
import SiteQr from "@/components/SiteQr";
import { GAMES } from "@/lib/games";
import { useSession } from "@/lib/client";

export default function AdminHome() {
  const { session } = useSession();
  return (
    <AdminGate>
      <section className="center" style={{ margin: "4px 0 8px" }}>
        <h1>Mes jeux</h1>
        <p className="muted" style={{ margin: 0, fontSize: "1.05rem" }}>Choisis un jeu pour créer et piloter ses salles.</p>
        <div className="row" style={{ justifyContent: "center", marginTop: 12 }}>
          {session?.admin && <Link className="btn secondary small" href="/admin/classes">👥 Classes & élèves inscrits</Link>}
          <SiteQr />
        </div>
      </section>
      <div className="heroes" style={{ paddingBottom: "16vh" }}>
        {GAMES.map((g, i) => (
          <GameHero key={g.slug} game={g} index={i} href={`/admin/${g.slug}`} action="Gérer les salles →" />
        ))}
      </div>
    </AdminGate>
  );
}
