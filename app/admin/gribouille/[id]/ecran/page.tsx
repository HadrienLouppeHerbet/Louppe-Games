"use client";
/** Gribouille : écran de classe, le dessin en grand. Le mot n'y est jamais montré avant la fin du tour. */
import { Feed, Gallery, Mask, Result } from "@/components/gribouille/Play";
import Sketch from "@/components/gribouille/Sketch";
import { EndBoard, nameOf, PartyScreen, Scores } from "@/components/party/Shell";
import type { RoomView } from "@/lib/gribouille/logic";

export default function GribouilleScreen() {
  return (
    <PartyScreen<RoomView> slug="gribouille" tools={(r, act) => <>
      {r.phase === "draw" && <button className="btn secondary small" onClick={() => act({ action: "wipe" })}>🧽 Effacer</button>}
      {r.phase !== "lobby" && r.phase !== "end" && <button className="btn secondary small" onClick={() => act({ action: "skip" })}>⏭ Passer</button>}
    </>}>
      {(r) => r.phase === "end" ? <section style={{ overflowY: "auto" }}><EndBoard room={r} winners={r.winners}><Gallery room={r} /></EndBoard></section> : (
        <section className="pt-wide">
          <div>
            {r.phase === "pick" ? <div className="screen-banner"><div className="screen-big">⏳ {nameOf(r, r.drawer)} choisit un mot…</div></div> : r.phase === "reveal" ? <Result room={r} /> : <div className="gb-word"><span>{nameOf(r, r.drawer)} dessine</span><Mask mask={r.mask ?? ""} /></div>}
            {r.phase !== "pick" && <Sketch roomId={r.id} k={r.draw} live={r.phase === "draw"} />}
          </div>
          <div><div className="pt-card"><Feed room={r} /></div><div className="pt-card"><Scores room={r} note={(id) => id === r.drawer ? <em>✏️</em> : r.found.some((f) => f.id === id) ? <em>✅</em> : null} /></div></div>
        </section>
      )}
    </PartyScreen>
  );
}
