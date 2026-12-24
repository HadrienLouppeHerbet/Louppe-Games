/**
 * Course des engins de ferme : les circuits. Une boucle de points de passage, lissée, puis découpée tous les 2 m environ.
 * Repère : x et z au sol (en mètres), y en hauteur. Avancer = (sin cap, cos cap) ; la droite = (−cos cap, sin cap).
 */
import { atan2, cos, hypot, sin } from "./math.ts";

/** place sur le tour (0 à 1) et écart au milieu de la route (m, positif à droite) */
export type Spot = { at: number; side: number };
/** Bout de circuit différent : route plus étroite ou plus large, barrière plus loin d'un côté (raccourci dans l'herbe) */
export type Zone = { from: number; to: number; road?: number; left?: number; right?: number; };
export type TrackDef = {
  id: string; name: [string, string]; laps: number;
  /** décor ; hauteur des collines ; adhérence (1 : normale) ; les flaques sont en boue (freinent) ou en glace (glissent) */
  theme: "farm" | "forest" | "snow" | "school"; relief: number; grip: number; slick: "mud" | "ice";
  /** points de passage du milieu de la route */
  points: [number, number][];
  /** demi-largeur de la route, puis distance de la barrière */
  road: number; wall: number; zones: Zone[];
  /** flèches de turbo, flaques de boue, bottes de foin sur la route */
  pads: Spot[]; mud: Spot[]; bales: Spot[];
  /** tremplins sur toute la largeur ; `water` : longueur du ruisseau juste derrière (m) */
  jumps: { at: number; water: number }[];
  /** rangées de caisses bonus, en travers de la route */
  crates: number[];
};
export type Sample = { x: number; z: number; heading: number; /** virage, en 1/rayon ; positif : à gauche */ bend: number; road: number; left: number; right: number };
export type Track = TrackDef & { samples: Sample[]; step: number; length: number };

/** Demi-tour : 5 points sur un demi-cercle, de l'angle `a` à `a + tour` (degrés). */
const arc = (x: number, z: number, r: number, a: number, turn: number): [number, number][] =>
  [0, 1, 2, 3, 4].map((k) => { const t = ((a + (turn * k) / 4) * Math.PI) / 180; return [x + sin(t) * r, z + cos(t) * r]; });

export const FARM: TrackDef = {
  id: "ferme", name: ["La ferme", "The farm"], laps: 3, road: 6.5, wall: 11, theme: "farm", relief: 1, grip: 1, slick: "mud",
  points: [
    [0, -75], [0, -30], [0, 20], [0, 70], ...arc(30, 98, 30, -90, 80), [64, 133], [104, 138],
    ...arc(150, 124, 14, 0, 180), [112, 109], ...arc(78, 94, 15, 0, -180), [116, 77], [160, 74],
    [205, 88], [240, 122], [278, 124], [298, 96], [290, 62], [262, 42], [254, 14], [274, -12], [276, -42],
    [250, -62], [239, -88], [244, -114], [236, -138], [214, -149], [190, -143], [164, -120], [132, -128], [104, -150], [70, -138], [48, -146], [20, -146], [4, -120],
  ],
  zones: [
    { from: 0.115, to: 0.165, left: 21 }, { from: 0.505, to: 0.565, left: 21 }, { from: 0.94, to: 0.97, left: 19 }, // raccourcis dans l'herbe : à prendre en turbo
    { from: 0.6, to: 0.665, road: 4.8 },
  ],
  pads: [{ at: 0.112, side: -4 }, { at: 0.385, side: 4 }, { at: 0.49, side: -4 }, { at: 0.765, side: 0 }, { at: 0.928, side: -4 }],
  mud: [{ at: 0.055, side: 3 }, { at: 0.3, side: -3 }, { at: 0.43, side: 2.5 }, { at: 0.575, side: -2 }, { at: 0.7, side: 2.5 }, { at: 0.86, side: -2 }],
  bales: [{ at: 0.085, side: -1 }, { at: 0.315, side: 3.5 }, { at: 0.41, side: -2.5 }, { at: 0.455, side: -4 }, { at: 0.645, side: 2 }, { at: 0.84, side: 3 }, { at: 0.875, side: 3.5 }],
  jumps: [{ at: 0.2, water: 10 }, { at: 0.797, water: 8 }],
  crates: [0.03, 0.235, 0.47, 0.72, 0.9],
};

