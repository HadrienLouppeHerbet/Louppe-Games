"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { GOALS, kindOf, MAX_PLAYERS, MIN_PLAYERS, NAMES, type RoomView } from "@/lib/sillons/logic";

const nameOf = (r: RoomView, id: string | null) => r.players.find((p) => p.id === id)?.name ?? "?";

const def: AdminDef<RoomView, { goal: number; fill: boolean }> = {
  slug: "sillons",
  title: "🚜 Mille Sillons",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 4,
  defaults: { goal: 0, fill: false },
  fields: (s, set) => (
    <>
      <div className="field">
        <label>Longueur de la course</label>
        <select value={s.goal} onChange={(e) => set({ ...s, goal: Number(e.target.value) })}>
          <option value={0}>Automatique, selon le nombre de joueurs</option>
          {GOALS.map((g) => <option key={g} value={g}>{g} sillons</option>)}
        </select>
      </div>
      <div className="field"><label className="check"><input type="checkbox" checked={s.fill} onChange={(e) => set({ ...s, fill: e.target.checked })} /> Compléter la table avec des robots</label></div>
    </>
  ),
  phaseLabel: (r) => (r.phase === "lobby" ? "En attente" : r.phase === "end" ? "Terminée" : "En course"),
  summary: (r) => (r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs · ${r.goal} sillons` : r.phase === "end" ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}` : r.current ? `Tour de ${nameOf(r, r.current)}` : "Attaque en cours"),
  panel: (r) =>
    r.phase === "lobby" ? null : (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Joueurs</h3>
        <table className="tally">
          <tbody>
            {[...r.players].sort((a, b) => b.km - a.km).map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{p.name}{p.away ? " 💤" : ""}</td>
                <td className="small muted">{p.hand?.map((c) => NAMES[kindOf(c)][0]).join(", ")}</td>
                <td className="num"><b>{p.km}</b> / {r.goal}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ margin: 0 }}>Exclure un joueur pendant la partie : un robot prend sa place.</p>
      </div>
    ),
};

export default function AdminSillons() {
  return <SimpleAdmin def={def} />;
}
