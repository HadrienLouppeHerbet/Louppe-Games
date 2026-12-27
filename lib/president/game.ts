import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, back, backToLobby, createRoom, give, join, kick, leave, nextRound, pass, play, replaySolo, startGame, summarize, viewFor, voteSkip, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "president",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => p.points);
    return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.points} pts`, detailEn: `${p.points} pts`, place: places[i] }));
  },
  waits,
);

type Act = GameDef<Room>["playerActions"][string];
/** toute action du joueur montre qu'il est là */
const here = (f: Act): Act => (r, pid, b) => {
  back(r, pid);
  f(r, pid, b);
};
const nums = (x: unknown) => (Array.isArray(x) ? x.map(Number) : []);

export const presidentGame: GameDef<Room> = {
  repo,
  defaultName: "Table",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, rounds: Number(b.rounds) || undefined, fill: b.fill === true }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    play: here((r, pid, b) => play(r, pid, nums(b.cards))),
    pass: here((r, pid) => pass(r, pid)),
    give: here((r, pid, b) => give(r, pid, nums(b.cards))),
    skip: here((r, pid) => voteSkip(r, pid)),
    replay: (r, pid) => replaySolo(r, pid),
  },
  hostActions: ["start", "lobby", "kick"],
  adminActions: {
    start: (r) => startGame(r),
    next: (r) => nextRound(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
  },
};
