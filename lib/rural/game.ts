import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import {
  lobbyRules, addTeam, advance, approve, autoTeams, pickTeam, removeTeam, backToLobby, chooseTerritory, createRoom, endGame, join, kick, leave, moveToTeam, nextPhase, pause, place,
  propose, renameTeam, resume, timerAdd, timerPause, timerResume, setEvent, setMapVariant, setSettings, soloNext, soloReplay, spreadTerritories, startGame, startWithBots, summarize, unplace,
  viewFor, vote, withdraw, type Room,
} from "./logic.ts";

export const repo = createRepo<Room>(
  "rural",
  (r, now) => advance(r, now),
  (r) =>
    r.players.map((p) => {
      const t = r.teams.find((x) => x.id === p.teamId);
      const place = Math.max(0, r.ranking.indexOf(p.teamId ?? "")) + 1;
      const detail = t ? `${t.symbol} ${t.name} · ${place}${place === 1 ? "re" : "e"} · ${Math.round(t.score)} pts` : undefined;
      return { name: p.name, result: r.winners.includes(p.teamId ?? "") ? "win" : "lose", detail, detailEn: detail, place: t ? place : undefined };
    }),
);

export const ruralGame: GameDef<Room> = {
  repo,
  defaultName: "Rural Empire",
  create: (b, name) =>
    createRoom({ name, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart === true, teams: b.teams, rounds: b.rounds, maxPurchases: b.maxPurchases, speed: b.speed }),
  summarize,
  view: viewFor,
  join: (r, name) => join(r, name),
  leave,
  playerActions: {
    team: (r, pid, b) => pickTeam(r, pid, String(b.team ?? "")),
    territory: (r, pid, b) => chooseTerritory(r, pid, String(b.team ?? ""), String(b.territory ?? "")),
    plan: (r, pid, b) => propose(r, pid, b.buildings),
    withdraw: (r, pid) => withdraw(r, pid),
    vote: (r, pid, b) => vote(r, pid, String(b.choice ?? "")),
    place: (r, pid, b) => place(r, pid, String(b.item ?? ""), Number(b.cell), b.dir === "y" ? "y" : "x", b.flip === true),
    unplace: (r, pid, b) => unplace(r, pid, String(b.item ?? "")),
    approve: (r, pid) => approve(r, pid),
    soloNext: (r, pid) => soloNext(r, pid),
    soloReplay: (r, pid) => soloReplay(r, pid),
  },
  hostActions: ["lobbyRules", "start", "startBots", "lobby", "kick", "next", "addTeam", "removeTeam", "timerPause", "timerResume", "timerAdd", "timerSkip", "speed"],
  adminActions: {
    lobbyRules: (r, b) => lobbyRules(r, { rounds: b.rounds, maxPurchases: b.maxPurchases }),
    start: (r) => startGame(r),
    startBots: (r) => startWithBots(r),
    lobby: (r) => backToLobby(r),
    kick: (r, b) => kick(r, String(b.target ?? "")),
    autoTeams: (r) => autoTeams(r),
    move: (r, b) => moveToTeam(r, String(b.target ?? ""), String(b.team ?? "")),
    addTeam: (r) => addTeam(r),
    removeTeam: (r, b) => removeTeam(r, String(b.team ?? "")),
    rename: (r, b) => renameTeam(r, String(b.team ?? ""), String(b.name ?? "")),
    territory: (r, b) => chooseTerritory(r, null, String(b.team ?? ""), String(b.territory ?? "")),
    spread: (r) => spreadTerritories(r),
    map: (r, b) => setMapVariant(r, String(b.team ?? ""), b.variant),
    settings: (r, b) => setSettings(r, b as { rounds?: unknown; maxPurchases?: unknown; teamChoice?: unknown }),
    event: (r, b) => setEvent(r, String(b.event ?? "")),
    next: (r) => nextPhase(r),
    pause: (r) => pause(r),
    resume: (r) => resume(r),
    finish: (r) => endGame(r),
    timerPause: (r) => timerPause(r),
    timerResume: (r) => timerResume(r),
    timerAdd: (r) => timerAdd(r),
    timerSkip: (r) => nextPhase(r),
    speed: (r, b) => setSettings(r, { speed: b.speed }),
  },
};
