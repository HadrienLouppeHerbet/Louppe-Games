import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { GameError } from "../imposter/logic.ts";
import { createRoom, join, play, reset, resign, start, view, type Room } from "./logic.ts";

export const repo = createRepo<Room>("chess", undefined, r =>
  r.players.filter(p => !p.bot).map(p => ({
    name: p.name, result: !r.winner ? "draw" : p.id === r.winner ? "win" : "lose",
    detail: r.reason, place: !r.winner ? undefined : p.id === r.winner ? 1 : 2
  })));

function remove(r: Room, id: string) {
  if (r.phase === "play") throw new GameError("Abandonne la partie avant de quitter.");
  r.players = r.players.filter(p => p.id !== id);
  reset(r);
}

export const chessGame: GameDef<Room> = {
  repo, defaultName: "Échiquier", create: (b, name) => createRoom(name, b.autoStart !== false),
  summarize: r => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: 2, phase: r.phase, solo: r.solo }),
  view, join, leave: remove,
  playerActions: {
    move: play, resign,
    replay: r => {
      if (!r.solo || r.phase !== "end") throw new GameError("Revanche indisponible.");
      start(r);
    }
  },
  hostActions: ["start", "kick", "lobby"],
  adminActions: {
    start, kick: (r, b) => remove(r, String(b.target)),
    lobby: r => {
      if (r.phase === "play") throw new GameError("Termine la partie avant de revenir au salon.");
      reset(r);
    }
  }
};

