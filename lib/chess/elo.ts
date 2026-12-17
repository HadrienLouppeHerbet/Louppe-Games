/**
 * Niveau aux échecs (classement Elo) et points du classement général.
 * Chaque élève commence à 1000. Gagner contre plus fort fait beaucoup monter, contre plus faible très peu.
 * Points du classement : la base habituelle (victoire 10, nulle 6, défaite 3) multipliée par 2 × (1 − chance de gagner),
 * donc la base exacte à niveau égal, presque le double pour l'outsider, presque rien pour le favori (1 au minimum).
 * Ces points de base sont ensuite multipliés par le coefficient des échecs (lib/gameCoef.ts).
 */
import type { GameResult } from "../history.ts";

export const START = 1000;
const K = 32;
const BASE: Record<GameResult, number> = { win: 10, draw: 6, lose: 3 };
const SCORE: Record<GameResult, number> = { win: 1, draw: 0.5, lose: 0 };

/** chance de gagner de `me` contre `opp` (0 à 1) */
export const expected = (me: number, opp: number) => 1 / (1 + 10 ** ((opp - me) / 400));

/** nouveau niveau après la partie */
export const ratingAfter = (me: number, opp: number, result: GameResult) => Math.round(me + K * (SCORE[result] - expected(me, opp)));

/** points du classement général pour cette partie */
export const rankingPoints = (me: number, opp: number, result: GameResult) =>
  Math.max(1, Math.round(BASE[result] * 2 * (1 - expected(me, opp))));
