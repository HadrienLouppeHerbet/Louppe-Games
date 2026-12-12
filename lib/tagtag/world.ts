/**
 * Tag-Tag : ce qu'une carte doit fournir au moteur (lib/tagtag/game.ts), partagé entre le serveur et le navigateur.
 *
 * - Une carte a une ou plusieurs zones (extérieur, intérieur d'un bâtiment à un niveau donné). Un joueur est
 *   toujours dans une seule zone ; deux joueurs de zones différentes ne se voient pas et ne se touchent pas,
 *   même s'ils ont les mêmes coordonnées.
 * - Les passages (portes, escaliers) relient deux paliers, un dans chaque zone. Chaque palier a une direction
 *   (dx, dy) : celle dans laquelle on marche, depuis cette zone, pour franchir le passage.
 * - `free` dit où les pieds peuvent être (rayon du joueur déjà compris), `wall` si un mur opaque coupe la vue
 *   entre deux points d'une zone, `solid` si une base solide (tronc, meuble, mur) sépare deux joueurs.
 */
export type Rect = readonly [number, number, number, number];
export type Zone = { id: string; kind: "outside" | "inside"; level: number; building?: string; name: { fr: string; en: string } };
export type Landing = { zone: string; x: number; y: number; dx: number; dy: number };
export type Portal = { id: string; kind: "door" | "stairs"; a: Landing; b: Landing; half: number };
export type Spot = { z: string; x: number; y: number };

export type TagMap = {
  id: string;
  name: { fr: string; en: string };
  W: number;
  H: number;
  /** rayon de collision des pieds */
  R: number;
  /** vitesses (unités par seconde) : fuyard, chat, chat juste après une touche */
  speed: number;
  catSpeed: number;
  slow: number;
  /** portée d'une touche (entre les pieds) */
  reach: number;
  zones: Zone[];
  portals: Portal[];
  free(z: string, x: number, y: number): boolean;
  wall(z: string, x0: number, y0: number, x1: number, y1: number): boolean;
  solid(z: string, x0: number, y0: number, x1: number, y1: number): boolean;
  /** départs possibles (zone de départ), du centre vers les bords */
  spawns: Spot[];
  /** chaque joueur ne reçoit que ce qu'il voit (murs, zones) ; sinon tout le monde voit tout */
  hidden: boolean;
  /** proposée aux élèves (une carte de test ne l'est jamais) */
  playable: boolean;
};

/** Le segment (x0, y0) → (x1, y1) traverse-t-il le rectangle (bords compris) ? (Liang-Barsky) */
export function segRect(x0: number, y0: number, x1: number, y1: number, [x, y, w, h]: Rect, pad = 0): boolean {
  const dx = x1 - x0,
    dy = y1 - y0;
  let t0 = 0,
    t1 = 1;
  for (const [p, q] of [
    [-dx, x0 - (x - pad)],
    [dx, x + w + pad - x0],
    [-dy, y0 - (y - pad)],
    [dy, y + h + pad - y0],
  ]) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
  }
  return true;
}

/** Point dans un rectangle agrandi de `r` (bords exclus). */
export const inRect = ([x, y, w, h]: Rect, a: number, b: number, r = 0) => a > x - r && a < x + w + r && b > y - r && b < y + h + r;

/**
 * Départs : une grille de points libres (avec de la marge tout autour) dans la zone de départ,
 * du centre de la carte vers les bords.
 */
export function spawnGrid(m: Pick<TagMap, "W" | "H" | "free">, zone: string, step: number, margin: number): Spot[] {
  const out: Spot[] = [];
  for (let y = step / 2; y < m.H; y += step)
    for (let x = step / 2; x < m.W; x += step)
      if ([[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([a, b]) => m.free(zone, x + a, y + b))) out.push({ z: zone, x, y });
  return out.sort((a, b) => Math.hypot(a.x - m.W / 2, a.y - m.H / 2) - Math.hypot(b.x - m.W / 2, b.y - m.H / 2));
}
