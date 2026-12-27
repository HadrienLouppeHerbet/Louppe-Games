import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, back, backToLobby, createRoom, discard, join, kick, leave, letPass, play, pointsOf, replaySolo, riposte, startGame, summarize, viewFor, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "sillons",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => pointsOf(r, p));
    return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${p.km} sillons · ${pointsOf(r, p)} pts`, detailEn: `${p.km} furrows · ${pointsOf(r, p)} pts`, place: places[i] }));
  },
  waits,
);

type Act = GameDef<Room>["playerActions"][string];
/** toute action du joueur montre qu'il est là */
const here = (f: Act): Act => (r, pid, b) => {
  back(r, pid);
  f(r, pid, b);
};

export const sillonsGame: GameDef<Room> = {
  repo,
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
