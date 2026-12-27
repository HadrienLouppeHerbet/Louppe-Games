"use client";
/**
 * Espace formateur de Tag-Tag : le formateur crée une salle pour la classe (jusqu'à TEACHER_CAP élèves) et la lance ;
 * il voit aussi en temps réel les salles créées par les élèves, et ouvre l'écran de classe d'une salle pour la projeter.
 */
import Link from "next/link";
import { useState } from "react";
import AdminGate from "@/components/AdminGate";
import { InviteQr } from "@/components/Qr";
import { DEFAULT_MAP, mapById, playableMaps } from "@/lib/tagtag/maps";
import { TEACHER_CAP } from "@/lib/tagtag/rules";
import { PHASE, useTagWatch } from "./useWatch";

export default function AdminTagTag() {
  return (
    <AdminGate>
      <Rooms />
    </AdminGate>
  );
}

function Rooms() {
  const { rooms, status, error, send } = useTagWatch(null);
  return (
    <div className="stack admin-wide">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>🐈 Tag-Tag</h1>
          <p className="muted" style={{ margin: 0 }}>
            Jeu en direct. Crée une salle pour ta classe (jusqu&apos;à {TEACHER_CAP} élèves) et lance-la quand tu veux ; les élèves peuvent aussi créer les leurs. Ouvre l&apos;écran de classe d&apos;une salle pour la projeter au tableau,
            en suivant un joueur ou en changeant de joueur toutes les 5 secondes.
          </p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      <Create disabled={status !== "ok"} create={(o) => send({ t: "create", ...o })} />
      {error && <div className="error">{error}</div>}
      {status === "denied" && <div className="error">Accès refusé : reconnecte-toi en formateur.</div>}
      {status === "offline" && <p className="muted pulse">Connexion au serveur des jeux en direct…</p>}
      {!rooms && status !== "denied" && status !== "offline" && <p className="muted pulse center">Chargement…</p>}
      {rooms && rooms.length === 0 && <div className="card muted">Aucune salle ouverte pour l&apos;instant.</div>}
      {rooms && rooms.length > 0 && (
        <div className="class-grid">
          {rooms.map((r) => {
            const host = r.players.find((p) => !p.bot);
            return (
              <section key={r.code} className="card stack">
                <h2 style={{ margin: 0 }}>
                  {r.teacher ? "🎓 Salle du formateur" : `Salle de ${host?.name ?? "?"}`} <span className="badge">{mapById(r.map).name.fr}</span>
                </h2>
                <div className="small muted">
                  {PHASE[r.phase]}
                  {r.round > 0 && ` · manche ${r.round}/${r.rounds}`} · {r.players.length}/{r.cap} joueurs · {r.rounds} × {r.seconds} s
                  {r.players.some((p) => p.bot) && " · 🤖 avec des robots"}
                </div>
                <ul className="small" style={{ margin: 0, paddingLeft: 18, columns: r.players.length > 8 ? "120px 3" : undefined }}>
                  {r.players.map((p) => (
                    <li key={p.n}>
                      {p.bot ? "🤖 " : ""}
                      {p.name}
                      {p.away ? " (déconnecté)" : ""} {r.phase !== "wait" && <span className="muted">· {p.pts} pt</span>}
                    </li>
                  ))}
                </ul>
                {r.teacher && (
                  <div className="row">
                    {r.phase === "wait" || r.phase === "end" ? (
                      <button className="btn" disabled={r.players.filter((p) => !p.away).length < 2} onClick={() => send({ t: "start", code: r.code })}>▶ {r.phase === "end" ? "Rejouer" : "Lancer la partie"}</button>
                    ) : (
                      <button className="btn secondary" onClick={() => confirm("Arrêter la partie ? Elle ne rapportera pas de points.") && send({ t: "reset", code: r.code })}>⏹ Arrêter</button>
                    )}
                    {r.phase === "end" && <button className="btn secondary" title="Pour laisser entrer d'autres élèves" onClick={() => send({ t: "reset", code: r.code })}>Rouvrir la salle</button>}
                    <button className="btn ghost" onClick={() => confirm("Fermer la salle ? Tous les élèves en sortent.") && send({ t: "close", code: r.code })}>Fermer</button>
                  </div>
                )}
                {r.phase === "wait" && <InviteQr slug="tag-tag" id={r.code} className="btn secondary" />}
                {r.teacher && r.phase === "wait" && r.players.length < 2 && <p className="small muted" style={{ margin: 0 }}>Les élèves scannent le QR code, ou ouvrent Tag-Tag puis « Rejoindre ». Il faut au moins 2 joueurs.</p>}
                <Link className="btn" href={`/admin/tag-tag/ecran?salle=${r.code}`} target="_blank">📺 Écran de classe</Link>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Nouvelle salle pour la classe. */
function Create({ disabled, create }: { disabled: boolean; create: (o: { cap: number; rounds: number; seconds: number; map: string }) => void }) {
  const [cap, setCap] = useState(TEACHER_CAP);
  const [rounds, setRounds] = useState(3);
  const [seconds, setSeconds] = useState(60);
  const [map, setMap] = useState(DEFAULT_MAP);
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); create({ cap, rounds, seconds, map }); }}>
      <h2 style={{ margin: 0 }}>Créer une salle pour la classe</h2>
      <div className="field">
        <label htmlFor="tt-cap">Places : {cap} élèves au plus</label>
        <input id="tt-cap" type="range" min={2} max={TEACHER_CAP} value={cap} onChange={(e) => setCap(Number(e.target.value))} />
      </div>
      <div className="row">
        <label>Manches{" "}
          <select value={rounds} onChange={(e) => setRounds(Number(e.target.value))} style={{ width: "auto" }}>{[1, 3, 5, 7].map((n) => <option key={n}>{n}</option>)}</select>
        </label>
        <label>Durée{" "}
          <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} style={{ width: "auto" }}>{[30, 60, 90, 120].map((n) => <option key={n} value={n}>{n} s</option>)}</select>
        </label>
        <label>Carte{" "}
          <select value={map} onChange={(e) => setMap(e.target.value)} style={{ width: "auto" }}>{playableMaps().map((m) => <option key={m.id} value={m.id}>{m.name.fr}</option>)}</select>
        </label>
        <button className="btn" disabled={disabled}>Créer la salle</button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Tu n&apos;as pas besoin d&apos;attendre que la salle soit pleine. Un élève déconnecté ne bloque pas la partie : il a 2 minutes pour revenir.</p>
    </form>
  );
}
