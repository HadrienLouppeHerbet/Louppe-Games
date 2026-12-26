"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { nameOf, Scores, ScreenLink } from "@/components/party/Shell";
import { CatPick } from "@/components/petitbac/CatPick";
import { Rows } from "@/components/petitbac/Play";
import { useCat } from "@/components/petitbac/Stage";
import { DEFAULT_CATS, DEFAULT_ROUNDS, MAX_PLAYERS, MAX_ROUNDS, MIN_PLAYERS, type RoomView } from "@/lib/petitbac/logic";

function Vote({ room, act, busy }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; busy: boolean }) {
  const cat = useCat();
  return <div className="card stack"><b>{cat(room.cats[room.cat]).name} en {room.letter}</b><Rows room={room} buttons={(r) => <button className="btn ghost small" disabled={busy} onClick={() => act({ action: "judge", target: r.id, ok: r.refused })}>{r.refused ? "Accepter" : "Refuser"}</button>} /></div>;
}
const def: AdminDef<RoomView, { rounds: number; cats: string[]; custom: string }> = {
  slug: "petitbac", title: "📝 Petit Bac", roomWord: "salle", minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, defaultPlayers: 6,
  defaults: { rounds: DEFAULT_ROUNDS, cats: DEFAULT_CATS, custom: "" },
  fields: (s, set) => (
    <>
      <div className="field"><label>Nombre de lettres ({s.rounds})</label><input type="range" min={1} max={MAX_ROUNDS} value={s.rounds} onChange={(e) => set({ ...s, rounds: Number(e.target.value) })} /><p className="small muted" style={{ margin: "4px 0 0" }}>Compte 3 à 4 min par lettre.</p></div>
      <div className="field"><CatPick value={s} set={(c) => set({ ...s, ...c })} /></div>
    </>
  ),
  phaseLabel: (r) => (r.phase === "lobby" ? "En attente" : r.phase === "end" ? "Terminée" : `Lettre ${r.round}/${r.rounds}`),
  summary: (r) => (r.phase === "lobby" ? `${r.players.length}/${r.maxPlayers} joueurs · ${r.rounds} lettres` : r.phase === "end" ? `🏆 ${r.winners.map((w) => nameOf(r, w)).join(", ")}` : `${r.letter} · ${{ write: "écriture", vote: "vérification", scores: "points" }[r.phase]}`),
  panel: (r, act, busy) => (
    <>
      <ScreenLink slug="petitbac" id={r.id} />
      {r.phase !== "lobby" && r.phase !== "end" && <div className="card row"><button className="btn secondary small" disabled={busy} onClick={() => act({ action: "skip" })}>⏭ Étape suivante</button><button className="btn ghost small" disabled={busy} onClick={() => act({ action: "stop" })}>🏁 Finir la partie</button></div>}
      {r.phase === "vote" && <Vote room={r} act={act} busy={busy} />}
      {r.phase !== "lobby" && <div className="card"><Scores room={r} note={(id) => (r.phase === "write" ? <em>{r.filled?.[id] ?? 0}/{r.cats.length}</em> : null)} /></div>}
    </>
  ),
};
export default function AdminPetitBac() { return <SimpleAdmin def={def} />; }
