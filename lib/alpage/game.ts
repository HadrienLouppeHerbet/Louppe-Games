import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, answerOffer, back, backToLobby, bankTrade, buyCard, closeOffer, createRoom, discard, endTurn, join, kick, leave, makeOffer, moveWolf, placeCity, placeHouse, placeRoad, playCard, points, replaySolo, roll, startGame, steal, summarize, viewFor, type Card, waits, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "alpage",
  (r, now) => advance(r, now),
  (r) => {
    const pts = r.players.map((p) => points(r, p, true));
    const places = placesBy(pts, (n) => n);
    return r.players.map((p, i) => ({ name: p.name, result: r.winners.includes(p.id) ? "win" : "lose", detail: `${pts[i]} pts`, detailEn: `${pts[i]} pts`, place: places[i] }));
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
const actions: Record<string, Act> = {
  house: (r, pid, b) => placeHouse(r, pid, Number(b.at)),
  road: (r, pid, b) => placeRoad(r, pid, Number(b.at)),
  city: (r, pid, b) => placeCity(r, pid, Number(b.at)),
  card: (r, pid) => buyCard(r, pid),
  roll: (r, pid) => roll(r, pid),
  discard: (r, pid, b) => discard(r, pid, nums(b.give)),
  wolf: (r, pid, b) => moveWolf(r, pid, Number(b.at)),
  steal: (r, pid, b) => steal(r, pid, String(b.from ?? "")),
  play: (r, pid, b) => playCard(r, pid, String(b.card ?? "") as Card, nums(b.pick)),
  bank: (r, pid, b) => bankTrade(r, pid, Number(b.give), Number(b.get)),
  offer: (r, pid, b) => makeOffer(r, pid, nums(b.give), nums(b.get)),
  answer: (r, pid, b) => answerOffer(r, pid, b.ok === true),
  close: (r, pid, b) => closeOffer(r, pid, b.with ? String(b.with) : null),
  endTurn: (r, pid) => endTurn(r, pid),
  replay: (r, pid) => replaySolo(r, pid),
};

export const alpageGame: GameDef<Room> = {
  repo,
  defaultName: "Table",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, target: Number(b.target), minutes: b.minutes === undefined ? undefined : Number(b.minutes), fill: b.fill === true }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: Object.fromEntries(Object.entries(actions).map(([k, f]) => [k, here(f)])),
  hostActions: ["start", "lobby", "kick"],
  adminActions: {
    start: (r) => startGame(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
  },
};
