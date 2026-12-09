/**
 * Points des élèves inscrits et classement.
 *
 * Chaque partie terminée à plusieurs rapporte des points à chaque élève inscrit qui y a joué, dans les salles
 * du formateur comme dans celles créées par les élèves : victoire 10, égalité 6, défaite 3, multipliés par le
 * coefficient du jeu (GAME_COEF), pour qu'une heure de jeu rapporte à peu près autant de points dans chaque jeu.
 * Les parties seul contre les robots ne rapportent rien et ne comptent pas au classement.
 * Les invités ne gagnent pas de points et n'apparaissent pas au classement. La classe Formateur y figure comme les autres.
 */
import type { GameResult } from "./history.ts";
import { getSchool } from "./school.ts";
import { kv, withLock } from "./store.ts";
import type { AvatarConfig } from "./avatar/avatar.ts";

export const POINTS: Record<GameResult, number> = { win: 10, draw: 6, lose: 3 };

/**
 * Coefficient de chaque jeu, selon la durée d'une partie (mesurée le 09/12/2026 sur les vraies parties :
 * Imposteur ~4 min, Rural Empire ~8 min, Rami ~35 min ; Dernier Wagon et Loup-Garou estimés).
 * Un jeu absent de la liste compte ×1.
 */
export const GAME_COEF: Record<string, number> = { imposter: 1, rural: 2, train: 2, werewolf: 3, rummy: 8 };
export const coefOf = (game: string) => GAME_COEF[game] ?? 1;

/** `placeSum` / `placed` : somme des places et nombre de parties dont la place est connue (classement moyen) */
export type GameStats = { pts: number; games: number; wins: number; placeSum?: number; placed?: number };
export type Points = { total: number; games: Record<string, GameStats> };

const key = (studentId: string) => `points:${studentId}`;

export async function getPoints(studentId: string): Promise<Points> {
  return (await kv.get<Points>(key(studentId))) ?? { total: 0, games: {} };
}

/** Ajoute une partie terminée ; renvoie les points gagnés (0 contre les robots, et la partie n'est pas comptée). */
export function applyGame(p: Points, game: string, result: GameResult, vsBots: boolean, place?: number): number {
  if (vsBots) return 0;
  const pts = POINTS[result] * coefOf(game);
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

export const savePoints = (studentId: string, p: Points) => kv.set(key(studentId), p);

/** Suppression du compte de l'élève (droit à l'effacement). */
export const deletePoints = (studentId: string) => kv.del(key(studentId));

export type LeaderRow = { id: string; name: string; classe: string; avatar: AvatarConfig | null; total: number; games: Record<string, GameStats> };

/** Tous les inscrits (classe Formateur comprise) qui ont au moins une partie. */
export async function leaderboard(): Promise<LeaderRow[]> {
  const school = await getSchool();
  const classes = new Map(school.classes.map((c) => [c.id, c.name]));
  const all = await Promise.all(school.students.map(async (s) => [s, await kv.get<Points>(key(s.id))] as const));
  return all
    .filter(([, p]) => p && Object.keys(p.games).length > 0)
    .map(([s, p]) => ({ id: s.id, name: s.name, classe: classes.get(s.classId) ?? "", avatar: s.avatar, total: p!.total, games: p!.games }));
}
