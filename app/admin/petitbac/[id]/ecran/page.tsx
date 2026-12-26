"use client";
/** Petit Bac : écran de classe (la lettre, puis les réponses à vérifier ensemble). */
import { nameOf, PartyScreen, Scores } from "@/components/party/Shell";
import { Answers, Banner, Cast, gained, grid, Podium, Sign, Tile, Time, useCat } from "@/components/petitbac/Stage";
import type { RoomView } from "@/lib/petitbac/logic";

export default function PetitBacScreen() {
  const cat = useCat();
  return (
    <PartyScreen<RoomView> slug="petitbac" tools={(r, act) => r.phase !== "lobby" && r.phase !== "end" && <button className="btn secondary small" onClick={() => act({ action: "skip" })}>⏭ Étape suivante</button>}>
      {(r) => r.phase === "end" ? <section><Podium room={r} /></section> : r.phase === "write" ? (
        <section className="pb-play">
          <div className="pb-left"><Sign letter={r.letter} /><Time room={r} icon /><p className={`pb-note ${r.stopBy ? "stop" : ""}`}>{r.stopBy ? `${nameOf(r, r.stopBy)} a buzzé !` : `Lettre ${r.round} sur ${r.rounds}`}</p></div>
          <div className="pb-tiles names" style={grid(r.cats.length)}>{r.cats.map((c) => <Tile key={c} name={cat(c).name} />)}</div>
          <Cast room={r} />
        </section>
      ) : (
        <section className="pb-check pb-points">
          <Banner room={r} title={r.phase === "vote" ? cat(r.cats[r.cat]).name : `Les points en ${r.letter}`} sub={r.phase === "vote" ? `Case ${r.cat + 1} sur ${r.cats.length}` : `Lettre ${r.round} sur ${r.rounds}`} />
          {r.phase === "vote" ? <Answers room={r} /> : <div className="pt-card pb-all"><Scores room={r} note={(id) => <em>+{gained(r, id)}</em>} /></div>}
        </section>
      )}
    </PartyScreen>
  );
}
