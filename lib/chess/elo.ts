/**
 * Cote aux échecs (classement Elo), qui fait le classement des échecs.
 * Chaque élève commence à 1000. Gagner contre plus fort fait beaucoup monter, contre plus faible très peu ;
 * perdre contre plus faible fait beaucoup baisser. Le classement « tous les jeux » compte la cote gagnée au-dessus de 1000.
 */
import type { GameResult } from "../history.ts";

export const START = 1000;
const K = 32;
const SCORE: Record<GameResult, number> = { win: 1, draw: 0.5, lose: 0 };

/** chance de gagner de `me` contre `opp` (0 à 1) */
export const expected = (me: number, opp: number) => 1 / (1 + 10 ** ((opp - me) / 400));

/** nouveau niveau après la partie */
export const ratingAfter = (me: number, opp: number, result: GameResult) => Math.round(me + K * (SCORE[result] - expected(me, opp)));

/** points des échecs dans le classement « tous les jeux » : ce que la cote a gagné depuis le départ (jamais négatif) */
export const chessPoints = (rating: number) => Math.max(0, rating - START);
