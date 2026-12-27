/**
 * Points des élèves inscrits et classement.
 *
 * Chaque partie terminée à plusieurs rapporte des points à chaque élève inscrit qui y a joué, dans les salles
 * du formateur comme dans celles créées par les élèves : victoire 10, égalité 6, défaite 3, multipliés par le
 * coefficient du jeu (GAME_COEF), pour qu'une heure de jeu rapporte à peu près autant de points dans chaque jeu.
 * Les parties seul contre les robots ne rapportent rien et ne comptent pas au classement (sauf pour les formateurs au Rami : lib/history.ts).
 * Seules comptent les parties entre inscrits : avec un invité parmi les joueurs, la partie ne rapporte rien,
 * sauf aux formateurs (classe Formateur), pour qui elle compte normalement (lib/history.ts).
 * Les invités n'apparaissent pas au classement. La classe Formateur y figure comme les autres.
 */
import type { GameResult } from "./history.ts";
import { getSchool } from "./school.ts";
import { kv, withLock } from "./store.ts";
import type { AvatarConfig } from "./avatar/avatar.ts";
import { coefOf } from "./gameCoef.ts";
import { dogStats, GAME as DOG_GAME } from "./dogshepherd/records.ts";
import { GAME as KART_GAME, kartStats } from "./kart/records.ts";
import { getRating } from "./chess/rating.ts";
import { chessPoints } from "./chess/elo.ts";

const CHESS = "chess";

export { GAME_COEF, coefOf } from "./gameCoef.ts";

export const POINTS: Record<GameResult, number> = { win: 10, draw: 6, lose: 3 };

/**
 * `placeSum` / `placed` : somme des places et nombre de parties dont la place est connue (classement moyen).
 * `score` : points affichés dans le classement de ce jeu quand ils diffèrent de ceux comptés dans « tous les jeux »
 * (Échecs : la cote ; « tous les jeux » ne compte que ce qu'elle a gagné au-dessus de 1000).
 */
export type GameStats = { pts: number; games: number; wins: number; placeSum?: number; placed?: number; score?: number };
export type Points = { total: number; games: Record<string, GameStats> };

const key = (studentId: string) => `points:${studentId}`;

export async function getPoints(studentId: string): Promise<Points> {
  return (await kv.get<Points>(key(studentId))) ?? { total: 0, games: {} };
}

/**
 * Ajoute une partie terminée ; renvoie les points gagnés (0 contre les robots, et la partie n'est pas comptée).
 * `fixed` : points de base imposés par le jeu (Tag-Tag : seul le vainqueur marque, selon le nombre de manches ;
 * Échecs : selon l'écart de niveau), multipliés eux aussi par le coefficient du jeu.
 */
export function applyGame(p: Points, game: string, result: GameResult, vsBots: boolean, place?: number, fixed?: number): number {
  if (vsBots) return 0;
  const pts = Math.round((fixed ?? POINTS[result]) * coefOf(game));
  const g = (p.games[game] ??= { pts: 0, games: 0, wins: 0 });
  g.pts += pts;
  g.games += 1;
  if (result === "win") g.wins += 1;
  if (typeof place === "number" && place >= 1) {
    g.placeSum = (g.placeSum ?? 0) + place;
    g.placed = (g.placed ?? 0) + 1;
  }
  p.total += pts;
  return pts;
}

export async function addGame(studentId: string, game: string, result: GameResult, vsBots: boolean, place?: number) {
  if (vsBots) return 0;
  return withLock(key(studentId), async () => {
    const p = await getPoints(studentId);
    const pts = applyGame(p, game, result, vsBots, place);
    await kv.set(key(studentId), p);
    return pts;
  });
}

/** Partie dont le jeu fixe lui-même les points de base (Tag-Tag, Échecs), × coefficient ; comptée même à 0 point. */
export async function addFixedGame(studentId: string, game: string, result: GameResult, points: number, place?: number) {
  return withLock(key(studentId), async () => {
    const p = await getPoints(studentId);
    const pts = applyGame(p, game, result, false, place, points);
    await kv.set(key(studentId), p);
    return pts;
  });
}

export const savePoints = (studentId: string, p: Points) => kv.set(key(studentId), p);

/** Suppression du compte de l'élève (droit à l'effacement). */
export const deletePoints = (studentId: string) => kv.del(key(studentId));

export type LeaderRow = { id: string; name: string; classe: string; avatar: AvatarConfig | null; total: number; games: Record<string, GameStats> };

/**
 * Tous les inscrits (classe Formateur comprise) qui ont au moins une partie.
 * Dog Shepherd et Grand Prix de la ferme (classements par temps) : leurs points suivent la place de l'élève et sont ajoutés ici, à la lecture.
 * Échecs : classement à la cote (lib/chess/elo.ts), lue ici ; seul son gain au-dessus de 1000 compte dans « tous les jeux ».
 */
export async function leaderboard(): Promise<LeaderRow[]> {
  const school = await getSchool();
  const classes = new Map(school.classes.map((c) => [c.id, c.name]));
  const [all, dog, kart] = await Promise.all([Promise.all(school.students.map(async (s) => [s, await kv.get<Points>(key(s.id))] as const)), dogStats(), kartStats(new Set(school.students.map((s) => s.id)))]);
  const ratings = new Map(await Promise.all(all.filter(([, p]) => p?.games[CHESS]?.games).map(async ([s]) => [s.id, await getRating(s.id)] as const)));
  return all
    .map(([s, p]) => {
      const games = { ...(p?.games ?? {}) };
      let total = p?.total ?? 0;
      const rating = ratings.get(s.id);
      if (rating !== undefined) {
        const pts = chessPoints(rating);
        total += pts - games[CHESS].pts;
        games[CHESS] = { ...games[CHESS], pts, score: rating };
      }
      for (const [game, d] of [[DOG_GAME, dog.get(s.id)], [KART_GAME, kart.get(s.id)]] as const) {
        if (!d) continue;
        games[game] = d;
        total += d.pts;
      }
      return { s, games, total };
    })
    .filter(({ games }) => Object.keys(games).length > 0)
    .map(({ s, games, total }) => ({ id: s.id, name: s.name, classe: classes.get(s.classId) ?? "", avatar: s.avatar, total, games }));
}
