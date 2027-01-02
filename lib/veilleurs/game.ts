import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, HEROES, LEVELS, waits, type Room } from "./logic.ts";

/** Jeu coopératif : même résultat et même place pour toute la table. */
export const repo = createRepo<Room>("veilleurs", (r, now) => advance(r, now), (r) =>
  r.players.map((p) => {
    const h = p.hero ? HEROES[p.hero].name[0] : "?", l = LEVELS[r.level].name;
    return { name: p.name, result: r.won ? "win" : "lose", detail: `${h} · ${l[0]} · ${r.beaten}/${r.total} créatures`, detailEn: `${h} · ${l[1]} · ${r.beaten}/${r.total} creatures`, place: r.won ? 1 : 2 };
  }), waits);

export const veilleursGame: GameDef<Room> = { ...rules, repo };
