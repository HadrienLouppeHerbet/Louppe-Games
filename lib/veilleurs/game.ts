import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, back, backToLobby, buy, createRoom, endTurn, give, HEROES, hit, join, kick, leave, LEVELS, pick, play, playAll, refresh, replaySolo, skipBots, startGame, summarize, take, viewFor, waits, type Room } from "./logic.ts";

/** Jeu coopératif : même résultat et même place pour toute la table. */
export const repo = createRepo<Room>("veilleurs", (r, now) => advance(r, now), (r) =>
  r.players.map((p) => {
    const h = p.hero ? HEROES[p.hero].name[0] : "?", l = LEVELS[r.level].name;
    return { name: p.name, result: r.won ? "win" : "lose", detail: `${h} · ${l[0]} · ${r.beaten}/${r.total} créatures`, detailEn: `${h} · ${l[1]} · ${r.beaten}/${r.total} creatures`, place: r.won ? 1 : 2 };
  }), waits);

type Act = GameDef<Room>["playerActions"][string];
/** toute action du joueur montre qu'il est là */
const here = (f: Act): Act => (r, pid, b) => {
  back(r, pid);
  f(r, pid, b);
};

export const veilleursGame: GameDef<Room> = {
  repo,
  defaultName: "Veillée",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, fill: b.fill === true, level: b.level }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    pick: here((r, pid, b) => pick(r, pid, b.hero)),
    play: here((r, pid, b) => play(r, pid, b.card, b.or === true)),
    playAll: here((r, pid) => playAll(r, pid)),
    hit: here((r, pid, b) => hit(r, pid, b.path)),
    buy: here((r, pid, b) => buy(r, pid, b.card)),
    refresh: here((r, pid) => refresh(r, pid)),
    give: here((r, pid, b) => give(r, pid, b.card)),
    take: here((r, pid) => take(r, pid)),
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
