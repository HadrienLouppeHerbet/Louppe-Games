"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { DEFAULT_MINUTES, DEFAULT_TARGET, listRes, MAX_PLAYERS, MIN_PLAYERS, type RoomView } from "@/lib/alpage/logic";

const nameOf = (r: RoomView, id: string | null) => r.players.find((p) => p.id === id)?.name ?? "?";

const def: AdminDef<RoomView, { target: number; minutes: number; fill: boolean }> = {
  slug: "alpage",
  title: "🏔️ Terres d'Alpage",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 4,
  defaults: { target: DEFAULT_TARGET, minutes: DEFAULT_MINUTES, fill: false },
  fields: (s, set) => (
    <>
      <div className="field">
        <label>Points pour gagner</label>
        <select value={s.target} onChange={(e) => set({ ...s, target: Number(e.target.value) })}><option value={8}>8 (partie courte)</option><option value={10}>10 (partie normale)</option></select>
      </div>
      <div className="field">
        <label>Durée au plus ({s.minutes ? `${s.minutes} min` : "sans limite"})</label>
        <input type="range" min={0} max={120} step={5} value={s.minutes} onChange={(e) => set({ ...s, minutes: Number(e.target.value) })} />
        <p className="small muted" style={{ margin: "4px 0 0" }}>À la fin du temps, on finit le tour de table et le plus de points gagne.</p>
      </div>
      <div className="field"><label className="check"><input type="checkbox" checked={s.fill} onChange={(e) => set({ ...s, fill: e.target.checked })} /> Compléter la table avec des robots</label></div>
    </>
  ),
  phaseLabel: (r) => (r.phase === "lobby" ? "En attente" : r.phase === "end" ? "Terminée" : r.turn === 0 ? "Mise en place" : `Tour ${r.turn}`),
  summary: (r) =>
    r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs · ${r.target} points${r.minutes ? ` · ${r.minutes} min` : ""}` : r.phase === "end" ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}` : `Tour de ${nameOf(r, r.current)}`,
  panel: (r) =>
    r.phase === "lobby" ? null : (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Joueurs</h3>
        <table className="tally">
          <tbody>
            {[...r.players].sort((a, b) => b.points - a.points).map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{p.name}{p.away ? " 💤" : ""}</td>
                <td className="small muted">{p.res ? listRes(p.res, "fr") : ""}</td>
                <td className="small">{p.houses.length} ham. · {p.cities.length} vil. · {p.roads.length} ch.</td>
                <td className="num"><b>{p.points}</b> pts</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ margin: 0 }}>Exclure un joueur pendant la partie : un robot prend sa place.</p>
      </div>
    ),
};

export default function AdminAlpage() {
  return <SimpleAdmin def={def} />;
}
