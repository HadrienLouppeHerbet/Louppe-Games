"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { TITLES } from "@/components/president/Cards";
import { DEFAULT_ROUNDS, MAX_PLAYERS, MIN_PLAYERS, valueOf, VALUES, type RoomView } from "@/lib/president/logic";

const nameOf = (r: RoomView, id: string | null) => r.players.find((p) => p.id === id)?.name ?? "?";

const def: AdminDef<RoomView, { rounds: number; fill: boolean }> = {
  slug: "president",
  title: "🎩 Président",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 5,
  defaults: { rounds: DEFAULT_ROUNDS, fill: false },
  fields: (s, set) => (
    <>
      <div className="field">
        <label>Nombre de manches ({s.rounds})</label>
        <input type="range" min={1} max={12} value={s.rounds} onChange={(e) => set({ ...s, rounds: Number(e.target.value) })} />
        <p className="small muted" style={{ margin: "4px 0 0" }}>Compte environ 4 min par manche.</p>
      </div>
      <div className="field"><label className="check"><input type="checkbox" checked={s.fill} onChange={(e) => set({ ...s, fill: e.target.checked })} /> Compléter la table avec des robots</label></div>
    </>
  ),
  phaseLabel: (r) => (r.phase === "lobby" ? "En attente" : r.phase === "end" ? "Terminée" : `Manche ${r.round}/${r.rounds}`),
  summary: (r) => (r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs · ${r.rounds} manches` : r.phase === "end" ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}` : r.current ? `Tour de ${nameOf(r, r.current)}${r.revolution ? " · 🔥 révolution" : ""}` : "Entre deux tas"),
  panel: (r) =>
    r.phase === "lobby" ? null : (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Joueurs</h3>
        <table className="tally">
          <tbody>
            {[...r.players].sort((a, b) => b.points - a.points).map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{p.title ? `${TITLES[p.title].icon} ` : ""}{p.name}{p.away ? " 💤" : ""}</td>
                <td className="small muted">{p.hand?.map((c) => VALUES[valueOf(c)]).join(" ")}</td>
                <td className="num"><b>{p.points}</b> pts</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ margin: 0 }}>Exclure un joueur pendant la partie : un robot prend sa place.</p>
      </div>
    ),
};

export default function AdminPresident() {
  return <SimpleAdmin def={def} />;
}
