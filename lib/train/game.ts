import type { GameDef } from "../gameApi.ts";
import { placesBy } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { advance, autoPlan, replaySolo, setSpeed, timerAdd, timerPause, timerResume, timerSkip, reveal, backToLobby, startWithBots, chooseAvatar, createRoom, join, kick, leave, program, startGame, summarize, viewFor, type Card, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "train",
  (r, now) => advance(r, now),
  (r) => {
    const places = placesBy(r.players, (p) => p.loot.reduce((a, b) => a + b, 0));
    return r.players.map((p, i) => ({
      name: p.name,
      place: places[i],
      result: r.draw ? "draw" : r.winners.includes(p.id) ? "win" : "lose",
      detail: `💰 ${p.loot.reduce((a, b) => a + b, 0)} $`,
      detailEn: `💰 ${p.loot.reduce((a, b) => a + b, 0)}`,
    }));
  },
);

export const trainGame: GameDef<Room> = {
  repo,
  defaultName: "Train",
  screenKey: (id) => `train:screen:${id}`,
  create: (b, name) =>
    createRoom({ name, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, reflex: b.reflex === true, horse: b.horse === true, level: String(b.level ?? "2nd"), speed: b.speed }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    program: (r, pid, b) => program(r, pid, (Array.isArray(b.plan) ? b.plan : []) as Card[]),
    reveal: (r, pid, b) => reveal(r, pid, Date.now(), String(b.answer ?? "")),
    avatar: (r, pid, b) => chooseAvatar(r, pid, String(b.avatar ?? "")),
    replay: (r, pid) => replaySolo(r, pid),
  },
  hostActions: ["start", "startBots", "lobby", "kick", "timerPause", "timerResume", "timerAdd", "timerSkip", "speed"],
  adminActions: {
    start: (r) => startGame(r),
    startBots: (r) => startWithBots(r),
    autoPlan: (r) => autoPlan(r),
    reveal: (r) => reveal(r, null),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
    timerPause: (r) => timerPause(r),
    timerResume: (r) => timerResume(r),
    timerAdd: (r) => timerAdd(r),
    timerSkip: (r) => timerSkip(r),
    speed: (r, b) => setSpeed(r, b.speed),
  },
};
