/** Ce qui a changé entre deux états reçus : sert aux animations et aux sons (components/veilleurs/). */
import type { RoomView } from "./logic.ts";

export type Effect =
  | { k: "hit"; path: number; n: number }
  | { k: "beat" | "strike"; path: number; foe: string; at: number }
  | { k: "move" | "push" | "come"; path: number }
  | { k: "boss" | "card" | "buy" | "fire" | "night" | "turn" | "win" | "lose" }
  | { k: "lamps"; n: number }
  | { k: "courage"; id: string; n: number };

type View = Pick<RoomView, "phase" | "turns" | "won" | "lamps" | "foes" | "fire" | "turn" | "current" | "night"> & { players: Pick<RoomView["players"][number], "id" | "courage" | "played">[] };

export function changes(a: View, b: View, me: string): Effect[] {
  const out: Effect[] = [];
  const mine = b.current === me && (a.current !== me || a.turns !== b.turns);
  // début de partie, ou nouvelle partie : rien à comparer
  if (a.phase !== "play" || b.turns < a.turns) return b.phase === "play" && mine ? [{ k: "turn" }] : [];
  const lamps = b.lamps - a.lamps;
  a.foes.forEach((f, path) => {
    const g = b.foes[path];
    if (f && g?.kind !== f.kind) out.push({ k: "beat", path, foe: f.kind, at: f.at });
    if (g && f?.kind !== g.kind) out.push(g.kind === "boss" ? { k: "boss" } : { k: "come", path });
    if (!f || g?.kind !== f.kind) return;
    if (g.hp < f.hp) out.push({ k: "hit", path, n: f.hp - g.hp });
    if (g.at < f.at) out.push({ k: "move", path });
    if (g.at > f.at) out.push(lamps < 0 ? { k: "strike", path, foe: f.kind, at: f.at } : { k: "push", path });
  });
  if (lamps) out.push({ k: "lamps", n: lamps });
  for (const p of b.players) {
    const old = a.players.find((x) => x.id === p.id);
    if (old && old.courage !== p.courage) out.push({ k: "courage", id: p.id, n: p.courage - old.courage });
  }
  if (b.phase === "end") return [...out, { k: b.won ? "win" : "lose" }];
  if (a.turns === b.turns) {
    const played = (v: View) => v.players.reduce((n, p) => n + p.played.length, 0);
    if (played(b) > played(a)) out.push({ k: "card" });
    if (b.turn.bought > a.turn.bought) out.push({ k: "buy" });
  } else out.push({ k: "night" });
  if (a.fire?.card !== b.fire?.card) out.push({ k: "fire" });
  if (mine) out.push({ k: "turn" });
  return out;
}
