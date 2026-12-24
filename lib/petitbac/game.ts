import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, contest, createRoom, draft, halt, join, judge, leave, lobby, ready, skip, start, stop, summarize, viewFor, type Room } from "./logic.ts";

export const repo = createRepo<Room>("petitbac", advance, (r) => {
  const places = placesBy(r.players, (p) => p.score);
  return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.score} pts`, detailEn: `${p.score} pts`, place: places[i] }));
});
export const petitbacGame: GameDef<Room> = {
  repo, defaultName: "Copie", summarize, view: viewFor, join, leave: (r, id) => leave(r, id),
  create: (b, name) => createRoom({ ...b, name }),
  playerActions: {
    draft: (r, pid, b) => draft(r, pid, b.answers, b.round), done: (r, pid, b) => stop(r, pid, b.answers),
    contest: (r, pid, b) => contest(r, pid, String(b.target ?? ""), b.cat), ready: (r, pid) => ready(r, pid),
  },
  hostActions: ["start", "lobby", "kick", "skip", "stop", "judge"],
  adminActions: { start: (r) => start(r), lobby, kick: (r, b) => leave(r, String(b.target ?? "")), skip: (r) => skip(r), stop: halt, judge: (r, b) => judge(r, String(b.target ?? ""), b.ok === true) },
};
