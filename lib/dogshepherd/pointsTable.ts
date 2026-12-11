/**
 * Points de Dog Shepherd (fichier sans code serveur : importable par les pages).
 * Seuls les 10 premiers de chaque mode, selon leur place : normal 500, 450… 50 ; facile × 0,5 ; difficile × 1,5 ;
 * concours comme normal (pour chaque carte du Concours).
 * Repère : les autres jeux rapportent environ 150 points par heure de jeu ; premier dans les 3 modes = 1 500 points.
 */
import type { Mode } from "./sim.ts";

export const RANK_POINTS = [500, 450, 400, 350, 300, 250, 200, 150, 100, 50];
/** le Duel n'a pas de classement (points de partie à plusieurs) */
export const MODE_FACTOR: Record<Mode, number> = { facile: 0.5, normal: 1, difficile: 1.5, concours: 1, duel: 0 };
export const pointsFor = (mode: Mode, rank: number) => (rank >= 1 && rank <= RANK_POINTS.length ? Math.round(RANK_POINTS[rank - 1] * MODE_FACTOR[mode]) : 0);
