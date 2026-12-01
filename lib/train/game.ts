import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, autoPlan, reveal, backToLobby, startWithBots, chooseAvatar, createRoom, join, kick, leave, program, startGame, summarize, viewFor, type Card, type Room } from "./logic.ts";

export const repo = createRepo<Room>(
  "train",
  (r, now) => advance(r, now),
  (r) =>
    r.players.map((p) => ({
      name: p.name,
      result: r.draw ? "draw" : r.winners.includes(p.id) ? "win" : "lose",
      detail: `💰 ${p.loot.reduce((a, b) => a + b, 0)} $`,
      detailEn: `💰 $${p.loot.reduce((a, b) => a + b, 0)}`,
    })),
);

export const trainGame: GameDef<Room> = {
  repo,
  defaultName: "Train",
  screenKey: (id) => `train:screen:${id}`,
  create: (b, name) =>
    createRoom({ name, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, reflex: b.reflex === true, horse: b.horse === true, level: String(b.level ?? "2nd") }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    program: (r, pid, b) => program(r, pid, (Array.isArray(b.plan) ? b.plan : []) as Card[]),
    reveal: (r, pid, b) => reveal(r, pid, Date.now(), String(b.answer ?? "")),
    avatar: (r, pid, b) => chooseAvatar(r, pid, String(b.avatar ?? "")),
  },
  adminActions: {
    start: (r) => startGame(r),
    startBots: (r) => startWithBots(r),
    autoPlan: (r) => autoPlan(r),
    reveal: (r) => reveal(r, null),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    lobby: (r) => backToLobby(r),
  },
};
