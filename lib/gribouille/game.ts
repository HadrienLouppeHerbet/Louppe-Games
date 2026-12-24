import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, choose, createRoom, guess, join, leave, lobby, skip, start, stop, summarize, viewFor, wipe, type Room } from "./logic.ts";

export const repo = createRepo<Room>("gribouille", (r, now) => advance(r, now), (r) => {
  const places = placesBy(r.players, (p) => p.score);
  return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.score} pts`, detailEn: `${p.score} pts`, place: places[i] }));
});
export const gribouilleGame: GameDef<Room> = {
  repo, defaultName: "Atelier", summarize, view: viewFor, join, leave: (r, id) => leave(r, id),
  create: (b, name) => createRoom({ ...b, name }),
  playerActions: { choose: (r, pid, b) => choose(r, pid, Number(b.index)), guess: (r, pid, b) => guess(r, pid, b.text) },
  hostActions: ["start", "lobby", "kick", "skip", "wipe", "stop"],
  adminActions: { start: (r) => start(r), lobby, kick: (r, b) => leave(r, String(b.target ?? "")), skip: (r) => skip(r), wipe, stop },
};
