/** Visionnage d'une partie d'échecs : l'échiquier après chaque coup (components/chess/ReplayPlayer.tsx). */
import { Chess } from "chess.js";

export type Position = { fen: string; last: string[] };

/** positions[n] : l'échiquier après n coups (0 : position de départ). */
export function positions(moves: string[]): Position[] {
  const c = new Chess();
  return [{ fen: c.fen(), last: [] }, ...moves.map((san) => {
    const m = c.move(san);
    return { fen: c.fen(), last: [m.from, m.to] };
  })];
}

/** Lecture automatique : coup suivant ; après le dernier, la partie recommence au début. */
export const nextPly = (ply: number, total: number) => (ply >= total ? 0 : ply + 1);
