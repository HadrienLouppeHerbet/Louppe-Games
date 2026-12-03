import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, replaySolo, sendChat, backToLobby, createRoom, discard, draw, join, kick, leave, nextRound, startGame, summarize, viewFor, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "rummy",
  (r, now) => advance(r, now),
  (r) => r.players.map((p) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.total} pts`, detailEn: `${p.total} pts` })),
);

export const rummyGame: GameDef<Room> = {
  repo,
  defaultName: "Table",
  create: (b, name) => createRoom({ name, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, rounds: Number(b.rounds) || undefined }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    draw: (r, pid, b) => draw(r, pid, b.from === "discard" ? "discard" : "deck"),
    discard: (r, pid, b) => discard(r, pid, Number(b.card), b.goOut === true, Date.now(), Array.isArray(b.order) ? b.order.map(Number) : []),
    replay: (r, pid) => replaySolo(r, pid),
    chat: (r, pid, b) => sendChat(r, pid, String(b.text ?? "")),
  },
  hostActions: ["start", "lobby", "kick"],
  adminActions: {
    start: (r) => startGame(r),
    next: (r) => nextRound(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
  },
};
