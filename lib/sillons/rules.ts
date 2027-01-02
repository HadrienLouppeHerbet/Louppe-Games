import type { GameDef } from "../gameApi.ts";
import { advance, back, backToLobby, createRoom, discard, join, kick, leave, letPass, play, replaySolo, riposte, startGame, summarize, viewFor, waits, type Room } from "./logic.ts";

type Act = GameDef<Room>["playerActions"][string];
/** toute action du joueur montre qu'il est là */
const here = (f: Act): Act => (r, pid, b) => {
  back(r, pid);
  f(r, pid, b);
};

export const rules: Omit<GameDef<Room>, "repo"> = {
  defaultName: "Table",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, goal: Number(b.goal) || undefined, fill: b.fill === true }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    play: here((r, pid, b) => play(r, pid, Number(b.card), typeof b.target === "string" ? b.target : undefined)),
    discard: here((r, pid, b) => discard(r, pid, Number(b.card))),
    letPass: here((r, pid) => letPass(r, pid)),
    riposte: here((r, pid) => riposte(r, pid)),
    replay: (r, pid) => replaySolo(r, pid),
  },
  hostActions: ["start", "lobby", "kick"],
  adminActions: {
    start: (r) => startGame(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
  },
};

export { waits, advance };
