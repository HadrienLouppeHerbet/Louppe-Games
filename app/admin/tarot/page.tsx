"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { nameOf } from "@/components/tarot/Cards";
import { cardName, DEFAULT_LIVES, MAX_LIVES, MAX_PLAYERS, MIN_LIVES, MIN_PLAYERS, type RoomView } from "@/lib/tarot/logic";

const PHASE: Record<string, string> = { lobby: "En attente", end: "Terminée" };

const def: AdminDef<RoomView, { lives: number }> = {
  slug: "tarot",
  title: "🃏 Tarot africain",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 4,
  defaults: { lives: DEFAULT_LIVES },
  fields: (s, set) => (
    <div className="field">
      <label>Vies de chacun au départ ({s.lives})</label>
      <input type="range" min={MIN_LIVES} max={MAX_LIVES} value={s.lives} onChange={(e) => set({ ...s, lives: Number(e.target.value) })} />
      <p className="small muted" style={{ margin: "4px 0 0" }}>10 minutes au plus (15 au tempo tranquille, aucune limite en « sans limite ») : le dernier en vie gagne, ou celui qui a le plus de vies à la fin du temps.</p>
    </div>
  ),
  phaseLabel: (r) => PHASE[r.phase] ?? `Manche ${r.round} (${r.cards} carte${r.cards > 1 ? "s" : ""})`,
  summary: (r) =>
    r.phase === "lobby"
      ? `${r.players.length}/${r.maxPlayers} joueurs · ${r.startLives} vies`
      : r.phase === "end"
        ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}`
        : r.current
          ? `${r.phase === "bid" ? "Annonce" : "Tour"} de ${nameOf(r, r.current)}`
          : `${r.players.filter((p) => !p.out).length} joueurs en vie`,
  panel: (r, act, busy) =>
    r.phase === "lobby" ? null : (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Joueurs</h3>
        <table className="tally">
          <tbody>
            {[...r.players].sort((a, b) => Number(a.out) - Number(b.out) || b.lives - a.lives).map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{p.name}</td>
                <td className="small muted">{p.out ? "éliminé" : p.hand?.map((c) => cardName(c)).join(" · ")}</td>
                <td className="small">{p.bid === null ? "" : `${p.tricks}/${p.bid} plis`}</td>
                <td className="num"><b>{p.lives}</b> ❤️</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.phase === "roundEnd" && <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "next" })}>⏩ Manche suivante maintenant</button>}
      </div>
    ),
};

export default function AdminTarot() {
  return <SimpleAdmin def={def} />;
}
