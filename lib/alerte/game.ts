import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, back, backToLobby, build, createRoom, drop, endTurn, give, JOBS, join, kick, KINDS, leave, LEVELS, move, pick, replaySolo, skipBots, solve, startGame, summarize, treat, use, viewFor, waits, type Room } from "./logic.ts";

/** Jeu coopératif : même résultat et même place pour toute la table. */
export const repo = createRepo<Room>("alerte", (r, now) => advance(r, now), (r) =>
  r.players.map((p) => {
    const j = p.job ? JOBS[p.job].name : "?", l = LEVELS[r.level].name, n = `${r.solved.length}/${KINDS.length}`;
    return { name: p.name, result: r.won ? "win" : "lose", detail: `${j} · ${l[0]} · ${n} solutions`, detailEn: `${j} · ${l[1]} · ${n} solutions`, place: r.won ? 1 : 2 };
  }), waits);

type Act = GameDef<Room>["playerActions"][string];
/** toute action du joueur montre qu'il est là */
const here = (f: Act): Act => (r, pid, b) => {
  back(r, pid);
  f(r, pid, b);
};

export const alerteGame: GameDef<Room> = {
  repo,
  defaultName: "Équipe de secours",
  create: (b, name) => createRoom({ name, speed: b.speed, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, fill: b.fill === true, level: b.level }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    pick: here((r, pid, b) => pick(r, pid, b.job)),
    move: here((r, pid, b) => move(r, pid, b.to)),
    treat: here((r, pid) => treat(r, pid)),
    solve: here((r, pid, b) => solve(r, pid, b.kind)),
    build: here((r, pid, b) => build(r, pid, b.card)),
    give: here((r, pid, b) => give(r, pid, b.card, b.to)),
    use: here((r, pid, b) => use(r, pid, b.card, b.place)),
    drop: here((r, pid, b) => drop(r, pid, b.card)),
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
