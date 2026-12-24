import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, createRoom, giveClue, join, leave, lobby, pickTeam, skip, start, summarize, TEAMS, viewFor, volunteer, vote, type Room } from "./logic.ts";

export const repo = createRepo<Room>("codes", advance, (r) =>
  r.players.filter((p) => p.team !== null).map((p) => {
    const won = p.team === r.winner, team = TEAMS[p.team!];
    return { name: p.name, result: won ? "win" : "lose", detail: `${team.emoji} ${team.fr}`, detailEn: `${team.emoji} ${team.en}`, place: won ? 1 : 2 };
  }));
export const codesGame: GameDef<Room> = {
  repo, defaultName: "Mission", summarize, view: viewFor, join, leave: (r, id) => leave(r, id),
  create: (b, name) => createRoom({ ...b, name }),
  playerActions: {
    team: (r, pid, b) => pickTeam(r, pid, b.team), captain: (r, pid, b) => volunteer(r, pid, b.on === true),
    clue: (r, pid, b) => giveClue(r, pid, b.word, b.n), vote: (r, pid, b) => vote(r, pid, b.card),
  },
  hostActions: ["start", "lobby", "kick", "skip"],
  adminActions: { start: (r) => start(r), lobby, kick: (r, b) => leave(r, String(b.target ?? "")), skip: (r) => skip(r) },
};
