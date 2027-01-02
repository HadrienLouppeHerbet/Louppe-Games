import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, pointsOf, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "sillons",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => pointsOf(r, p));
    return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.km} sillons · ${pointsOf(r, p)} pts`, detailEn: `${p.km} furrows · ${pointsOf(r, p)} pts`, place: places[i] }));
  },
  waits,
);

export const sillonsGame: GameDef<Room> = { ...rules, repo };