/** Petits virages qui s'enchaînent, route étroite, beaucoup de boue, troncs en travers. */
export const FOREST: TrackDef = {
  id: "foret", name: ["La forêt boueuse", "The muddy forest"], laps: 3, road: 5.8, wall: 9.5, theme: "forest", relief: 1.4, grip: 1, slick: "mud",
  points: ([
    [0, -70], [0, -30], [0, 15], [10, 55], [2, 92], [18, 124], [54, 136], [86, 118], [90, 86], [64, 66], [46, 36], ...arc(60, 0, 14, -90, -180), [76, 30], [98, 46], [124, 48], [134, 70], [136, 98],
    ...arc(151, 122, 14, -90, 180), [167, 92], [178, 74], [210, 72], [230, 54], [226, 26], [196, 12], [186, -10], [206, -30], [240, -36], [252, -60], [236, -82], [208, -90], [174, -80], [142, -62], [106, -54], [84, -72], [80, -102], [60, -116], [36, -108], [14, -110], [2, -92],
  ] as [number, number][]).map(([x, z]) => [-x * 1.12, z * 1.12]),
  zones: [{ from: 0.18, to: 0.22, right: 18 }, { from: 0.55, to: 0.6, right: 18 }, { from: 0.77, to: 0.82, right: 17 }, { from: 0.42, to: 0.47, road: 4.6 }],
  pads: [{ at: 0.17, side: 3 }, { at: 0.38, side: 0 }, { at: 0.535, side: 3 }, { at: 0.755, side: 3 }],
  mud: [{ at: 0.05, side: -2.5 }, { at: 0.105, side: 2.5 }, { at: 0.205, side: -2 }, { at: 0.265, side: 2.5 }, { at: 0.405, side: -2.5 }, { at: 0.435, side: 2 }, { at: 0.61, side: -2.5 }, { at: 0.695, side: 2.5 }, { at: 0.83, side: -2 }, { at: 0.965, side: 2 }],
  bales: [{ at: 0.08, side: -2.5 }, { at: 0.285, side: -2.5 }, { at: 0.58, side: 2.5 }, { at: 0.665, side: -2.5 }, { at: 0.86, side: 3 }],
  jumps: [{ at: 0.03, water: 9 }, { at: 0.795, water: 8 }],
  crates: [0.13, 0.25, 0.46, 0.64, 0.85],
};

/** Longues lignes droites, trois lacets, neige qui glisse, plaques de glace. */
export const SNOW: TrackDef = {
  id: "neige", name: ["La montagne enneigée", "The snowy mountain"], laps: 3, road: 7, wall: 11.5, theme: "snow", relief: 2, grip: 0.62, slick: "ice",
  points: [
    [0, -95], [0, -50], [0, 0], [0, 50], [16, 92], [54, 116], [100, 120], [150, 114], [200, 118], ...arc(236, 102, 16, 0, 180), [200, 84], [150, 82], [110, 84],
    ...arc(76, 66, 16, 0, -180), [110, 48], [150, 50], [200, 52], ...arc(236, 35, 16, 0, 180), [200, 14], [160, 4], [130, -18], [124, -50], [146, -78], [186, -86], [220, -102], [228, -134], [204, -158], [166, -158],
    [130, -142], [98, -122], [66, -120], [40, -140], [12, -132],
  ],
  zones: [{ from: 0.1, to: 0.17, left: 21 }, { from: 0.655, to: 0.72, right: 20 }, { from: 0.79, to: 0.84, left: 19 }, { from: 0.485, to: 0.55, road: 5 }],
  pads: [{ at: 0.09, side: -4 }, { at: 0.335, side: 0 }, { at: 0.64, side: 4 }, { at: 0.775, side: -4 }],
  mud: [{ at: 0.045, side: 2.5 }, { at: 0.19, side: -3 }, { at: 0.25, side: 3 }, { at: 0.37, side: -3 }, { at: 0.41, side: 3 }, { at: 0.615, side: -3 }, { at: 0.75, side: 2.5 }, { at: 0.86, side: -3 }, { at: 0.925, side: 3 }],
  bales: [{ at: 0.07, side: -3 }, { at: 0.22, side: 0 }, { at: 0.395, side: 0 }, { at: 0.52, side: 2.5 }, { at: 0.735, side: -3.5 }, { at: 0.885, side: 3 }],
  jumps: [{ at: 0.235, water: 11 }, { at: 0.5, water: 8 }, { at: 0.9, water: 11 }],
  crates: [0.025, 0.175, 0.35, 0.56, 0.7, 0.84],
};

/**
 * L'école : une visite guidée. L'allée, le parc, la cour, puis l'intérieur (foyer, couloirs, classe, salle informatique, salon) et retour par la cour.
 * Sol plat (relief 0) ; couloirs étroits à angle droit, sol lisse.
 */
