"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import Link from "next/link";
import { SpeedSelect, StepTimer } from "@/components/StepTimer";
import type { Speed } from "@/lib/timer";
import { nameOf, TrainBoard } from "@/components/train/Train";
import { MAX_PLAYERS, MIN_PLAYERS, type RoomView } from "@/lib/train/logic";

const PHASE: Record<string, string> = { lobby: "En attente", planning: "Programmation", resolving: "Révélation", roundEnd: "Fin de manche", end: "Terminée" };

const def: AdminDef<RoomView, { reflex: boolean; horse: boolean; level: string; speed: Speed }> = {
  slug: "train",
  title: "🤠 Le Dernier Wagon",
  roomWord: "salle",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 5,
  defaults: { reflex: false, horse: false, level: "2nd", speed: "normal" },
  fields: (s, set) => (
    <>
    <div className="field">
      <label>Niveau</label>
      <select value={s.level} onChange={(e) => set({ ...s, level: e.target.value })}>
        <option value="2nd">2nde — jeu normal</option>
        <option value="4e">4e — phrase en anglais à compléter avant chaque carte</option>
      </select>
    </div>
    <div className="field">
      <label>Cartes bonus</label>
      <label className="check" style={{ marginBottom: 6 }}>
        <input type="checkbox" checked={s.reflex} onChange={(e) => set({ ...s, reflex: e.target.checked })} /> ⚡ Réflexe (esquiver / riposter)
      </label>
      <label className="check">
        <input type="checkbox" checked={s.horse} onChange={(e) => set({ ...s, horse: e.target.checked })} /> 🐎 Cheval (rejoindre la locomotive)
      </label>
      {s.reflex && s.horse && <div className="small muted" style={{ marginTop: 4 }}>Avec les deux cartes bonus, chaque bandit programme 4 actions.</div>}
    </div>
    <div className="field">
      <SpeedSelect value={s.speed} onChange={(v) => set({ ...s, speed: v })} />
      <div className="small muted" style={{ marginTop: 4 }}>Rythme normal : 1 min pour programmer, 20 s pour révéler chaque carte (35 s en 4e). À la fin du temps, les cartes sont tirées au hasard ou révélées automatiquement.</div>
    </div>
    </>
  ),
  phaseLabel: (r) => `${r.level === "4e" ? "4e · " : "2nde · "}${r.phase === "end" ? "Terminée" : `${PHASE[r.phase]}${r.round ? ` · M${r.round}` : ""}`}`,
  summary: (r) =>
    r.phase === "lobby"
      ? `${r.players.length}/${r.maxPlayers} joueurs`
      : r.phase === "end"
        ? r.draw ? "Partie nulle" : `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}`
        : `${r.players.filter((p) => p.status !== "eliminated").length} bandits à bord · ${r.cars.length - 1} wagons`,
  panel: (r, act, busy) => (
    <>
      {r.phase !== "end" && <StepTimer timer={r.timer} serverNow={r.serverNow} speed={r.speed} lobby={r.phase === "lobby"} canManage act={act} />}
      <div className="card row between">
        <span className="small">Pour projeter la partie au tableau pendant que les élèves jouent sur leur téléphone :</span>
        <Link className="btn" href={`/admin/train/${r.id}/ecran`} target="_blank">📺 Écran de classe</Link>
      </div>
      {(r.phase === "lobby" || r.phase === "end") && (
        <div className="card row between">
          <span className="small">
            🧪 Partie de test : dès qu'un joueur est dans la salle, les places libres ({Math.max(0, r.maxPlayers - r.players.length)}) sont prises par des IA qui jouent toutes seules.
          </span>
          <button className="btn secondary" disabled={busy || !r.players.some((p) => !p.bot)} onClick={() => act({ action: "startBots" })}>🤖 Lancer avec des IA</button>
        </div>
      )}
      {r.phase !== "lobby" && <TrainBoard room={r} />}
      {r.phase === "planning" && (
        <div className="card row between">
          <span className="small">
            Prêts : {r.players.filter((p) => p.status !== "eliminated" && p.ready).length} / {r.players.filter((p) => p.status !== "eliminated").length}
          </span>
          <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "autoPlan" })}>🎲 Programmer au hasard pour les retardataires</button>
        </div>
      )}
      {r.phase === "resolving" && r.turn && (
        <div className="card row between">
          <span className="small">Au tour de <b>{nameOf(r, r.turn.playerId)}</b> de révéler sa carte {r.turn.pass + 1} ({r.stepIndex + 1}/{r.stepCount})</span>
          <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "reveal" })}>⏭️ Révéler à sa place</button>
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
