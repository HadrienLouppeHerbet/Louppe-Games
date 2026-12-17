import type { GameDef } from "../gameApi.ts";
import type { GameResult, Outcome } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { getSchool } from "../school.ts";
import { GameError } from "../imposter/logic.ts";
import { rankingPoints, ratingAfter } from "./elo.ts";
import { coefOf } from "../gameCoef.ts";
import { getRating, setRating } from "./rating.ts";
import { saveGame } from "./replays.ts";
import { readClock, recordPoll } from "./clock.ts";
import { acceptDraw, createRoom, join, offerDraw, play, refuseDraw, reset, resign, robotTurn, start, view, type Room } from "./logic.ts";

/**
 * Fin de partie : historique des élèves. À deux, le niveau de chacun change (Elo) et les points
 * de base du classement dépendent de l'écart de niveau (lib/chess/elo.ts), × le coefficient des échecs (lib/gameCoef.ts).
 * Contre le robot ou un invité : ni niveau ni points.
 */
async function outcomes(r: Room): Promise<Outcome[]> {
  const humans = r.players.filter(p => !p.bot);
  const resultOf = (id: string): GameResult => !r.winner ? "draw" : id === r.winner ? "win" : "lose";
  const base = humans.map(p => ({
    name: p.name, result: resultOf(p.id), detail: r.reason,
    place: !r.winner ? undefined : p.id === r.winner ? 1 : 2,
  }));
  if (r.solo || humans.length !== 2) return base;
  const school = await getSchool();
  const ids = humans.map(p => school.students.find(s => s.name.toLowerCase() === p.name.toLowerCase())?.id);
  // les coups sont gardés pour revoir la partie ; un échec ici ne doit pas faire perdre l'historique ni les points
  const replay = await saveGame(r, ids).catch(e => { console.error("partie à revoir", e); return undefined; });
  // contre un invité : la partie reste dans l'historique, mais ni le niveau ni le classement ne bougent
  if (!ids[0] || !ids[1]) return base.map(o => ({ ...o, replay }));
  const before = await Promise.all(ids.map(id => getRating(id!)));
  r.elo = {};
  const list = base.map((o, i) => {
    const opp = before[1 - i];
    const after = ratingAfter(before[i], opp, o.result);
    const points = rankingPoints(before[i], opp, o.result);
    // affiché aux joueurs : les points vraiment gagnés au classement (× coefficient des échecs)
    r.elo![humans[i].id] = { before: before[i], after, points: Math.round(points * coefOf("chess")) };
    return { ...o, points, replay, detail: `${r.reason} · niveau ${before[i]} → ${after}` };
  });
  await Promise.all(ids.map((id, i) => setRating(id!, r.elo![humans[i].id].after)));
  return list;
}

export const repo = createRepo<Room>("chess", robotTurn, outcomes);

function remove(r: Room, id: string) {
  if (r.phase === "play") throw new GameError("Abandonne la partie avant de quitter.");
  r.players = r.players.filter(p => p.id !== id);
  reset(r);
}

export const chessGame: GameDef<Room> = {
  repo, defaultName: "Échiquier", create: (b, name) => ({ ...createRoom(name, b.autoStart !== false), ...(b.hostColor === "w" || b.hostColor === "b" ? { hostColor: b.hostColor } : {}) }),
  summarize: r => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: 2, phase: r.phase, solo: r.solo }),
  view, join, leave: remove,
  seen: (r, pid) => recordPoll(r, pid),
  extra: async r => ({ clock: await readClock(r) }),
  playerActions: {
    move: play, resign, drawOffer: offerDraw, drawAccept: acceptDraw, drawRefuse: refuseDraw,
    // contre le robot : le client redemande la salle à l'heure prévue, le coup est joué à la lecture (robotTurn)
    robot: () => {},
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
