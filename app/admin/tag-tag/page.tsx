"use client";
/**
 * Espace formateur de Tag-Tag : les salles sont créées par les élèves sur le serveur en direct ;
 * le formateur les voit ici en temps réel et ouvre l'écran de classe d'une salle pour la projeter.
 */
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import { mapById } from "@/lib/tagtag/maps";
import { PHASE, useTagWatch } from "./useWatch";

export default function AdminTagTag() {
  return (
    <AdminGate>
      <Rooms />
    </AdminGate>
  );
}

function Rooms() {
  const { rooms, status } = useTagWatch(null);
  return (
    <div className="stack admin-wide">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>🐈 Tag-Tag</h1>
          <p className="muted" style={{ margin: 0 }}>
            Jeu en direct : les élèves créent leurs salles eux-mêmes. Ouvre l&apos;écran de classe d&apos;une salle pour la projeter au tableau,
            en suivant un joueur ou en changeant de joueur toutes les 5 secondes.
          </p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      {status === "denied" && <div className="error">Accès refusé : reconnecte-toi en formateur.</div>}
      {status === "offline" && <p className="muted pulse">Connexion au serveur des jeux en direct…</p>}
      {!rooms && status !== "denied" && status !== "offline" && <p className="muted pulse center">Chargement…</p>}
      {rooms && rooms.length === 0 && <div className="card muted">Aucune salle ouverte pour l&apos;instant. Les élèves en créent une depuis le jeu Tag-Tag.</div>}
      {rooms && rooms.length > 0 && (
        <div className="class-grid">
          {rooms.map((r) => {
            const host = r.players.find((p) => !p.bot);
            return (
              <section key={r.code} className="card stack">
                <h2 style={{ margin: 0 }}>
                  Salle de {host?.name ?? "?"} <span className="badge">{mapById(r.map).name.fr}</span>
                </h2>
                <div className="small muted">
                  {PHASE[r.phase]}
                  {r.round > 0 && ` · manche ${r.round}/${r.rounds}`} · {r.players.length}/{r.cap} joueurs · {r.rounds} × {r.seconds} s
                  {r.players.some((p) => p.bot) && " · 🤖 avec des robots"}
                </div>
                <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
                  {r.players.map((p) => (
                    <li key={p.n}>
                      {p.bot ? "🤖 " : ""}
                      {p.name}
                      {p.away ? " (déconnecté)" : ""} {r.phase !== "wait" && <span className="muted">· {p.pts} pt</span>}
                    </li>
                  ))}
                </ul>
                <Link className="btn" href={`/admin/tag-tag/ecran?salle=${r.code}`} target="_blank">📺 Écran de classe</Link>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
