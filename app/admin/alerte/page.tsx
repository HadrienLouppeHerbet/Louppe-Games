"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { DANGERS, JOBS, KINDS, LEVEL_IDS, LEVELS, MAX, MAX_PLAYERS, MIN_PLAYERS, PLACES, type LevelId, type RoomView } from "@/lib/alerte/logic";

const def: AdminDef<RoomView, { fill: boolean; level: LevelId }> = {
  slug: "alerte",
  title: "📻 Alerte au Val",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 4,
  defaults: { fill: false, level: "calme" },
  fields: (s, set) => (
    <>
      <div className="field">
        <label htmlFor="vz-level">Difficulté</label>
        <select id="vz-level" value={s.level} onChange={(e) => set({ ...s, level: e.target.value as LevelId })}>{LEVEL_IDS.map((l) => <option key={l} value={l}>{LEVELS[l].e} {LEVELS[l].name[0]}</option>)}</select>
      </div>
      <div className="field"><label className="check"><input type="checkbox" checked={s.fill} onChange={(e) => set({ ...s, fill: e.target.checked })} /> Compléter la table avec des robots</label></div>
    </>
  ),
  phaseLabel: (r) => ({ lobby: "En attente", pick: "Choix des métiers", play: "En cours", end: "Terminée" })[r.phase],
  summary: (r) => `${LEVELS[r.level].name[0]} · ${r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs` : r.phase === "end" ? (r.won ? "🌈 gagné" : "💔 perdu") : `❤️ ${r.hearts}/${r.maxHearts} · solutions ${r.solved.length}/${KINDS.length}`}`,
  panel: (r) =>
    r.phase === "lobby" ? null : (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>❤️ {r.hearts}/{r.maxHearts} · 📦 {r.deck} cartes · solutions : {KINDS.map((k) => `${DANGERS[k].e} ${r.solved.includes(k) ? "✅" : "…"}`).join("  ")}</h3>
        <div className="small">Lieux au niveau {MAX} : {Object.keys(r.danger).filter((p) => r.danger[p] === MAX).map((p) => PLACES[p].name[0]).join(", ") || "aucun"}</div>
        <table className="tally">
          <tbody>
            {r.players.map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{p.name}{p.away ? " 💤" : ""}</td>
                <td>{p.job ? `${JOBS[p.job].e} ${JOBS[p.job].name}` : "…"}</td>
                <td>{PLACES[p.at].name[0]}</td>
                <td className="num">🛠️ {p.fixed}</td>
                <td className="num">💡 {p.solved}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ margin: 0 }}>Exclure un joueur pendant la partie : un robot prend sa place.</p>
      </div>
    ),
};

export default function AdminAlerte() {
  return <SimpleAdmin def={def} />;
}
