import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { act, advance, back, backToLobby, choose, createRoom, DATA, endTurn, go, goalText, join, kick, leave, light, pick, replaySolo, scoreOf, skipBots, startGame, summarize, viewFor, type Opt, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "affreux",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => scoreOf(r, p));
    return r.players.map((p, i) => {
      const n = p.villain ? DATA[p.villain].name : ["?", "?"];
      return { name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${n[0]} · but ${goalText(p)}`, detailEn: `${n[1]} · goal ${goalText(p)}`, place: places[i] };
    });
  },
  waits,
);

type Act = GameDef<Room>["playerActions"][string];
/** toute action du joueur montre qu'il est là */
const here = (f: Act): Act => (r, pid, b) => {
  back(r, pid);
  f(r, pid, b);
};
const str = (x: unknown) => (typeof x === "string" ? x : undefined);
const opt = (b: Record<string, unknown>): Opt => ({
  card: str(b.card), pest: str(b.pest), ally: str(b.ally), target: str(b.target),
  spot: typeof b.spot === "number" ? b.spot : undefined,
  cards: Array.isArray(b.cards) ? b.cards.filter((c): c is string => typeof c === "string").slice(0, 20) : undefined,
});

export const affreuxGame: GameDef<Room> = {
  repo,
  defaultName: "Table",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, fill: b.fill === true }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    pick: here((r, pid, b) => pick(r, pid, b.villain)),
    go: here((r, pid, b) => go(r, pid, b.spot)),
    act: here((r, pid, b) => act(r, pid, b.slot, opt(b))),
    choose: here((r, pid, b) => choose(r, pid, b.card, b.spot)),
    light: here((r, pid) => light(r, pid)),
    end: here((r, pid) => endTurn(r, pid)),
    skip: (r, pid) => skipBots(r, pid),
    replay: (r, pid) => replaySolo(r, pid),
  },
  hostActions: ["start", "lobby", "kick"],
  adminActions: {
    start: (r) => startGame(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
  },
};
