"use client";
/** Espace formateur du Grand Prix de la ferme : les temps de chaque circuit (on peut en retirer un). */
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import KartTimes from "@/components/kart/Times";
import { useSession } from "@/lib/client";

function Board() {
  const { session } = useSession();
  return (
    <div className="stack admin-wide">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>🏁 Grand Prix de la ferme</h1>
          <p className="muted" style={{ margin: 0 }}>Un classement par circuit : le meilleur temps de chaque élève inscrit sur 3 tours, seul ou à plusieurs, vérifié par le serveur. Les 10 premiers de chaque circuit gagnent des points au classement général (500 pour le 1er, 50 pour le 10e).</p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      <KartTimes all remove={!!session?.admin} />
    </div>
  );
}
export default function AdminKart() {
  return <AdminGate><Board /></AdminGate>;
}
