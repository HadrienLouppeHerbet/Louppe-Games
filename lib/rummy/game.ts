import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "rummy",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => p.total, true); // le moins de points gagne
    return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.total} pts`, detailEn: `${p.total} pts`, place: places[i] }));
  },
  waits,
);

export const rummyGame: GameDef<Room> = { ...rules, repo };
