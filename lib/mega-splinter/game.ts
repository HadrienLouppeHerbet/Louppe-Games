import type { GameDef } from "../gameApi.ts";
import { createRepo } from "../rooms.ts";
import { advance, choose, createRoom, input, join, leave, lobby, replaySolo, start, summarize, view, type Room } from "./logic.ts";
import { SLUG } from "./track.ts";

export const megaSplinter: GameDef<Room> = {
  repo: createRepo<Room>(SLUG, advance),
  defaultName: "Mega Splinter",
  create: (b, name) => createRoom(name, b.maxPlayers, b.autoStart !== false),
  summarize, view: (r, id) => view(r, id), join, leave,
  playerActions: {
    replay: (r, id) => replaySolo(r, id),
    character: (r, id, b) => choose(r, id, b.character),
    input: (r, id, b) => {
      const player = r.players.find((p) => p.id === id);
      if (player) input(r, player, b, Date.now());
    },
  },
  hostActions: ["start", "kick", "lobby"],
  adminActions: { start: (r) => start(r), lobby, kick: (r, b) => leave(r, String(b.target ?? "")) },
};
