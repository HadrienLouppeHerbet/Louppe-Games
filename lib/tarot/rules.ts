import type { GameDef } from "../gameApi.ts";
import { advance, backToLobby, bid, createRoom, join, kick, leave, nextRound, play, replaySolo, startGame, summarize, viewFor, voteSkip, waits, type Room } from "./logic.ts";

export const rules: Omit<GameDef<Room>, "repo"> = {
  defaultName: "Table",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, lives: Number(b.lives) || undefined }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    bid: (r, pid, b) => bid(r, pid, Number(b.bid)),
    play: (r, pid, b) => play(r, pid, b.card === undefined || b.card === null ? null : Number(b.card), typeof b.high === "boolean" ? b.high : undefined),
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

export { waits, advance };
