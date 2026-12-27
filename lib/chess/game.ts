import type { GameDef } from "../gameApi.ts";
import type { GameResult, Outcome } from "../history.ts";
import { createRepo } from "../rooms.ts";
import { getSchool, staffIds } from "../school.ts";
import { GameError } from "../imposter/logic.ts";
import { ratingAfter, START } from "./elo.ts";
import { getRating, setRating } from "./rating.ts";
import { saveGame } from "./replays.ts";
import { readClock, recordPoll } from "./clock.ts";
import { speedOf } from "../timer.ts";
import { acceptDraw, createRoom, flagFall, join, offerDraw, play, refuseDraw, reset, resign, robotTurn, start, view, type Room } from "./logic.ts";

/**
 * Fin de partie : historique des élèves. À deux, la cote de chacun change (Elo, lib/chess/elo.ts) : c'est elle
 * qui fait le classement des échecs ; les points notés pour la partie sont ce que la cote a gagné ou perdu.
 * Contre le robot ou un invité : ni niveau ni points, sauf pour un formateur contre un invité (l'invité compte pour 1000).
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
  // contre un invité : la partie reste dans l'historique, mais ni le niveau ni le classement ne bougent, sauf pour un formateur
  const staff = staffIds(school);
  const counts = ids.map((id, i) => !!id && (!!ids[1 - i] || staff.has(id)));
  if (!counts.some(Boolean)) return base.map(o => ({ ...o, replay }));
  const before = await Promise.all(ids.map(id => id ? getRating(id) : START));
  r.elo = {};
  const list = base.map((o, i) => {
    if (!counts[i]) return { ...o, replay };
    const after = ratingAfter(before[i], before[1 - i], o.result);
    // points de la partie : ce que la cote gagne ou perd (le classement des échecs se fait à la cote, lib/points.ts)
    const points = after - before[i];
    r.elo![humans[i].id] = { before: before[i], after, points };
    return { ...o, points, replay, detail: `${r.reason} · cote ${before[i]} → ${after}` };
  });
  await Promise.all(ids.map((id, i) => counts[i] ? setRating(id!, r.elo![humans[i].id].after) : undefined));
  return list;
}

export const repo = createRepo<Room>("chess", (r, now) => robotTurn(r, now) || flagFall(r, now), outcomes);

function remove(r: Room, id: string) {
  if (r.phase === "play") throw new GameError("Abandonne la partie avant de quitter.");
  r.players = r.players.filter(p => p.id !== id);
  reset(r);
}

export const chessGame: GameDef<Room> = {
  repo, defaultName: "Échiquier", create: (b, name) => ({ ...createRoom(name, b.autoStart !== false), speed: b.speed === undefined ? "libre" : speedOf(b.speed), ...(b.hostColor === "w" || b.hostColor === "b" ? { hostColor: b.hostColor } : {}) }),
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
