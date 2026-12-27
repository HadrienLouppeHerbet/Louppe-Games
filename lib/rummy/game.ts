import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, back, replaySolo, backToLobby, createRoom, discard, draw, join, kick, leave, nextRound, startGame, summarize, viewFor, voteSkip, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "rummy",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => p.total, true); // le moins de points gagne
    return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.total} pts`, detailEn: `${p.total} pts`, place: places[i] }));
  },
  waits,
);

export const rummyGame: GameDef<Room> = {
  repo,
  defaultName: "Table",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, rounds: Number(b.rounds) || undefined }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    draw: (r, pid, b) => (back(r, pid), draw(r, pid, b.from === "discard" ? "discard" : "deck")),
    discard: (r, pid, b) => (back(r, pid), discard(r, pid, Number(b.card), b.goOut === true, Date.now(), Array.isArray(b.order) ? b.order.map(Number) : [])),
    replay: (r, pid) => replaySolo(r, pid),
    skip: (r, pid) => voteSkip(r, pid),
  },
  hostActions: ["start", "lobby", "kick"],
  adminActions: {
    start: (r) => startGame(r),
    next: (r) => nextRound(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
  },
};
