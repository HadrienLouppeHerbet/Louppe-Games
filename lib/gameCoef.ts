/**
 * Coefficient de points de chaque jeu, selon la durée d'une partie (mesurée le 09/12/2026 sur les vraies parties :
 * Imposteur ~4 min, Rural Empire ~8 min, Rami ~35 min ; Dernier Wagon et Loup-Garou estimés).
 * Rami ramené de ×8 à ×4 le 13/12/2026 (demande du formateur).
 * Un jeu absent de la liste compte ×1. Fichier sans code serveur : importable par la page Classement.
 * Pour changer un coefficient, monter aussi la version de BACKFILL (lib/history.ts) pour recalculer les points.
 */
export const GAME_COEF: Record<string, number> = { imposter: 1, rural: 2, train: 2, werewolf: 3, rummy: 4 };
export const coefOf = (game: string) => GAME_COEF[game] ?? 1;
