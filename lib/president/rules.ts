import type { GameDef } from "../gameApi.ts";
import { advance, back, backToLobby, createRoom, give, join, kick, leave, nextRound, pass, play, replaySolo, startGame, summarize, viewFor, voteSkip, waits, type Room } from "./logic.ts";

type Act = GameDef<Room>["playerActions"][string];
/** toute action du joueur montre qu'il est là */
const here = (f: Act): Act => (r, pid, b) => {
  back(r, pid);
  f(r, pid, b);
};
const nums = (x: unknown) => (Array.isArray(x) ? x.map(Number) : []);

export const rules: Omit<GameDef<Room>, "repo"> = {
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

export { waits, advance };
