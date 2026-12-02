/**
 * Rural Empire : position de la surface (losange) dans chaque illustration de parcelle, mesurée sur les fichiers.
 * Fichier généré (mesure automatique de la silhouette et du socle) : [largeur, hauteur, gauche x, y, bas x, y, droite x, y], en pixels de l'image.
 * Sert à poser chaque image exactement sur sa parcelle, quelle que soit la façon dont elle a été dessinée.
 */
export type Fit = readonly [number, number, number, number, number, number, number, number];

export const TILE_FIT: Record<string, Fit> = {
  "agricole": [384, 384, 0, 299.2, 193.3, 376.9, 383, 298],
  "constructible": [384, 384, 0, 299.3, 189.7, 375.6, 383, 298.6],
  "foret": [384, 384, 0, 291.5, 191.5, 376, 383, 292.1],
  "mer": [384, 384, 0, 290.6, 190.8, 373.2, 383, 289.7],
  "pente": [384, 384, 0, 301.1, 190.1, 377, 383, 299.4],
  "plage": [384, 384, 0, 297.6, 188.6, 378.4, 383, 297.5],
  "protege": [384, 384, 0, 298.1, 191.4, 375.2, 383, 298.3],
  "riviere": [384, 384, 0, 298.8, 191.9, 376.9, 383, 299.1],
  "rocher": [384, 384, 0, 301.3, 189.4, 377.2, 383, 300],
  "v2/agricole_1": [384, 384, 29, 272.8, 203.2, 365.4, 383, 271.8],
  "v2/agricole_2": [384, 384, 11, 273.3, 185.3, 366, 368, 270.8],
  "v2/constructible_1": [384, 384, 0, 275.4, 170.1, 366.6, 353, 270.3],
  "v2/constructible_2": [384, 384, 0, 269.2, 181.1, 364.3, 383, 258.7],
  "v2/crete_x": [384, 384, 0, 284.3, 161.4, 368.6, 329, 280.8],
  "v2/crete_y": [384, 384, 54, 280.8, 221.6, 368.6, 383, 284.3],
  "v2/foret_1": [384, 384, 0, 259.2, 201.7, 365.1, 383, 270.1],
  "v2/foret_2": [384, 384, 32, 270.3, 212.6, 365.8, 383, 277],
  "v2/massif_2x2_a": [384, 384, 0, 266.5, 178.7, 362.2, 383, 252.7],
  "v2/massif_2x2_b": [439, 384, 1, 243.8, 212.7, 358.5, 437, 240.9],
  "v2/pente_1": [384, 384, 20, 270.5, 199.7, 365.5, 383, 268.3],
  "v2/pente_2": [384, 384, 0, 264.7, 189.4, 364.1, 383, 262.6],
  "v2/pic": [384, 384, 36, 275.4, 206.8, 366.3, 383, 274.5],
};

/** Rivières, plages et embouchures V2 : toutes dessinées sur le même gabarit. */
export const FLAT_FIT: Fit = [384, 400, 1, 295.4, 191.7, 382.5, 383, 295.1];

export const fitOf = (rel: string): Fit | undefined => TILE_FIT[rel] ?? (/^v2\/(plage|riviere|embouchure)/.test(rel) ? FLAT_FIT : undefined);
