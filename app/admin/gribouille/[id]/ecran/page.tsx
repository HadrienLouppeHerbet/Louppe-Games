"use client";
/** Gribouille : écran de classe, le dessin en grand sur la palissade. Le mot n'y est jamais montré avant la fin du tour. */
import { Board, Crowd, End, Feed, Mask, Result, Word } from "@/components/gribouille/Fence";
import Sketch, { Paper } from "@/components/gribouille/Sketch";
import { nameOf, PartyScreen } from "@/components/party/Shell";
import type { RoomView } from "@/lib/gribouille/logic";

export default function GribouilleScreen() {
  return (
    <PartyScreen<RoomView> slug="gribouille" tools={(r, act) => <>
      {r.phase === "draw" && <button className="btn secondary small" onClick={() => act({ action: "wipe" })}>Effacer le dessin</button>}
      {r.phase !== "lobby" && r.phase !== "end" && <button className="btn secondary small" onClick={() => act({ action: "skip" })}>Passer ce tour</button>}
    </>}>
      {(r) => r.phase === "end" ? <End room={r} /> : (
        <section className={`gb-wall gb-class ${r.phase}`}>
          <Crowd room={r} cap={r.players.length > 5 ? 6 : 4} />
          {r.phase === "pick" ? <Paper className="gb-pick"><h2>{nameOf(r, r.drawer)} choisit un mot…</h2></Paper> : (
            <>
              <Sketch roomId={r.id} k={r.draw} live={r.phase === "draw"} />
              {r.phase === "reveal" ? (r.word && <Word before="C'était" word={r.word} />) : <Mask mask={r.mask ?? ""} drawer={r.players.find((p) => p.id === r.drawer)} />}
              {r.phase === "reveal" && <Result room={r} />}
            </>
          )}
          <div className="pt-card gb-list l"><Board room={r} /></div>
          <div className="pt-card gb-list r"><h3>Les réponses</h3><Feed room={r} /></div>
        </section>
      )}
    </PartyScreen>
  );
}
