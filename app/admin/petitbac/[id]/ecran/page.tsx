"use client";
/** Petit Bac : écran de classe (la lettre, puis les réponses à vérifier ensemble). */
import { EndBoard, nameOf, PartyScreen, Scores } from "@/components/party/Shell";
import { Rows, useCat } from "@/components/petitbac/Play";
import type { RoomView } from "@/lib/petitbac/logic";

export default function PetitBacScreen() {
  const cat = useCat();
  return (
    <PartyScreen<RoomView> slug="petitbac" tools={(r, act) => r.phase !== "lobby" && r.phase !== "end" && <button className="btn secondary small" onClick={() => act({ action: "skip" })}>⏭ Étape suivante</button>}>
      {(r) => r.phase === "end" ? <section style={{ overflowY: "auto" }}><EndBoard room={r} winners={r.winners} /></section> : r.phase === "write" ? (
        <section className="pb-board"><div className="pb-letter">{r.letter}</div><ul>{r.cats.map((c) => <li key={c}>{cat(c).icon} {cat(c).name}</li>)}</ul><div className="screen-big">{r.stopBy ? `✋ ${nameOf(r, r.stopBy)} a dit « Stop ! »` : `Lettre ${r.round} sur ${r.rounds}`}</div></section>
      ) : (
        <section className="pt-wide">
          <div className="pt-card" style={{ overflowY: "auto" }}>{r.phase === "vote" ? <><div className="screen-big">{cat(r.cats[r.cat]).icon} {cat(r.cats[r.cat]).name} en {r.letter}</div><Rows room={r} /></> : <><div className="screen-big">Points de la lettre {r.letter}</div><ul className="pb-rows">{r.players.map((p) => <li key={p.id}><span><b>{nameOf(r, p.id)}</b><small>{(r.lines[p.id] ?? []).filter((l) => l.pts).map((l) => l.text).join(", ") || "—"}</small></span><strong>+{(r.lines[p.id] ?? []).reduce((n, l) => n + l.pts, 0)}</strong></li>)}</ul></>}</div>
          <div><div className="pt-card"><Scores room={r} /></div></div>
        </section>
      )}
    </PartyScreen>
  );
}
