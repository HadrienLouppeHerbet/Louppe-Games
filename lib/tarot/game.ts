import { rules } from "./rules.ts";
import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, rankScore, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "tarot",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, rankScore);
    return r.players.map((p, i) => {
      const lives = Math.max(0, p.lives);
      return {
        name: p.name,
        result: r.winners.includes(p.id) ? "win" : "lose",
        detail: p.outRound === null ? `${lives} vie${lives > 1 ? "s" : ""}` : `éliminé manche ${p.outRound}`,
        detailEn: p.outRound === null ? `${lives} ${lives === 1 ? "life" : "lives"}` : `out in round ${p.outRound}`,
        place: places[i],
      };
    });
  },
  waits,
);

export const tarotGame: GameDef<Room> = { ...rules, repo };