export const SCHOOL: TrackDef = {
  id: "ecole", name: ["Les couloirs de l'école", "The school corridors"], laps: 3, road: 5.4, wall: 8, theme: "school", relief: 0, grip: 0.9, slick: "ice",
  points: ([
    [0, -90], [0, -50], [0, -10], [0, 30], [0, 72], [14, 110], [48, 128], [88, 118], [126, 130], [166, 124], [188, 98], [188, 66], [178, 42], [156, 36], [130, 36], [104, 36], [76, 36], [54, 36],
    ...arc(46, 20, 16, 0, -180), [66, 4], [92, 4], [120, 4], [148, 4], [172, 2], [186, -14], [178, -32], [156, -37], [130, -37], [104, -37], [80, -37], [66, -43], [60, -58], [60, -82], [66, -98], [80, -104], [104, -104], [128, -105], [146, -115], [150, -131], [138, -146], [116, -149], [88, -145], [56, -154], [20, -146], [3, -122],
  ] as [number, number][]).map(([x, z]) => [-x, z]),
  zones: [{ from: 0.345, to: 0.735, left: 6.8, right: 6.8 }], // à l'intérieur : les murs (décor : components/kart/school.ts)
  pads: [{ at: 0.05, side: 3 }, { at: 0.185, side: -3 }, { at: 0.395, side: 0 }, { at: 0.535, side: 3 }, { at: 0.675, side: -3 }, { at: 0.885, side: 0 }],
  mud: [{ at: 0.085, side: 2.5 }, { at: 0.27, side: -2.5 }, { at: 0.44, side: 2 }, { at: 0.58, side: -2 }, { at: 0.715, side: 2 }, { at: 0.775, side: -2 }, { at: 0.95, side: 2 }],
  bales: [{ at: 0.065, side: -2.5 }, { at: 0.235, side: 2 }, { at: 0.425, side: -2.5 }, { at: 0.52, side: -2.5 }, { at: 0.56, side: 2.5 }, { at: 0.655, side: 2 }, { at: 0.7, side: -2.5 }, { at: 0.87, side: 2.5 }],
  jumps: [{ at: 0.105, water: 8 }, { at: 0.805, water: 8 }],
  crates: [0.03, 0.17, 0.38, 0.5, 0.625, 0.75, 0.9],
};

export const TRACKS = [FARM, FOREST, SNOW, SCHOOL];

/** Collines douces : la même hauteur sert au sol, à la route et aux engins. */
export const ground = (x: number, z: number) =>
  3.2 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.019) + 1.6 * Math.sin((x + z) * 0.033);

const wrap = (a: number) => atan2(sin(a), cos(a));
export const angle = wrap;

export function buildTrack(def: TrackDef): Track {
  const p = def.points, n = p.length, fine: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      fine.push([f(0), f(1)]);
    }
  }
  const cum = [0];
  for (let i = 0; i < fine.length; i++) { const a = fine[i], b = fine[(i + 1) % fine.length]; cum.push(cum[i] + hypot(b[0] - a[0], b[1] - a[1])); }
  const length = cum[fine.length], count = Math.round(length / 2), step = length / count, pts: [number, number][] = [];
  for (let i = 0, j = 0; i < count; i++) {
    while (cum[j + 1] < i * step) j++;
    const t = (i * step - cum[j]) / (cum[j + 1] - cum[j]), a = fine[j], b = fine[(j + 1) % fine.length];
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const dir = pts.map((_, i) => { const a = pts[(i + count - 1) % count], b = pts[(i + 1) % count]; return atan2(b[0] - a[0], b[1] - a[1]); });
  // largeurs : celles des zones, adoucies sur une quinzaine de mètres
  const wide = (key: "road" | "left" | "right", base: number) => {
    const raw = pts.map((_, i) => def.zones.find((z) => i / count >= z.from && i / count <= z.to && z[key] !== undefined)?.[key] ?? base);
    return raw.map((_, i) => { let sum = 0; for (let k = -4; k <= 4; k++) sum += raw[(i + k + count) % count]; return sum / 9; });
  };
  const road = wide("road", def.road), left = wide("left", def.wall), right = wide("right", def.wall);
  const samples = pts.map(([x, z], i) => ({ x, z, heading: dir[i], bend: wrap(dir[(i + 2) % count] - dir[(i + count - 2) % count]) / (4 * step), road: road[i], left: left[i], right: right[i] }));
  return { ...def, samples, step, length };
}

/** Point de la route le plus proche, cherché autour du dernier connu (on ne peut donc pas « sauter » un bout du circuit). */
export function locate(t: Track, x: number, z: number, from: number, reach = 12) {
  const n = t.samples.length;
  let best = from, d2 = Infinity;
  for (let k = -reach; k <= reach; k++) {
    const i = (from + k + n) % n, s = t.samples[i], d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
    if (d < d2) { d2 = d; best = i; }
  }
  const s = t.samples[best];
  return { i: best, side: (x - s.x) * -cos(s.heading) + (z - s.z) * sin(s.heading) };
}
