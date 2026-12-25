/**
 * Coefficient de points de chaque jeu, selon la durée d'une partie (mesurée le 09/12/2026 sur les vraies parties :
 * Imposteur ~4 min, Rural Empire ~8 min, Rami ~35 min ; Dernier Wagon et Loup-Garou estimés).
 * Rami ramené de ×8 à ×4 le 13/12/2026 (demande du formateur).
 * Échecs ×3 et Tag-Tag ×2 le 17/12/2026 : ces deux jeux fixent eux-mêmes leurs points de base
 * (échecs : selon l'écart de niveau, lib/chess/elo.ts ; Tag-Tag : vainqueur seul, par manche), multipliés ensuite ici.
 *  - Échecs : partie ~15 min à deux, ~6,5 pts de base par joueur → ~25 pts/h ; ×3 → ~75 pts/h, comme l'Imposteur ou Rural Empire.
 *  - Tag-Tag : partie ~5 min (3 manches de 60 s), seul le vainqueur marque (9 pts de base) → ~27 pts/h en moyenne à 4 ;
 *    ×2 → ~55 pts/h : un peu moins que les autres, car le vainqueur prend tout et un très bon joueur gagnerait trop.
 * Échecs retirés le 18/12/2026 : le classement des échecs se fait à la cote (lib/chess/elo.ts), sans coefficient ;
 * « tous les jeux » compte ce qu'elle a gagné au-dessus de 1000 (lib/points.ts, à la lecture).
 * Tarot africain ×2 le 23/12/2026 (partie limitée à 10 min).
 * Terres d'Alpage ×5 le 23/12/2026 (partie de 45 min à 1 h estimée, pas mesurée ; Rami ×4 pour ~35 min).
 * Président ×2 le 23/12/2026 (5 manches : 15 à 20 min estimées, pas mesurées).
 * Mille Sillons ×2 le 23/12/2026 (15 à 20 min estimées, pas mesurées). Les Affreux ×2 le même jour (~20 min estimées).
 * Gribouille, Petit Bac et Mission Codée ×2 le 24/12/2026 (10 à 15 min estimées, pas mesurées).
 * Les Veilleurs du Val ×2 le 25/12/2026 (25 à 40 min estimées, pas mesurées ; jeu coopératif : toute la table gagne ou perd).
 * Alerte au Val ×2 le 25/12/2026 (20 à 30 min estimées, pas mesurées ; jeu coopératif).
 * Un jeu absent de la liste compte ×1. Fichier sans code serveur : importable par la page Classement.
 * Pour changer un coefficient, monter aussi la version de BACKFILL (lib/history.ts) pour recalculer les points.
 */
export const GAME_COEF: Record<string, number> = { imposter: 1, rural: 2, train: 2, werewolf: 3, rummy: 4, tarot: 2, president: 2, sillons: 2, affreux: 2, veilleurs: 2, alerte: 2, gribouille: 2, petitbac: 2, codes: 2, alpage: 5, "tag-tag": 2 };
export const coefOf = (game: string) => GAME_COEF[game] ?? 1;
