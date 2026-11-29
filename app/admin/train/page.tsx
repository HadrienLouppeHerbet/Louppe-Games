"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { nameOf, TrainBoard } from "@/components/train/Train";
import { MAX_PLAYERS, MIN_PLAYERS, type RoomView } from "@/lib/train/logic";

const PHASE: Record<string, string> = { lobby: "En attente", planning: "Programmation", resolving: "Révélation", roundEnd: "Fin de manche", end: "Terminée" };

const def: AdminDef<RoomView, { reflex: boolean; horse: boolean }> = {
  slug: "train",
  title: "🤠 Le Dernier Wagon",
  roomWord: "salle",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 5,
  defaults: { reflex: false, horse: false },
  fields: (s, set) => (
    <div className="field">
      <label>Cartes bonus</label>
      <label className="check" style={{ marginBottom: 6 }}>
        <input type="checkbox" checked={s.reflex} onChange={(e) => set({ ...s, reflex: e.target.checked })} /> ⚡ Réflexe (esquiver / riposter)
      </label>
      <label className="check">
        <input type="checkbox" checked={s.horse} onChange={(e) => set({ ...s, horse: e.target.checked })} /> 🐎 Cheval (rejoindre la locomotive)
      </label>
    </div>
  ),
  phaseLabel: (r) => (r.phase === "end" ? "Terminée" : `${PHASE[r.phase]}${r.round ? ` · M${r.round}` : ""}`),
  summary: (r) =>
    r.phase === "lobby"
      ? `${r.players.length}/${r.maxPlayers} joueurs`
      : r.phase === "end"
        ? r.draw ? "Partie nulle" : `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}`
        : `${r.players.filter((p) => p.status !== "eliminated").length} bandits à bord · ${r.cars.length - 1} wagons`,
  panel: (r, act, busy) => (
    <>
      {r.phase !== "lobby" && <TrainBoard room={r} />}
      {r.phase === "planning" && (
        <div className="card row between">
          <span className="small">
            Prêts : {r.players.filter((p) => p.status !== "eliminated" && p.ready).length} / {r.players.filter((p) => p.status !== "eliminated").length}
          </span>
          <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "autoPlan" })}>🎲 Programmer au hasard pour les retardataires</button>
        </div>
      )}
      {r.phase !== "lobby" && (
        <div className="card">
          <h3>Journal</h3>
          <ol className="log">{[...r.log].reverse().map((l, i) => <li key={i}>{l.text}</li>)}</ol>
        </div>
      )}
    </>
  ),
};

export default function AdminTrain() {
  return <SimpleAdmin def={def} />;
}
