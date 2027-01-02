import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "train",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => p.loot.reduce((a, b) => a + b, 0));
    return r.players.map((p, i) => ({
      name: p.name,
      place: places[i],
      result: r.draw ? "draw" : r.winners.includes(p.id) ? "win" : "lose",
      detail: `💰 ${p.loot.reduce((a, b) => a + b, 0)} $`,
      detailEn: `💰 ${p.loot.reduce((a, b) => a + b, 0)}`,
    }));
  },
  waits,
);

export const trainGame: GameDef<Room> = { ...rules, repo };
