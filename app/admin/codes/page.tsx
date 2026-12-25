"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { Bubble, Grid, Log } from "@/components/codes/Play";
import { ScreenLink } from "@/components/party/Shell";
import { ListsButton, WordPick } from "@/components/party/Words";
import { MAX_PLAYERS, MIN_PLAYERS, SIZE, TEAMS, type RoomView } from "@/lib/codes/logic";
import { CODE_PACKS } from "@/lib/party/words";

const def: AdminDef<RoomView, { packs: string[]; custom: string }> = {
  slug: "codes", title: "🦊 Mission Codée", roomWord: "salle", minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, defaultPlayers: 8, tools: <ListsButton />,
  defaults: { packs: ["general"], custom: "" },
  fields: (s, set) => <div className="field"><WordPick all={CODE_PACKS} value={s} set={(w) => set({ ...s, ...w })} min={SIZE} /></div>,
  phaseLabel: (r) => (r.phase === "lobby" ? "En attente" : r.phase === "end" ? "Terminée" : `${TEAMS[r.team].emoji} ${TEAMS[r.team].fr}`),
  summary: (r) => (r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs` : r.phase === "end" ? `🏆 ${TEAMS[r.winner!].fr}` : `Mots restants : 🦊 ${r.remaining[0]} · 🦉 ${r.remaining[1]}${r.clue ? ` · « ${r.clue.word} » ${r.clue.n}` : ""}`),
  panel: (r, act, busy) => (
    <>
      <ScreenLink slug="codes" id={r.id} />
      {r.phase !== "lobby" && <div className="card stack pt-codes"><p className="small muted" style={{ margin: 0 }}>Ici, tu vois toutes les couleurs : ne projette pas cette page, utilise l'écran de classe.</p>{([0, 1] as const).map((k) => <p key={k} style={{ margin: 0 }}><b>{TEAMS[k].emoji} {TEAMS[k].fr}</b> : {r.players.filter((p) => p.team === k).map((p) => p.name + (p.captain ? " (chef)" : "")).join(", ")}</p>)}<Bubble room={r} /><Grid room={r} /><Log room={r} />{r.phase !== "end" && <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "skip" })}>⏭ Passer ce tour</button>}</div>}
    </>
  ),
};
export default function AdminCodes() { return <SimpleAdmin def={def} />; }
