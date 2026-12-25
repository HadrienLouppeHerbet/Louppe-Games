/** Ce qui s'entend dans les jeux d'action (Grand Prix, Dog Shepherd, animalerie, Tag-Tag). Fonctions pures, testées dans tests/sound.test.ts. */
import type { Cue } from "./engine.ts";
import type { Kart } from "../kart/sim.ts";
import type { Game as DogGame, GameEvent } from "../dogshepherd/sim.ts";
import type { Game as ShopGame } from "../animalerie/game.ts";
import type { View as TagView } from "../tagtag/game.ts";

/* ---------------------------------- Grand Prix ---------------------------------- */

export type KartMark = { count: number; item: boolean; boost: number; spin: number; bump: number; shield: number; lap: number; done: boolean };
export const kartMark = (time: number, k: Kart): KartMark => ({ count: Math.max(0, Math.ceil(-time)), item: !!k.item, boost: k.boost, spin: k.spin, bump: k.bump, shield: k.shield, lap: k.lap, done: k.finish !== null });
/** `rank` : ma place, pour l'arrivée. */
export function kartCues(a: KartMark, b: KartMark, rank: number): Cue[] {
  if (b.count !== a.count) return b.count > 3 || b.count > a.count ? [] : [b.count ? "tick" : "go"];
  if (b.done) return a.done ? [] : [rank === 1 ? "win" : "round"];
  const out: Cue[] = [];
  if (b.spin > a.spin + 0.3) out.push("spin");
  else if (b.bump > a.bump + 0.2) out.push("thud");
  if (b.boost > a.boost + 0.25) out.push("boost");
  if (b.item && !a.item) out.push("pickup");
  else if (!b.item && a.item && !out.includes("boost")) out.push("use");
  if (b.lap > a.lap && b.lap > 0) out.push("lap");
  return out;
}

/* ---------------------------------- Dog Shepherd ---------------------------------- */

const DOG: Partial<Record<GameEvent["type"], Cue>> = { bark: "bark", gate: "pop", gateDone: "good", boom: "boom", penned: "baa", stun: "spin", wolf: "howl", wolfFled: "relight", tired: "dull" };
export const dogCues = (ev: GameEvent[]): Cue[] => ev.flatMap((e): Cue[] => {
  const c = e.type === "killed" ? (e.by === "wolf" ? "growl" : undefined) : DOG[e.type];
  return c ? [c] : [];
});
/** Fin de partie ; `team` : mon équipe (duel). */
export function dogEnd(o: NonNullable<DogGame["over"]>, team: number | null): Cue {
  if (team !== null) return o.winner == null ? "round" : o.winner === team ? "win" : "lose";
  return o.saved === o.total ? "win" : o.saved ? "round" : "lose";
}

/* ---------------------------------- Ma petite animalerie ---------------------------------- */

const SHOP: Record<ShopGame["events"][number]["k"], Cue> = { take: "take", drop: "drop", coin: "buy", pay: "clink", build: "levelup", clean: "clean", sale: "clink" };
export const shopCues = (ev: ShopGame["events"]): Cue[] => ev.map((e) => SHOP[e.k]);

/* ---------------------------------- Tag-Tag ---------------------------------- */

export type TagFrame = { room: Pick<TagView, "phase" | "cat" | "until" | "round"> & { players: { n: number; pts: number }[] }; me: number; now: number };
export function tagCues(a: TagFrame, b: TagFrame): Cue[] {
  const r = b.room, was = a.room, left = (f: TagFrame) => Math.ceil((f.room.until - f.now) / 1000);
  if (r.phase !== was.phase) {
    if (r.phase === "ready") return [was.phase === "wait" || was.phase === "end" ? "start" : "page"];
    if (r.phase === "play") return ["go"];
    if (r.phase === "break") return ["round"];
    if (r.phase === "end") {
      const top = Math.max(...r.players.map((p) => p.pts)), best = r.players.filter((p) => p.pts === top);
      return [best.length === r.players.length ? "round" : best.some((p) => p.n === b.me) ? "win" : "lose"];
    }
    return [];
  }
  if (r.phase === "wait") return r.players.length > was.players.length ? ["pop"] : [];
  if (r.phase === "play" && r.cat !== was.cat) return [r.cat === b.me || was.cat === b.me ? "tag" : "pop"];
  return (r.phase === "ready" || r.phase === "play") && r.round === was.round && left(b) < left(a) && left(b) > 0 && left(b) <= (r.phase === "ready" ? 3 : 5) ? ["tick"] : [];
}
