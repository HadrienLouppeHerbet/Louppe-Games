"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { cardOf, DATA, MAX_PLAYERS, MIN_PLAYERS, type RoomView } from "@/lib/affreux/logic";

const nameOf = (r: RoomView, id: string | null) => r.players.find((p) => p.id === id)?.name ?? "?";

const def: AdminDef<RoomView, { fill: boolean }> = {
  slug: "affreux",
  title: "😈 Les Affreux",
  roomWord: "table",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 3,
  defaults: { fill: false },
  fields: (s, set) => <div className="field"><label className="check"><input type="checkbox" checked={s.fill} onChange={(e) => set({ fill: e.target.checked })} /> Compléter la table avec des robots</label></div>,
  phaseLabel: (r) => ({ lobby: "En attente", pick: "Choix des affreux", play: "En cours", end: "Terminée" })[r.phase],
  summary: (r) => (r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs` : r.phase === "end" ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}` : `Tour de ${nameOf(r, r.current)}`),
  panel: (r) =>
    r.phase === "lobby" ? null : (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Joueurs</h3>
        <table className="tally">
          <tbody>
            {r.players.map((p) => (
              <tr key={p.id}>
                <td>{r.current === p.id ? "▶ " : ""}{p.name}{p.away ? " 💤" : ""}</td>
                <td>{p.villain ? DATA[p.villain].name[0] : "…"}</td>
                <td className="small muted">{p.villain && r.hands?.[p.id].map((c) => cardOf(p.villain!, c).name[0]).join(", ")}</td>
                <td className="num">but <b>{p.progress}</b> / 4</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ margin: 0 }}>Exclure un joueur pendant la partie : un robot prend sa place.</p>
      </div>
    ),
};

export default function AdminAffreux() {
  return <SimpleAdmin def={def} />;
}
