"use client";
import "./admin-rummy.css";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import AdminHands from "@/components/rummy/AdminHands";
import { nameOf } from "@/components/rummy/Cards";
import { MAX_PLAYERS, MIN_PLAYERS, rankLabel, roundName, roundNameLower, TOTAL_ROUNDS, type RoomView } from "@/lib/rummy/logic";

const PHASE: Record<string, string> = { lobby: "En attente", draw: "En jeu", discard: "En jeu", roundEnd: "Fin de manche", end: "Terminée" };

const def: AdminDef<RoomView, { rounds: number }> = {
  slug: "rummy",
  title: "👑 Five Crowns",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 4,
  defaults: { rounds: TOTAL_ROUNDS },
  fields: (s, set) => (
    <div className="field">
      <label>Nombre de manches ({s.rounds})</label>
      <input type="range" min={1} max={TOTAL_ROUNDS} value={s.rounds} onChange={(e) => set({ ...s, rounds: Number(e.target.value) })} />
      <p className="small muted" style={{ margin: "4px 0 0" }}>
        De la manche du 3 (3 cartes) à la {roundNameLower(s.rounds)} ({s.rounds + 2} cartes). Partie complète : {TOTAL_ROUNDS} manches (environ 45 min).
      </p>
    </div>
  ),
  phaseLabel: (r) => (r.phase === "lobby" || r.phase === "end" ? PHASE[r.phase] : `${roundName(r.round)} (${r.round}/${r.rounds})`),
  summary: (r) =>
    r.phase === "lobby"
      ? `${r.players.length}/${r.maxPlayers} joueurs · ${r.rounds} manches`
      : r.phase === "end"
        ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}`
        : `Joker : ${rankLabel(r.wildRank)} · tour de ${nameOf(r, r.current)}`,
  panel: (r, act, busy) =>
    r.phase === "lobby" ? null : (
      <>
      <AdminHands room={r} />
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Scores</h3>
        <table className="tally">
          <tbody>
            {[...r.players].sort((a, b) => a.total - b.total).map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{p.name}</td>
                <td className="small muted">{p.cards} cartes</td>
                <td className="num"><b>{p.total}</b> pts</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.phase === "roundEnd" && <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "next" })}>⏩ Manche suivante maintenant</button>}
      </div>
      </>
    ),
};

export default function AdminRummy() {
  return <SimpleAdmin def={def} />;
}
