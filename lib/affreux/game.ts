import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, DATA, goalText, scoreOf, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "affreux",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => scoreOf(r, p));
    return r.players.map((p, i) => {
      const n = p.villain ? DATA[p.villain].name : ["?", "?"];
      return { name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${n[0]} · but ${goalText(p)}`, detailEn: `${n[1]} · goal ${goalText(p)}`, place: places[i] };
    });
  },
  waits,
);

export const affreuxGame: GameDef<Room> = { ...rules, repo };
