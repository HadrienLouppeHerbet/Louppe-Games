import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, points, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "alpage",
  (r, now) => advance(r, now),
  (r) => {
    const pts = r.players.map((p) => points(r, p, true));
    const places = placesBy(pts, (n) => n);
    return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${pts[i]} pts`, detailEn: `${pts[i]} pts`, place: places[i] }));
  },
  waits,
);

export const alpageGame: GameDef<Room> = { ...rules, repo };
