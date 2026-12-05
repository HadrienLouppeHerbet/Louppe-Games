/**
 * Rami : le sentier de la montagne (public/rummy/decor-montagne.webp, 560 × 1080).
 *
 * Le centre du sentier a été relevé sur l'image d'origine, du dernier virage visible en bas à droite
 * (départ, 0 pt) jusqu'au pied du drapeau (200 pts). Les points sont reliés par une courbe lisse
 * (Catmull-Rom convertie en courbes de Bézier cubiques) : c'est le tracé SVG `TRAIL_D`, dans le repère
 * de l'image (viewBox 0 0 560 1080).
 *
 * La progression est une fraction de la LONGUEUR du sentier (et non de sa hauteur) : 100 pts = la moitié
 * de la longueur. Les longueurs sont calculées une fois sur la courbe échantillonnée finement (même résultat que
 * getTotalLength / getPointAtLength d'un <path> SVG, mais sans navigateur : utilisable côté serveur et dans les tests).
 */

export const DECOR = { w: 560, h: 1080 } as const;
/** score qui mène au sommet */
export const SUMMIT = 200;

/** Centre du sentier, du départ (bas à droite) au pied du drapeau, en pixels de l'image. */
export const TRAIL_POINTS: readonly (readonly [number, number])[] = [
  [517, 492], [507, 480], [481, 470], [425, 460], [350, 447], [276, 435], [240, 422], [232, 407], [245, 396],
  [273, 388], [307, 380], [340, 370], [367, 360], [387, 350], [392, 341], [380, 334], [357, 323], [330, 315],
  [312, 308], [308, 301], [320, 295], [335, 287], [338, 277], [329, 268], [322, 259],
];

type P = [number, number];
type Seg = [P, P, P, P]; // départ, deux points de contrôle, arrivée

/** Courbe de Catmull-Rom (passe par tous les points) convertie en Bézier cubiques. */
function segments(pts: readonly (readonly [number, number])[]): Seg[] {
  const at = (i: number): P => [...pts[Math.max(0, Math.min(pts.length - 1, i))]] as P;
  const out: Seg[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    out.push([p1, [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2]);
  }
  return out;
}

const SEGS = segments(TRAIL_POINTS);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Le tracé SVG du sentier (repère de l'image). */
export const TRAIL_D = `M ${SEGS[0][0].join(" ")} ` + SEGS.map(([, c1, c2, e]) => `C ${c1.map(r1).join(" ")} ${c2.map(r1).join(" ")} ${e.join(" ")}`).join(" ");

const bez = ([a, b, c, d]: Seg, t: number): P => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};

// échantillonnage fin : points et longueur cumulée
const STEPS = 60;
const SAMPLES: P[] = [];
const CUM: number[] = [];
for (const s of SEGS)
  for (let k = SAMPLES.length ? 1 : 0; k <= STEPS; k++) {
    const p = bez(s, k / STEPS);
    const prev = SAMPLES[SAMPLES.length - 1];
    CUM.push(prev ? CUM[CUM.length - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]) : 0);
    SAMPLES.push(p);
  }

/** Longueur totale du sentier, en pixels de l'image. */
export const TRAIL_LENGTH = CUM[CUM.length - 1];

/** Score → progression (0 = départ, 1 = sommet ; bornée). */
export const progressOf = (score: number) => Math.max(0, Math.min(1, (Number.isFinite(score) ? score : 0) / SUMMIT));

/** Point du sentier à la progression p (fraction de la longueur), en pixels de l'image. */
export function pointAt(p: number): P {
  const d = Math.max(0, Math.min(1, p)) * TRAIL_LENGTH;
  let lo = 0, hi = CUM.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (CUM[mid] < d) lo = mid;
    else hi = mid;
  }
  const span = CUM[hi] - CUM[lo] || 1;
  const k = Math.max(0, Math.min(1, (d - CUM[lo]) / span));
  return [SAMPLES[lo][0] + (SAMPLES[hi][0] - SAMPLES[lo][0]) * k, SAMPLES[lo][1] + (SAMPLES[hi][1] - SAMPLES[lo][1]) * k];
}

/** Position d'un joueur selon son score : point du sentier en pixels de l'image, et en % de l'image. */
export function trailPosition(score: number) {
  const progression = progressOf(score);
  const [x, y] = pointAt(progression);
  return { x, y, xPct: (x / DECOR.w) * 100, yPct: (y / DECOR.h) * 100, progression: progression * 100 };
}

export const TRAIL_START = pointAt(0);
export const TRAIL_END = pointAt(1);

/** marge au-dessus du sommet (place du drapeau) et sous le départ (pied des avatars), en px d'écran */
export const TOP_MARGIN = 50;
export const BOTTOM_MARGIN = 14;

/**
 * Cadrage du décor dans la zone W × H de la montagne : l'image prend toute la largeur (comme object-fit: cover
 * en largeur) et on montre la bande du sentier, le pied du drapeau à TOP_MARGIN du haut.
 * `at` passe d'un point de l'image (px) à la zone (px) : l'image, le tracé et les avatars partagent ce repère.
 */
export function framing(W: number, H: number) {
  const s = W / DECOR.w;
  const off = Math.max(0, Math.min(TRAIL_END[1] * s - TOP_MARGIN, DECOR.h * s - H));
  return { s, off, at: ([x, y]: readonly [number, number]): [number, number] => [x * s, y * s - off] };
}

/** Hauteur de zone nécessaire pour voir tout le sentier à la largeur W (le CSS de .rm-mountain la respecte). */
export const neededHeight = (W: number) => (TRAIL_START[1] - TRAIL_END[1]) * (W / DECOR.w) + TOP_MARGIN + BOTTOM_MARGIN;
