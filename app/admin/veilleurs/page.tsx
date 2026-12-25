"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { BEASTS, HEROES, LEVEL_IDS, LEVELS, MAX_PLAYERS, MIN_PLAYERS, PATHS, type LevelId, type RoomView } from "@/lib/veilleurs/logic";

const nameOf = (r: RoomView, id: string | null) => r.players.find((p) => p.id === id)?.name ?? "?";

const def: AdminDef<RoomView, { fill: boolean; level: LevelId }> = {
  slug: "veilleurs",
  title: "🏮 Les Veilleurs du Val",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 4,
  defaults: { fill: false, level: "douce" },
  fields: (s, set) => (
    <>
      <div className="field">
        <label htmlFor="ve-level">Difficulté</label>
        <select id="ve-level" value={s.level} onChange={(e) => set({ ...s, level: e.target.value as LevelId })}>{LEVEL_IDS.map((l) => <option key={l} value={l}>{LEVELS[l].e} {LEVELS[l].name[0]}</option>)}</select>
      </div>
      <div className="field"><label className="check"><input type="checkbox" checked={s.fill} onChange={(e) => set({ ...s, fill: e.target.checked })} /> Compléter la table avec des robots</label></div>
    </>
  ),
  phaseLabel: (r) => ({ lobby: "En attente", pick: "Choix des héros", play: "En cours", end: "Terminée" })[r.phase],
  summary: (r) => `${LEVELS[r.level].name[0]} · ${r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs` : r.phase === "end" ? (r.won ? "🌅 gagné" : "🌫️ perdu") : `🏮 ${r.lamps}/${r.maxLamps} · créatures ${r.beaten}/${r.total}`}`,
  panel: (r) =>
    r.phase === "lobby" ? null : (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>🏮 {r.lamps}/{r.maxLamps} lanternes · {r.beaten}/{r.total} créatures dispersées</h3>
        <div className="small">{r.foes.map((f, i) => f && <div key={i}>{PATHS[i].e} {BEASTS[f.kind].e} {BEASTS[f.kind].name[0]} : force {f.hp}, à {f.at} pas du village</div>)}</div>
        <table className="tally">
          <tbody>
            {r.players.map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{nameOf(r, p.id)}{p.away ? " 💤" : ""}</td>
                <td>{p.hero ? `${HEROES[p.hero].e} ${HEROES[p.hero].name[0]}` : "…"}</td>
                <td className="num">❤️ {p.courage}</td>
                <td className="num">🔆 {p.lit}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ margin: 0 }}>Exclure un joueur pendant la partie : un robot prend sa place.</p>
      </div>
    ),
};

export default function AdminVeilleurs() {
  return <SimpleAdmin def={def} />;
}
