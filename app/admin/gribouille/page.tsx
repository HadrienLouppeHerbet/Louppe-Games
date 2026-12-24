"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { nameOf, Scores, ScreenLink } from "@/components/party/Shell";
import Sketch from "@/components/gribouille/Sketch";
import { Choice, ListsButton, WordPick } from "@/components/party/Words";
import { DEFAULT_ROUNDS, MAX_PLAYERS, MIN_PLAYERS, type RoomView } from "@/lib/gribouille/logic";
import { PACKS } from "@/lib/party/words";

const def: AdminDef<RoomView, { rounds: number; packs: string[]; custom: string }> = {
  slug: "gribouille", title: "🎨 Gribouille", roomWord: "salle", minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, defaultPlayers: 8, tools: <ListsButton />,
  defaults: { rounds: DEFAULT_ROUNDS, packs: ["facile"], custom: "" },
  fields: (s, set) => (
    <>
      <div className="field"><label>Chacun dessine</label><Choice label="Durée" value={s.rounds} set={(rounds) => set({ ...s, rounds })} options={[[1, "1 fois"], [2, "2 fois"], [3, "3 fois"], [0, "10 dessins"]]} /><p className="small muted" style={{ margin: "4px 0 0" }}>Compte un peu plus d'une minute par dessin. « 10 dessins » : environ 12 min, pour une classe entière.</p></div>
      <div className="field"><WordPick all={PACKS} value={s} set={(w) => set({ ...s, ...w })} min={10} /></div>
    </>
  ),
  phaseLabel: (r) => (r.phase === "lobby" ? "En attente" : r.phase === "end" ? "Terminée" : `Dessin ${r.turn}/${r.turns}`),
  summary: (r) => (r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs` : r.phase === "end" ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}` : `${nameOf(r, r.drawer)} dessine${r.word ? ` « ${r.word.split("|")[0]} »` : "…"}`),
  panel: (r, act, busy) => (
    <>
      <ScreenLink slug="gribouille" id={r.id} />
      {r.phase !== "lobby" && r.phase !== "end" && (
        <div className="card stack">
          <div className="row between"><b>{nameOf(r, r.drawer)} {r.word ? `dessine « ${r.word.replace("|", " / ")} »` : "choisit un mot"}</b><span className="row">
            <button className="btn secondary small" disabled={busy || r.phase !== "draw"} onClick={() => act({ action: "wipe" })}>🧽 Effacer le dessin</button>
            <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "skip" })}>⏭ Passer ce tour</button>
            <button className="btn ghost small" disabled={busy} onClick={() => act({ action: "stop" })}>🏁 Finir la partie</button></span></div>
          {r.phase !== "pick" && <Sketch roomId={r.id} k={r.draw} live={r.phase === "draw"} />}
        </div>
      )}
      {r.phase !== "lobby" && <div className="card"><Scores room={r} /></div>}
    </>
  ),
};
export default function AdminGribouille() { return <SimpleAdmin def={def} />; }
