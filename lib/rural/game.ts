import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import {
  advance, autoTeams, backToLobby, chooseTerritory, createRoom, endGame, extend, join, kick, leave, moveToTeam, pause, renameTeam, resume,
  skipPhase, startGame, startWithBots, submitPlan, summarize, viewFor, vote, withdrawPlan, type Room,
} from "./logic.ts";

export const repo = createRepo<Room>(
  "rural",
  (r, now) => advance(r, now),
  (r) =>
    r.players.map((p) => {
      const t = r.teams.find((x) => x.id === p.teamId);
      const place = Math.max(0, r.ranking.indexOf(p.teamId ?? "")) + 1;
      const detail = t ? `${t.symbol} ${t.name} · ${place}${place === 1 ? "re" : "e"} · ${t.score.toFixed(1)} pts` : undefined;
      return { name: p.name, result: r.winners.includes(p.teamId ?? "") ? "win" : "lose", detail, detailEn: detail };
    }),
);

export const ruralGame: GameDef<Room> = {
  repo,
  defaultName: "Rural Empire",
  create: (b, name) =>
    createRoom({ name, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart === true, teams: b.teams, rounds: b.rounds, discussion: b.discussion, vote: b.vote }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    plan: (r, pid, b) => submitPlan(r, pid, b.buildings),
    territory: (r, pid, b) => chooseTerritory(r, pid, String(b.team ?? ""), String(b.territory ?? "")),
    withdraw: (r, pid) => withdrawPlan(r, pid),
    vote: (r, pid, b) => vote(r, pid, String(b.choice ?? "")),
  },
  adminActions: {
    start: (r) => startGame(r),
    startBots: (r) => startWithBots(r),
    lobby: (r) => backToLobby(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    autoTeams: (r) => autoTeams(r),
    move: (r, b) => moveToTeam(r, String(b.target ?? ""), String(b.team ?? "")),
    rename: (r, b) => renameTeam(r, String(b.team ?? ""), String(b.name ?? "")),
    territory: (r, b) => chooseTerritory(r, null, String(b.team ?? ""), String(b.territory ?? "")),
    pause: (r) => pause(r),
    resume: (r) => resume(r),
    skip: (r) => skipPhase(r),
    extend: (r, b) => extend(r, Number(b.seconds ?? 30)),
    finish: (r) => endGame(r),
  },
};
