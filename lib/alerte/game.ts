import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, JOBS, KINDS, LEVELS, waits, type Room } from "./logic.ts";

/** Jeu coopératif : même résultat et même place pour toute la table. */
export const repo = createRepo<Room>("alerte", (r, now) => advance(r, now), (r) =>
  r.players.map((p) => {
    const j = p.job ? JOBS[p.job].name : "?", l = LEVELS[r.level].name, n = `${r.solved.length}/${KINDS.length}`;
    return { name: p.name, result: r.won ? "win" : "lose", detail: `${j} · ${l[0]} · ${n} solutions`, detailEn: `${j} · ${l[1]} · ${n} solutions`, place: r.won ? 1 : 2 };
  }), waits);

export const alerteGame: GameDef<Room> = { ...rules, repo };
