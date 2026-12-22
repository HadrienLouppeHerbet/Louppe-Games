/**
 * Moteur de Dog Shepherd : simulation à pas fixe (30 par seconde), sans affichage.
 *
 * Déterministe : mêmes carte, mode, graine et commandes → même partie, au navigateur comme au serveur.
 * Le serveur rejoue la partie à partir des commandes envoyées pour vérifier le temps avant le classement.
 * Pour ça, seulement + − × ÷, Math.sqrt, Math.floor, Math.abs, Math.min, Math.max et Math.imul
 * (exacts partout, contrairement à sin, cos ou atan2), et un générateur pseudo-aléatoire à graine.
 *
 * Unités : pixels de l'image de la carte (≈ 950 × 530), secondes. Les joueurs sont une liste
 * (un seul chien en solo) : la même partie sert au multijoueur.
 *
 * Multijoueur (2 à 4 chiens) :
 * - Coop : modes facile, normal, difficile, + 50 % de brebis par chien en plus ;
 * - Duel : un enclos par équipe ; une brebis rentrée y reste et compte pour l'équipe de l'enclos ;
 *   la première équipe à la majorité des brebis gagne (ou la mieux placée au bout de DUEL.time).
 */
import { CONTEST_MAPS, DUEL_MAPS, mapById, MAPS, type MapDef, type Pt } from "./maps.ts";

/** Cartes jouables dans un mode. */
export const mapsFor = (mode: Mode) => (mode === "concours" ? CONTEST_MAPS : mode === "duel" ? DUEL_MAPS : MAPS);

export const TICK_RATE = 30;
const DT = 1 / TICK_RATE;
/** partie arrêtée au bout de 20 minutes (et donc rejeu borné côté serveur) */
export const MAX_TICKS = 20 * 60 * TICK_RATE;

/**
 * `concours` : parcours d'obstacles (cartes CONTEST_MAPS), score en points ; `duel` : multijoueur, un enclos par équipe
 * (cartes DUEL_MAPS) ; les autres : enclos et temps (cartes MAPS), en solo ou en coop.
 */
export type Mode = "facile" | "normal" | "difficile" | "concours" | "duel";
export type ClassicMode = Exclude<Mode, "concours" | "duel">;
/** modes « enclos » (classement : moyenne des 7 cartes) */
export const MODES: ClassicMode[] = ["facile", "normal", "difficile"];
/** modes jouables en solo (le Duel se joue à plusieurs) */
export const ALL_MODES: Mode[] = [...MODES, "concours"];
export const isClassic = (m: Mode): m is ClassicMode => (MODES as Mode[]).includes(m);
/** Mode Concours : durée maximale, fenêtre de passage d'un obstacle, et points par brebis et par obstacle. */
export const CONTEST = { time: 60, window: 5, perGate: 1 };
/** Duel : durée maximale (secondes), brebis (nombre impair : 11, 13 à 4 chiens). */
export const DUEL = { time: 5 * 60, sheep: 11, sheep4: 13 };
/** Nombre de chiens d'une partie à plusieurs. */
export const MIN_DOGS = 1, MAX_DOGS = 4;

/** Brebis d'une partie : en coop + 50 % du nombre du solo par chien en plus ; en duel DUEL.sheep (ou sheep4). */
export function sheepCount(mode: Mode, dogs: number) {
  const n = Math.max(MIN_DOGS, Math.min(MAX_DOGS, dogs));
  if (mode === "duel") return n >= 4 ? DUEL.sheep4 : DUEL.sheep;
  if (mode === "concours") return MODE_INFO.concours.sheep;
  return Math.round(MODE_INFO[mode].sheep * (1 + 0.5 * (n - 1)));
}
/** `energy` : les brebis se fatiguent (barre d'énergie) ; sinon énergie illimitée */
export const MODE_INFO: Record<Mode, { sheep: number; mines: number; wolves: boolean; energy: boolean; fr: string; en: string }> = {
  facile: { sheep: 6, mines: 0, wolves: false, energy: false, fr: "Facile", en: "Easy" },
  normal: { sheep: 10, mines: 3, wolves: false, energy: false, fr: "Normal", en: "Normal" },
  difficile: { sheep: 12, mines: 5, wolves: true, energy: true, fr: "Difficile", en: "Hard" },
  concours: { sheep: 5, mines: 0, wolves: false, energy: false, fr: "Concours", en: "Contest" },
  duel: { sheep: DUEL.sheep, mines: 0, wolves: false, energy: false, fr: "Duel", en: "Duel" },
};

export type DogKind = "border_collie" | "labrador_noir" | "golden_border" | "jack_russell";
/** Les chiens jouables : leur nom, et leur race (l'identifiant reste celui des images). */
export const DOGS: { id: DogKind; name: string; breed: { fr: string; en: string } }[] = [
  { id: "border_collie", name: "Ranger", breed: { fr: "Border collie", en: "Border collie" } },
  { id: "labrador_noir", name: "Athene", breed: { fr: "Labrador noir", en: "Black labrador" } },
  { id: "golden_border", name: "Ashe", breed: { fr: "Golden × border", en: "Golden × border" } },
  // plus petit à l'écran seulement (dessiné plus petit dans ses images) : mêmes réglages que les autres chiens
  { id: "jack_russell", name: "Albus", breed: { fr: "Jack Russell terrier", en: "Jack Russell terrier" } },
];

/** Réglages (pixels de carte, secondes). */
export const TUNING = {
  dogSpeed: 150,
  dogRadius: 8,
  sheepRadius: 8,
  sheepSpeed: 72,
  /** rayon d'influence du chien sur les brebis */
  fleeRadius: 105,
  barkRadius: 150,
  /** brebis qui fuit : rejoint les congénères à moins de tant de pixels… */
  flockRadius: 130,
  /** …avec cette part de sa direction (le reste : à l'opposé du chien) */
  flockPull: 0.65,
  barkBoost: 1.5,
  /** chien collé à la brebis (centres à moins de tant de pixels) : elle accélère un moment */
  sprintRadius: 30,
  sprintBoost: 1.4,
  sprintTime: 0.5,
  /** mode difficile : énergie perdue par seconde de fuite (×1 à vitesse normale, plus en accélérant) */
  energyDrain: 0.08,
  /** énergie regagnée par seconde au calme */
  energyRegain: 0.17,
  /** brebis épuisée : immobile tant de secondes, puis repart avec un peu d'énergie */
  tiredTime: 3,
  tiredRefill: 0.35,
  barkTime: 1.2,
  barkCooldown: 2,
  mineTrigger: 9,
  /** pas de mine à moins de tant de pixels de l'enclos (clôture ou entrée) */
  minePenGap: 120,
  mineBlast: 30,
  stunTime: 3,
  wolfRadius: 9,
  wolfSpeed: 125,
  wolfFleeSpeed: 150,
  /** premier loup, puis un loup par minute (mode difficile) */
  wolfFirst: 30,
  wolfEvery: 60,
  /** le chien « entre le loup et la brebis » : à moins de tant de pixels de la ligne loup → brebis */
  wolfBlockWidth: 30,
  /** temps de la brebis couchée avant la touffe de laine */
  downTime: 0.8,
};

/**
 * Départ groupé : écart maximal entre deux brebis, en part de la largeur de la carte (plus petit = plus groupées).
 * Ne jamais modifier un niveau déjà en ligne (les vidéos des records seraient fausses) : en ajouter un.
 * Absent ou false : places au hasard sur toute la carte ; true : premier essai (19/12/2026) ; 2 : plus serré, personne à l'écart (trop facile) ;
 * 3 : petits groupes très éloignés les uns des autres (GROUPS) ; 4 : pareil, brebis moins collées dans chaque groupe.
 */
export type Tight = boolean | 2 | 3 | 4;
const TIGHT_1 = 0.45;
const TIGHT_2 = 0.3;
/** niveau 2 : chaque brebis a aussi une voisine à moins de cette distance (part de la largeur de la carte) */
const TIGHT_2_NEXT = 0.13;
/** niveaux 3 et 4 : taille des groupes de brebis dans chaque mode (total = nombre de brebis du mode en solo) */
export const GROUPS: Partial<Record<Mode, number[]>> = { facile: [4, 2], normal: [4, 4, 2], difficile: [4, 4, 2, 2] };
/** niveaux 3 et 4 : distance maximale d'une brebis au centre de son groupe (part de la largeur de la carte), et écart minimal entre deux brebis (px) */
const GROUP_SHAPE = { 3: { radius: 0.055, gap: 30 }, 4: { radius: 0.075, gap: 55 } };
/** niveaux 3 et 4 : essais pour déplacer un groupe au hasard, gardés seulement s'ils éloignent davantage les groupes */
const GROUP_DRAWS = 150;
/** niveau des nouvelles parties solo */
export const TIGHT_NOW: Tight = 4;

/* --------------------------------- hasard --------------------------------- */

/** mulberry32 : générateur 32 bits à graine (entiers seulement, identique partout). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------- géométrie -------------------------------- */

type V = { x: number; y: number };
const len = (x: number, y: number) => Math.sqrt(x * x + y * y);

function closestOnSeg(p: V, a: Pt, b: Pt): V {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return { x: a[0] + t * dx, y: a[1] + t * dy };
}

function inPoly(x: number, y: number, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Un enclos : son entrée, son contour, les places des brebis rentrées et le point devant l'entrée. */
export type Pen = {
  /** équipe à qui il rapporte (Duel) ; 0 sinon */
  team: number;
  gate: [Pt, Pt];
  poly: Pt[];
  /** places des brebis rentrées, du milieu de l'enclos vers les bords */
  slots: V[];
  /** point devant l'entrée, à l'extérieur (départ des chiens) */
  outside: V;
};

/** Carte en pixels, prête pour les collisions. */
export type World = {
  def: MapDef;
  bounds: [number, number, number, number];
  water: Pt[][];
  circles: [number, number, number][];
  /** clôtures des enclos et barrières du Concours (segments) */
  fence: [Pt, Pt][];
  /** enclos (un en solo et en coop, un par équipe en duel, aucun au Concours) */
  pens: Pen[];
  /** premier enclos : entrée, contour, places (raccourcis de pens[0]) */
  gate: [Pt, Pt];
  penPoly: Pt[];
  penSlots: V[];
  /** devant l'entrée du premier enclos (départ du chien), ou départ du Concours */
  outside: V;
  /** cases accessibles depuis l'entrée (apparitions) */
  grid: { cell: number; cols: number; rows: number; ok: Uint8Array };
};

export function buildWorld(def: MapDef): World {
  const W = def.w, H = def.h;
  const P = ([x, y]: Pt): Pt => [x * W, y * H];
  const defs = def.pens ?? (def.pen ? [{ fence: def.pen.fence, team: 0 }] : []);
  const fence: [Pt, Pt][] = [];
  const pens: Pen[] = defs.map((pd) => {
    const pts = pd.fence.map(P);
    for (let i = 0; i + 1 < pts.length; i++) fence.push([pts[i], pts[i + 1]]);
    return { team: pd.team, gate: [pts[0], pts[pts.length - 1]], poly: pts, slots: [], outside: { x: 0, y: 0 } };
  });
  for (const [a, b] of def.course?.walls ?? []) fence.push([P(a), P(b)]);
  // pas d'enclos (Concours) : entrée fictive loin hors de la carte ; les barrières du parcours sont des clôtures
  const none: [Pt, Pt] = [[-1e4, -1e4], [-1e4, -1e4]];
  const world: World = {
    def,
    bounds: [def.bounds[0] * W, def.bounds[1] * H, def.bounds[2] * W, def.bounds[3] * H],
    water: def.water.map((poly) => poly.map(P)),
    circles: [...def.blocks.map(([x, y, r]) => [x * W, y * H, r * W] as [number, number, number]), ...def.trees.map((t) => [t.foot[0] * W, t.foot[1] * H, t.r * W] as [number, number, number])],
    fence,
    pens,
    gate: pens[0]?.gate ?? none,
    penPoly: pens[0]?.poly ?? [],
    penSlots: [],
    outside: { x: 0, y: 0 },
    grid: { cell: 6, cols: 0, rows: 0, ok: new Uint8Array(0) },
  };
  if (def.course) {
    const [x, y] = P(def.course.dog);
    world.outside = { x, y };
    world.grid = reachGrid(world);
    return world;
  }
  for (const pen of pens) {
    // devant l'entrée : du centre de l'enclos vers le milieu de l'entrée, puis 34 px plus loin
    const cx = pen.poly.reduce((s, p) => s + p[0], 0) / pen.poly.length;
    const cy = pen.poly.reduce((s, p) => s + p[1], 0) / pen.poly.length;
    const gx = (pen.gate[0][0] + pen.gate[1][0]) / 2, gy = (pen.gate[0][1] + pen.gate[1][1]) / 2;
    const d = len(gx - cx, gy - cy) || 1;
    // la case libre la plus proche (l'entrée peut donner sur un couloir étroit, comme au verger)
    let best = { x: gx, y: gy }, bd = Infinity;
    for (let k = 10; k <= 40; k += 2) {
      const x = gx + ((gx - cx) / d) * k, y = gy + ((gy - cy) / d) * k;
      if (freeAt(world, x, y, TUNING.dogRadius + 1) && Math.abs(k - 30) < bd) {
        bd = Math.abs(k - 30);
        best = { x, y };
      }
    }
    pen.outside = best;
  }
  world.outside = pens[0].outside;
  world.grid = reachGrid(world);
  for (const pen of pens) pen.slots = penSlots(world, pen);
  world.penSlots = pens[0].slots;
  return world;
}

/**
 * Places dans l'enclos : serrées autour du milieu de l'enclos, juste assez écartées pour ne pas se chevaucher.
 * Au-delà de 16 brebis (coop à plusieurs), places plus serrées si besoin pour en avoir `need`.
 */
function penSlots(w: World, pen: Pen, need = 16): V[] {
  const xs = pen.poly.map((p) => p[0]), ys = pen.poly.map((p) => p[1]);
  const cand: V[] = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += 2)
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 2) {
      const p = { x, y };
      if (inPen(pen, p) && distToSeg(p, pen.gate[0], pen.gate[1]) > TUNING.sheepRadius * 3 && freeAt(w, x, y, TUNING.sheepRadius + 3)) cand.push(p);
    }
  if (!cand.length) return [];
  // milieu de la surface libre de l'enclos
  const mx = cand.reduce((t, p) => t + p.x, 0) / cand.length, my = cand.reduce((t, p) => t + p.y, 0) / cand.length;
  cand.sort((a, b) => len(a.x - mx, a.y - my) - len(b.x - mx, b.y - my) || a.y - b.y || a.x - b.x);
  let best: V[] = [];
  for (const sp of need > 16 ? [21, 19, 17, 15, 14, 13, 12, 11] : [21, 19, 17, 15]) {
    const slots: V[] = [];
    for (const c of cand) if (slots.every((o) => len(o.x - c.x, o.y - c.y) >= sp)) slots.push(c);
    if (slots.length > best.length) best = slots;
    if (best.length >= need) break;
  }
  return best;
}

/** Libre pour un animal de rayon r (hors enclos compris : la clôture compte). */
export function freeAt(w: World, x: number, y: number, r: number) {
  const [l, t, rr, b] = w.bounds;
  if (x < l + r || x > rr - r || y < t + r || y > b - r) return false;
  for (const poly of w.water) {
    if (inPoly(x, y, poly)) return false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const c = closestOnSeg({ x, y }, poly[j], poly[i]);
      if (len(x - c.x, y - c.y) < r) return false;
    }
  }
  for (const [cx, cy, cr] of w.circles) if (len(x - cx, y - cy) < cr + r) return false;
  for (const [a, b] of w.fence) {
    const c = closestOnSeg({ x, y }, a, b);
    if (len(x - c.x, y - c.y) < r + 2) return false;
  }
  return true;
}

/** Cases accessibles en partant de devant l'entrée (rayon d'une brebis + marge). */
function reachGrid(w: World) {
  const cell = 6;
  const cols = Math.floor(w.def.w / cell), rows = Math.floor(w.def.h / cell);
  const free = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) free[j * cols + i] = freeAt(w, i * cell + cell / 2, j * cell + cell / 2, TUNING.sheepRadius + 2) ? 1 : 0;
  const ok = new Uint8Array(cols * rows);
  const si = Math.floor(w.outside.x / cell), sj = Math.floor(w.outside.y / cell);
  const stack = [sj * cols + si];
  if (free[stack[0]]) ok[stack[0]] = 1;
  while (stack.length) {
    const k = stack.pop()!;
    const i = k % cols, j = (k - i) / cols;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const nk = nj * cols + ni;
      if (free[nk] && !ok[nk]) {
        ok[nk] = 1;
        stack.push(nk);
      }
    }
  }
  return { cell, cols, rows, ok };
}

/** Repousse un cercle hors des obstacles (limites, eau, rochers, arbres, clôture ; l'entrée aussi si `gateWall`). */
function collide(w: World, p: V, r: number, gateWall: boolean) {
  for (let pass = 0; pass < 2; pass++) {
    for (const [cx, cy, cr] of w.circles) {
      const dx = p.x - cx, dy = p.y - cy, d = len(dx, dy), min = cr + r;
      if (d < min) {
        if (d > 1e-6) {
          p.x = cx + (dx / d) * min;
          p.y = cy + (dy / d) * min;
        } else p.y = cy + min;
      }
    }
    const segs = gateWall ? [...w.fence, ...w.pens.map((p) => p.gate)] : w.fence;
    for (const [a, b] of segs) pushFromSeg(p, r, a, b);
    for (const poly of w.water) {
      const inside = inPoly(p.x, p.y, poly);
      let best: V | null = null, bd = Infinity;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const c = closestOnSeg(p, poly[j], poly[i]);
        const d = len(p.x - c.x, p.y - c.y);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      if (!best) continue;
      if (inside) {
        // dans l'eau : ressort par le bord le plus proche
        const dx = best.x - p.x, dy = best.y - p.y, d = len(dx, dy) || 1;
        p.x = best.x + (dx / d) * r;
        p.y = best.y + (dy / d) * r;
      } else if (bd < r) {
        const dx = p.x - best.x, dy = p.y - best.y, d = bd || 1;
        p.x = best.x + (dx / d) * r;
        p.y = best.y + (dy / d) * r;
      }
    }
    const [l, t, rr, b] = w.bounds;
    p.x = Math.max(l + r, Math.min(rr - r, p.x));
    p.y = Math.max(t + r, Math.min(b - r, p.y));
  }
}

/** Repousse un chien hors des obstacles (multijoueur : position prédite de son propre chien dans le navigateur). */
export const keepDogOut = (w: World, p: V) => collide(w, p, TUNING.dogRadius, false);

function pushFromSeg(p: V, r: number, a: Pt, b: Pt) {
  const c = closestOnSeg(p, a, b);
  const dx = p.x - c.x, dy = p.y - c.y, d = len(dx, dy);
  if (d < r) {
    if (d > 1e-6) {
      p.x = c.x + (dx / d) * r;
      p.y = c.y + (dy / d) * r;
    } else {
      // pile sur la clôture : on pousse selon la normale du segment
      const nx = -(b[1] - a[1]), ny = b[0] - a[0], n = len(nx, ny) || 1;
      p.x = c.x + (nx / n) * r;
      p.y = c.y + (ny / n) * r;
    }
  }
}

/**
 * Les brebis s'écartent des bords et des obstacles proches (sinon elles se plaquent contre les haies en fuyant) :
 * vecteur de répulsion, d'autant plus fort que l'obstacle est près (0 au-delà de `range` pixels du bord de l'animal).
 */
function wallPush(w: World, p: V, r: number, range: number): V {
  let x = 0, y = 0;
  const add = (cx: number, cy: number, gap: number, rg = range) => {
    if (gap >= rg) return;
    const dx = p.x - cx, dy = p.y - cy, d = len(dx, dy);
    if (d < 1e-6) return;
    const k = 1 - Math.max(0, gap) / rg;
    x += (dx / d) * k;
    y += (dy / d) * k;
  };
  const [l, t, rr, b] = w.bounds;
  add(l, p.y, p.x - l - r);
  add(rr, p.y, rr - p.x - r);
  add(p.x, t, p.y - t - r);
  add(p.x, b, b - p.y - r);
  for (const [cx, cy, cr] of w.circles) add(cx, cy, len(p.x - cx, p.y - cy) - cr - r);
  for (const poly of w.water)
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const c = closestOnSeg(p, poly[j], poly[i]);
      add(c.x, c.y, len(p.x - c.x, p.y - c.y) - r);
    }
  // clôture : portée réduite, pour ne pas gêner le passage de l'entrée
  for (const [a, bb] of w.fence) {
    const c = closestOnSeg(p, a, bb);
    add(c.x, c.y, len(p.x - c.x, p.y - c.y) - r, range / 2);
  }
  return { x, y };
}

/** 16 directions (cos, sin) écrites en dur : pas de trigonométrie dans la simulation. */
const DIRS16: Pt[] = [
  [1, 0], [0.92388, 0.38268], [0.70711, 0.70711], [0.38268, 0.92388], [0, 1], [-0.38268, 0.92388], [-0.70711, 0.70711], [-0.92388, 0.38268],
  [-1, 0], [-0.92388, -0.38268], [-0.70711, -0.70711], [-0.38268, -0.92388], [0, -1], [0.38268, -0.92388], [0.70711, -0.70711], [0.92388, -0.38268],
];

/**
 * Brebis acculée : direction la plus dégagée (rayon libre le plus long, jusqu'à 70 px), sans aller droit sur le chien.
 * (fx, fy) : sa direction de fuite. Égalités départagées au hasard.
 */
function escapeDir(g: Game, s: Sheep, fx: number, fy: number): V {
  const fl = len(fx, fy);
  let best: V = fl > 1e-6 ? { x: -fy / fl, y: fx / fl } : { x: 1, y: 0 }, bestScore = -1;
  const offset = Math.floor(g.rand() * 16);
  for (let n = 0; n < 16; n++) {
    const [ux, uy] = DIRS16[(n + offset) % 16];
    // pas en arrière vers le chien
    if (fl > 1e-6 && (ux * fx + uy * fy) / fl < -0.5) continue;
    let free = 0;
    for (let k = 6; k <= 70; k += 6) {
      if (!freeAt(g.world, s.x + ux * k, s.y + uy * k, TUNING.sheepRadius)) break;
      free = k;
    }
    const score = free + (fl > 1e-6 ? ((ux * fx + uy * fy) / fl) * 10 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = { x: ux, y: uy };
    }
  }
  return best;
}

const distToSeg = (p: V, a: Pt, b: Pt) => {
  const c = closestOnSeg(p, a, b);
  return len(p.x - c.x, p.y - c.y);
};

/** Brebis rentrée : dans l'enclos et assez loin de l'entrée. */
const inPen = (pen: Pen, p: V) => inPoly(p.x, p.y, pen.poly) && distToSeg(p, pen.gate[0], pen.gate[1]) > TUNING.sheepRadius * 2.2;
/** Enclos où la brebis est rentrée (indice dans world.pens), -1 sinon. */
export const penAt = (w: World, p: V) => w.pens.findIndex((pen) => inPen(pen, p));
export const isInPen = (w: World, p: V) => penAt(w, p) >= 0;
/** Dans le contour d'un enclos (entrée comprise). */
const insideAnyPen = (w: World, x: number, y: number) => w.pens.some((pen) => inPoly(x, y, pen.poly));
const gateMid = (pen: Pen): V => ({ x: (pen.gate[0][0] + pen.gate[1][0]) / 2, y: (pen.gate[0][1] + pen.gate[1][1]) / 2 });

/* ---------------------------------- état ---------------------------------- */

/** sens d'affichage : 0 sud, 1 ouest, 2 est, 3 nord (ordre des lignes des planches) */
export type Dir = 0 | 1 | 2 | 3;
type Body = { id: number; x: number; y: number; px: number; py: number; vx: number; vy: number; dir: Dir; moving: boolean };
/** `team` : équipe du chien (Duel), 0 sinon */
export type Dog = Body & { kind: DogKind; team: number; stun: number; barkCd: number; barkFx: number };
/**
 * `sprint` : accélération (chien collé) ; `energy` 0 à 1 et `tired` (épuisée) : mode difficile ;
 * `pen` : enclos où elle est rentrée (indice dans world.pens), `home` : sa place dans cet enclos.
 */
export type Sheep = Body & { state: "free" | "penned" | "down" | "dead"; boost: number; sprint: number; energy: number; tired: number; downT: number; stuck: number; nudge: number; nx: number; ny: number; wanderT: number; wx: number; wy: number; pen: number; home: number };
export type Wolf = Body & { state: "hunt" | "flee" | "leave"; target: number; ex: number; ey: number; t: number };
export type Mine = { id: number; x: number; y: number; boomTick: number | null };
export type GameEvent =
  | { type: "bark"; dog: number }
  | { type: "gate"; gate: number; sheep: number }
  | { type: "gateDone"; gate: number }
  | { type: "boom"; mine: number }
  | { type: "penned"; sheep: number; pen: number }
  | { type: "killed"; sheep: number; by: "wolf" | "mine" }
  | { type: "stun"; dog: number }
  | { type: "wolf"; wolf: number }
  | { type: "wolfFled"; wolf: number }
  | { type: "tired"; sheep: number }
  | { type: "end" };

export type Input = { x: number; y: number; bark: boolean };
export const NO_INPUT: Input = { x: 0, y: 0, bark: false };

export type Game = {
  mapId: string;
  mode: Mode;
  seed: number;
  tick: number;
  world: World;
  dogs: Dog[];
  sheep: Sheep[];
  wolves: Wolf[];
  mines: Mine[];
  nextId: number;
  nextWolf: number;
  rand: () => number;
  /** mode Concours : état des obstacles (dans l'ordre) et points ; null dans les autres modes */
  course: null | CourseState;
  /** Duel : brebis rentrées par équipe ; null dans les autres modes */
  score: null | number[];
  /**
   * `points` : mode Concours seulement. Duel : `scores` (brebis par équipe) et `winner` (équipe gagnante,
   * null en cas d'égalité au bout du temps).
   */
  over: null | { tick: number; saved: number; lost: number; total: number; perfect: boolean; points?: number; scores?: number[]; winner?: number | null };
};

/** Duel : brebis qu'il faut pour gagner (la majorité). */
export const duelTarget = (g: Game) => Math.floor(g.sheep.length / 2) + 1;

/**
 * Obstacle du Concours : `idle` (pas encore commencé), `open` (une brebis l'a passé : les autres ont jusqu'à `until`),
 * `done` (bleu, ne rapporte plus rien). `passed` : brebis déjà comptées.
 */
export type GateState = { state: "idle" | "open" | "done"; until: number; passed: number[]; a: Pt; b: Pt };
export type CourseState = { gates: GateState[]; points: number };

/** Les segments [p, q] et [a, b] se coupent-ils ? (passage d'une ligne d'obstacle pendant un pas) */
function crosses(p: V, q: V, a: Pt, b: Pt) {
  const o = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d1 = o(a[0], a[1], b[0], b[1], p.x, p.y), d2 = o(a[0], a[1], b[0], b[1], q.x, q.y);
  const d3 = o(p.x, p.y, q.x, q.y, a[0], a[1]), d4 = o(p.x, p.y, q.x, q.y, b[0], b[1]);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Concours : une brebis qui franchit l'obstacle en cours (le premier qui n'est pas bleu) rapporte un point, une seule fois ;
 * la première ouvre une fenêtre de 5 s pour les autres, puis l'obstacle devient bleu (tout de suite si toutes sont passées).
 * Les suivants ne comptent pas avant.
 */
function stepCourse(g: Game, ev: GameEvent[]) {
  const c = g.course!;
  let cur = c.gates.find((x) => x.state !== "done");
  if (cur?.state === "open" && g.tick >= cur.until) {
    cur.state = "done";
    ev.push({ type: "gateDone", gate: c.gates.indexOf(cur) });
    cur = c.gates.find((x) => x.state !== "done");
  }
  if (!cur) return;
  for (const s of g.sheep) {
    if (s.state !== "free" || cur.passed.includes(s.id) || !crosses({ x: s.px, y: s.py }, s, cur.a, cur.b)) continue;
    cur.passed.push(s.id);
    c.points += CONTEST.perGate;
    ev.push({ type: "gate", gate: c.gates.indexOf(cur), sheep: s.id });
    if (cur.state === "idle") {
      cur.state = "open";
      cur.until = g.tick + CONTEST.window * TICK_RATE;
    }
  }
  // toutes les brebis sont passées : l'obstacle est validé tout de suite, sans attendre la fin des 5 s
  if (cur.state === "open" && g.sheep.every((s) => s.state !== "free" || cur.passed.includes(s.id))) {
    cur.state = "done";
    ev.push({ type: "gateDone", gate: c.gates.indexOf(cur) });
  }
}

const randomFreeCell = (g: Game, ok: (x: number, y: number) => boolean, tries = 4000): V | null => {
  const { cell, cols, rows, ok: grid } = g.world.grid;
  for (let i = 0; i < tries; i++) {
    const k = Math.floor(g.rand() * cols * rows);
    if (!grid[k]) continue;
    const x = (k % cols) * cell + cell / 2, y = Math.floor(k / cols) * cell + cell / 2;
    if (ok(x, y)) return { x, y };
  }
  return null;
};

const body = (id: number, x: number, y: number): Body => ({ id, x, y, px: x, py: y, vx: 0, vy: 0, dir: 0, moving: false });

const newSheep = (id: number, p: V): Sheep => ({ ...body(id, p.x, p.y), state: "free", boost: 0, sprint: 0, energy: 1, tired: 0, downT: 0, stuck: 0, nudge: 0, nx: 0, ny: 0, wanderT: 0, wx: 0, wy: 0, pen: -1, home: -1 });
const newDog = (id: number, x: number, y: number, kind: DogKind, team: number): Dog => ({ ...body(id, x, y), kind, team, stun: 0, barkCd: 0, barkFx: 0 });

/**
 * Nouvelle partie. `dogs` : un chien par joueur (1 en solo, 2 à 4 en multijoueur) ;
 * `teams` (Duel) : équipe de chaque chien, 0 ou 1 (= l'enclos de cette équipe).
 * `tight` : brebis un peu plus proches les unes des autres au départ (parties solo depuis le 19/12/2026). Les parties
 * enregistrées avant n'ont pas ce réglage : sans lui, la même graine doit toujours redonner les mêmes places.
 */
export function createGame(opts: { mapId: string; mode: Mode; seed: number; dogs: DogKind[]; teams?: number[]; tight?: Tight }): Game {
  const def = mapById(opts.mapId);
  if (!def) throw new Error("Carte inconnue.");
  const info = MODE_INFO[opts.mode];
  if (!info) throw new Error("Mode inconnu.");
  if (opts.dogs.length < MIN_DOGS || opts.dogs.length > MAX_DOGS) throw new Error("Nombre de chiens invalide.");
  const world = buildWorld(def);
  const duel = opts.mode === "duel";
  const g: Game = {
    mapId: def.id, mode: opts.mode, seed: opts.seed >>> 0, tick: 0, world,
    dogs: [], sheep: [], wolves: [], mines: [], nextId: 1,
    nextWolf: TUNING.wolfFirst * TICK_RATE,
    rand: rng(opts.seed), over: null, course: null, score: null,
  };
  if (def.course) {
    if (opts.mode !== "concours") throw new Error("Carte du mode Concours.");
    return setupCourse(g, def, info.sheep, opts.dogs);
  }
  if (opts.mode === "concours") throw new Error("Carte inconnue en Concours.");
  if (duel !== !!def.pens) throw new Error(duel ? "Carte inconnue en Duel." : "Carte du Duel.");
  const teams = duel ? opts.dogs.map((_, i) => opts.teams?.[i] ?? i % 2) : opts.dogs.map(() => 0);
  if (duel) {
    if (teams.some((t) => !world.pens.some((p) => p.team === t))) throw new Error("Équipe inconnue.");
    g.score = world.pens.map(() => 0);
  }
  const far = (x: number, y: number, p: V, d: number) => len(x - p.x, y - p.y) >= d;
  const gates = world.pens.map(gateMid);
  // chiens devant l'entrée de l'enclos (de leur équipe en duel) : le premier pile devant, les autres autour,
  // sur des places libres et pas les uns sur les autres
  const AROUND: Pt[] = [[0, 0], [22, 0], [-22, 0], [0, 22], [0, -22], [22, 22], [-22, 22], [22, -22], [-22, -22], [44, 0], [-44, 0], [0, 44], [0, -44]];
  opts.dogs.forEach((kind, i) => {
    const pen = world.pens.find((p) => p.team === teams[i]) ?? world.pens[0];
    const spot = AROUND.map(([ox, oy]) => ({ x: pen.outside.x + ox, y: pen.outside.y + oy }))
      .find((p) => (i === 0 || freeAt(world, p.x, p.y, TUNING.dogRadius + 1)) && g.dogs.every((o) => far(p.x, p.y, o, 18))) ?? pen.outside;
    const d = newDog(g.nextId++, spot.x, spot.y, kind, teams[i]);
    collide(world, d, TUNING.dogRadius, false);
    g.dogs.push(d);
  });
  // beaucoup de brebis (coop) : places plus serrées dans l'enclos
  const count = sheepCount(opts.mode, opts.dogs.length);
  for (const pen of world.pens) if (pen.slots.length < count) pen.slots = penSlots(world, pen, count);
  world.penSlots = world.pens[0].slots;
  // duel : brebis à égale distance des enclos (à 60 px près), pour qu'aucune équipe ne soit avantagée
  const fair = (x: number, y: number) => !duel || Math.abs(len(x - gates[0].x, y - gates[0].y) - len(x - gates[1].x, y - gates[1].y)) < 60;
  // brebis : loin des enclos et des chiens, écartées les unes des autres
  // niveaux 3 et 4 : centre du groupe de chaque brebis
  const centers: V[] = [];
  const shape = opts.tight === 3 || opts.tight === 4 ? GROUP_SHAPE[opts.tight] : null;
  const groups = shape ? GROUPS[opts.mode] : undefined;
  if (groups) {
    const open = (x: number, y: number) => gates.every((gt) => far(x, y, gt, 150)) && !insideAnyPen(world, x, y) && g.dogs.every((d) => far(x, y, d, 120));
    const gapOf = (set: V[]) => Math.min(...set.flatMap((a, j) => set.slice(j + 1).map((b) => len(a.x - b.x, a.y - b.y))));
    let best = groups.map(() => randomFreeCell(g, open) ?? { ...world.outside });
    for (let i = 0; i < GROUP_DRAWS; i++) {
      const p = randomFreeCell(g, open);
      const set = best.map((c, j) => (p && j === i % best.length ? p : c));
      if (gapOf(set) > gapOf(best)) best = set;
    }
    best.forEach((c, i) => {
      for (let k = 0; k < groups[i]; k++) centers.push(c);
    });
  }
  for (let n = 0; n < count; n++) {
    const good = (x: number, y: number) => fair(x, y) && gates.every((gt) => far(x, y, gt, 150)) && !insideAnyPen(world, x, y) && g.dogs.every((d) => far(x, y, d, 120)) && g.sheep.every((s) => far(x, y, s, 30));
    const near = (max: number, next = max) => randomFreeCell(g, (x, y) => g.sheep.every((s) => !far(x, y, s, max * def.w)) && (!g.sheep.length || g.sheep.some((s) => !far(x, y, s, next * def.w))) && good(x, y));
    let p: V | null = null;
    if (opts.tight === true) p = near(TIGHT_1);
    // pas de place : on élargit petit à petit, au lieu de poser une brebis n'importe où
    else if (opts.tight === 2) for (let k = TIGHT_2; !p && k < 1; k += 0.05) p = near(k, k - TIGHT_2 + TIGHT_2_NEXT);
    else if (shape && centers[n]) for (let k = shape.radius; !p && k < 1; k += 0.02) p = randomFreeCell(g, (x, y) => !far(x, y, centers[n], k * def.w) && g.sheep.every((s) => far(x, y, s, shape.gap)) && good(x, y));
    p ??= randomFreeCell(g, good);
    p ??= randomFreeCell(g, (x, y) => !insideAnyPen(world, x, y) && g.sheep.every((s) => far(x, y, s, 20)));
    if (!p) break;
    g.sheep.push(newSheep(g.nextId++, p));
  }
  // mines visibles : loin des enclos (clôture et entrée), des chiens, des brebis et des autres mines
  const nearPen = (x: number, y: number) => insideAnyPen(world, x, y) || [...world.fence, ...world.pens.map((p) => p.gate)].some(([a, b]) => distToSeg({ x, y }, a, b) < TUNING.minePenGap);
  for (let n = 0; n < info.mines; n++) {
    const p = randomFreeCell(g, (x, y) => gates.every((gt) => far(x, y, gt, 110)) && !nearPen(x, y) && g.dogs.every((d) => far(x, y, d, 90)) && g.sheep.every((s) => far(x, y, s, 45)) && g.mines.every((m) => far(x, y, m, 70)));
    if (p) g.mines.push({ id: g.nextId++, x: p.x, y: p.y, boomTick: null });
  }
  return g;
}

/** Concours : chien à son départ, brebis groupées dans leur zone, obstacles pas commencés. */
function setupCourse(g: Game, def: MapDef, sheep: number, dogs: DogKind[]): Game {
  const W = def.w, H = def.h, course = def.course!;
  dogs.forEach((kind, i) => {
    const d = newDog(g.nextId++, g.world.outside.x + i * 22, g.world.outside.y, kind, 0);
    collide(g.world, d, TUNING.dogRadius, false);
    g.dogs.push(d);
  });
  const [l, t, r, b] = course.sheep;
  for (let n = 0; n < sheep; n++) {
    const p =
      randomFreeCell(g, (x, y) => x >= l * W && x <= r * W && y >= t * H && y <= b * H && g.sheep.every((s) => len(x - s.x, y - s.y) >= 26), 20000) ??
      randomFreeCell(g, (x, y) => x >= l * W && g.sheep.every((s) => len(x - s.x, y - s.y) >= 18), 20000);
    if (!p) break;
    g.sheep.push(newSheep(g.nextId++, p));
  }
  g.course = {
    points: 0,
    gates: course.gates.map(([a, b]) => ({ state: "idle", until: 0, passed: [], a: [a[0] * W, a[1] * H], b: [b[0] * W, b[1] * H] })),
  };
  return g;
}

const dirOf = (vx: number, vy: number, prev: Dir): Dir => {
  if (Math.abs(vx) < 1e-3 && Math.abs(vy) < 1e-3) return prev;
  return Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
};

/** Première place libre de l'enclos `pen` (la plus proche du milieu), -1 s'il n'y en a plus. */
function freeSlot(g: Game, pen: number) {
  const used = new Set(g.sheep.filter((o) => o.state === "penned" && o.pen === pen).map((o) => o.home));
  const slots = g.world.pens[pen].slots;
  for (let i = 0; i < slots.length; i++) if (!used.has(i)) return i;
  return -1;
}

/** Brebis rentrée : marche jusqu'à sa place, puis piétine sur place (moins de PEN_WOBBLE pixels). */
const PEN_WOBBLE = 3;
function stepPenned(g: Game, s: Sheep) {
  const T = TUNING, h = g.world.pens[s.pen].slots[s.home];
  s.wanderT -= DT;
  if (s.wanderT <= 0) {
    s.wanderT = 1 + g.rand() * 2.5;
    const a = g.rand() * Math.PI * 2, r = g.rand() < 0.4 ? 0 : g.rand() * PEN_WOBBLE;
    s.wx = Math.cos(a) * r;
    s.wy = Math.sin(a) * r;
  }
  const tx = h.x + s.wx - s.x, ty = h.y + s.wy - s.y, d = len(tx, ty);
  const far = len(h.x - s.x, h.y - s.y) > PEN_WOBBLE + 1;
  const speed = far ? T.sheepSpeed * 0.7 : 10;
  const want = d > 0.3 ? Math.min(speed, d / DT) : 0;
  const vx = d > 1e-6 ? (tx / d) * want : 0, vy = d > 1e-6 ? (ty / d) * want : 0;
  s.vx += (vx - s.vx) * 0.25;
  s.vy += (vy - s.vy) * 0.25;
  const bx = s.x, by = s.y;
  s.x += s.vx * DT;
  s.y += s.vy * DT;
  // arrivée : jamais plus de quelques pixels de sa place
  const ox = s.x - h.x, oy = s.y - h.y, od = len(ox, oy);
  if (!far && od > PEN_WOBBLE) {
    s.x = h.x + (ox / od) * PEN_WOBBLE;
    s.y = h.y + (oy / od) * PEN_WOBBLE;
  }
  if (far) collide(g.world, s, T.sheepRadius, true);
  s.moving = len(s.x - bx, s.y - by) > 0.25;
  s.dir = dirOf(s.vx, s.vy, s.dir);
  s.energy = Math.min(1, s.energy + T.energyRegain * DT);
}

const alive = (s: Sheep) => s.state === "free" || s.state === "penned";

/** Avance d'un pas. `inputs[i]` : commande du chien i. Renvoie les événements du pas (sons, effets). */
export function step(g: Game, inputs: Input[]): GameEvent[] {
  const ev: GameEvent[] = [];
  if (g.over) return ev;
  const w = g.world;
  const T = TUNING;
  g.tick++;
  for (const b of [...g.dogs, ...g.sheep, ...g.wolves]) {
    b.px = b.x;
    b.py = b.y;
  }

  /* chiens */
  g.dogs.forEach((d, i) => {
    const inp = inputs[i] ?? NO_INPUT;
    d.barkCd = Math.max(0, d.barkCd - DT);
    d.barkFx = Math.max(0, d.barkFx - DT);
    if (d.stun > 0) {
      d.stun = Math.max(0, d.stun - DT);
      d.vx = d.vy = 0;
      d.moving = false;
      return;
    }
    let ix = Math.max(-8, Math.min(8, Math.round(inp.x))), iy = Math.max(-8, Math.min(8, Math.round(inp.y)));
    const m = len(ix, iy);
    if (m > 8) {
      ix = (ix / m) * 8;
      iy = (iy / m) * 8;
    }
    // ±8 = pleine vitesse ; diagonale au clavier (8, 8) ramenée à la même vitesse
    d.vx = (ix / 8) * T.dogSpeed;
    d.vy = (iy / 8) * T.dogSpeed;
    d.x += d.vx * DT;
    d.y += d.vy * DT;
    collide(w, d, T.dogRadius, false);
    d.moving = m > 0;
    d.dir = dirOf(d.vx, d.vy, d.dir);
    if (inp.bark && d.barkCd <= 0) {
      d.barkCd = T.barkCooldown;
      d.barkFx = 0.5;
      ev.push({ type: "bark", dog: d.id });
      for (const s of g.sheep) if (s.state === "free" && len(s.x - d.x, s.y - d.y) < T.barkRadius) s.boost = T.barkTime; // renouvelé, pas cumulé
    }
  });

  /* brebis */
  for (const s of g.sheep) {
    if (s.state === "down") {
      s.downT -= DT;
      if (s.downT <= 0) s.state = "dead";
      continue;
    }
    if (s.state === "dead") continue;
    s.boost = Math.max(0, s.boost - DT);
    s.sprint = Math.max(0, s.sprint - DT);
    // épuisée (mode difficile) : ne bouge plus pendant un moment
    if (s.tired > 0) {
      s.tired = Math.max(0, s.tired - DT);
      if (s.tired === 0) s.energy = T.tiredRefill;
      s.vx = s.vy = 0;
      s.moving = false;
      continue;
    }
    // rentrée : elle gagne sa place et y reste, en bougeant de quelques pixels seulement
    if (s.state === "penned" && s.home >= 0) {
      stepPenned(g, s);
      continue;
    }
    let dx = 0, dy = 0, fear = 0;
    if (s.state === "free") {
      for (const d of g.dogs) {
        let ax = s.x - d.x, ay = s.y - d.y, dist = len(ax, ay);
        if (dist >= T.fleeRadius) continue;
        if (dist < 1e-3) {
          ax = s.id % 2 ? 1 : -1; // positions confondues : une direction fixe
          ay = 0;
          dist = 1;
        }
        const k = 1 - dist / T.fleeRadius;
        if (dist < T.sprintRadius) s.sprint = T.sprintTime; // chien collé : elle accélère
        dx += (ax / dist) * k;
        dy += (ay / dist) * k;
        fear = Math.max(fear, k);
      }
      for (const wf of g.wolves) {
        const ax = s.x - wf.x, ay = s.y - wf.y, dist = len(ax, ay);
        if (dist >= 90 || dist < 1e-3) continue;
        const k = 0.7 * (1 - dist / 90);
        dx += (ax / dist) * k;
        dy += (ay / dist) * k;
        fear = Math.max(fear, k);
      }
    }
    /*
     * Instinct grégaire : une brebis qui fuit le chien se dirige surtout vers ses congénères proches
     * (et suit la direction de celles qui courent déjà), au lieu de partir seule à l'opposé du chien.
     * Sans chien à proximité (elle broute), elle va où elle veut.
     */
    let cx = 0, cy = 0, cn = 0, avx = 0, avy = 0, an = 0;
    const sep = { x: 0, y: 0 };
    for (const o of g.sheep) {
      if (o === s || !alive(o)) continue;
      const ax = s.x - o.x, ay = s.y - o.y, dist = len(ax, ay);
      // les brebis s'écartent un peu les unes des autres
      if (dist < T.sheepRadius * 2.6 && dist > 1e-3) {
        const k = (1 - dist / (T.sheepRadius * 2.6)) * 0.6;
        sep.x += (ax / dist) * k;
        sep.y += (ay / dist) * k;
      }
      if (s.state === "free" && o.state === "free" && dist < T.flockRadius) {
        cx += o.x;
        cy += o.y;
        cn++;
        if (len(o.vx, o.vy) > 8) {
          avx += o.vx;
          avy += o.vy;
          an++;
        }
      }
    }
    if (cn && fear > 0.05) {
      const fl = len(dx, dy);
      const fx = fl > 1e-6 ? dx / fl : 0, fy = fl > 1e-6 ? dy / fl : 0;
      const ax = cx / cn - s.x, ay = cy / cn - s.y, dist = len(ax, ay);
      let px = 0, py = 0, w = 0;
      if (dist > 1e-3) {
        px = ax / dist;
        py = ay / dist;
        // déjà au milieu du groupe : l'attirance s'efface ; groupe du côté du chien : elle ne fonce pas vers lui
        w = Math.min(1, dist / 22);
        const toward = px * fx + py * fy;
        if (toward < -0.2) w *= Math.max(0, 1 + toward);
      }
      // direction des brebis qui courent déjà
      const al = len(avx, avy);
      const lx = an && al > 1e-6 ? avx / al : 0, ly = an && al > 1e-6 ? avy / al : 0;
      dx = (fx * (1 - T.flockPull) + px * T.flockPull * w + lx * 0.3) * fear;
      dy = (fy * (1 - T.flockPull) + py * T.flockPull * w + ly * 0.3) * fear;
      // garder une vitesse de fuite à peu près égale, quel que soit le mélange
      const m2 = len(dx, dy);
      if (m2 > 1e-6 && m2 < fear * 0.8) {
        dx = (dx / m2) * fear * 0.8;
        dy = (dy / m2) * fear * 0.8;
      }
    }
    dx += sep.x;
    dy += sep.y;
    // broute : petits pas au hasard quand rien ne l'effraie
    s.wanderT -= DT;
    if (s.wanderT <= 0) {
      s.wanderT = 1.5 + g.rand() * 3;
      const moveNow = g.rand() < 0.45;
      const ax = g.rand() * 2 - 1, ay = g.rand() * 2 - 1, dist = len(ax, ay) || 1;
      s.wx = moveNow ? ax / dist : 0;
      s.wy = moveNow ? ay / dist : 0;
    }
    if (fear < 0.05) {
      dx += s.wx * 0.18;
      dy += s.wy * 0.18;
    }
    if (s.state === "free") {
      // s'écarter des murs : la fuite glisse le long de l'obstacle au lieu de s'y coller
      const wp = wallPush(w, s, T.sheepRadius, 24);
      dx += wp.x * (0.12 + 0.9 * fear);
      dy += wp.y * (0.12 + 0.9 * fear);
    }
    // coincée dans un angle : un coup de côté pendant un moment
    if (s.nudge > 0) {
      s.nudge -= DT;
      dx += s.nx * 0.8;
      dy += s.ny * 0.8;
    }
    const m = len(dx, dy);
    // aboiement et chien collé ne se cumulent pas : la plus forte des deux accélérations
    const boostK = Math.max(s.boost > 0 ? T.barkBoost : 1, s.sprint > 0 ? T.sprintBoost : 1);
    const speed = T.sheepSpeed * boostK;
    const want = Math.min(1, m);
    const tx = m > 1e-6 ? (dx / m) * want * speed : 0, ty = m > 1e-6 ? (dy / m) * want * speed : 0;
    // changement de direction lissé
    s.vx += (tx - s.vx) * 0.22;
    s.vy += (ty - s.vy) * 0.22;
    const bx = s.x, by = s.y;
    s.x += s.vx * DT;
    s.y += s.vy * DT;
    collide(w, s, T.sheepRadius, s.state === "penned");
    const moved = len(s.x - bx, s.y - by);
    s.moving = moved > 0.25;
    s.dir = dirOf(s.vx, s.vy, s.dir);
    // mode difficile : la fuite fatigue (d'autant plus vite qu'elle court vite), le calme repose
    if (MODE_INFO[g.mode].energy && s.state === "free") {
      if (fear > 0.05) s.energy -= T.energyDrain * (len(s.vx, s.vy) / T.sheepSpeed) * DT;
      else s.energy = Math.min(1, s.energy + T.energyRegain * DT);
      if (s.energy <= 0) {
        s.energy = 0;
        s.tired = T.tiredTime;
        s.vx = s.vy = 0;
        s.boost = s.sprint = 0;
        ev.push({ type: "tired", sheep: s.id });
      }
    }
    if (fear > 0.3 && moved < 0.4 && s.nudge <= 0) {
      s.stuck += DT;
      if (s.stuck > 0.7) {
        // acculée : elle s'échappe vers l'espace le plus dégagé, en passant à côté du chien s'il le faut
        const esc = escapeDir(g, s, dx, dy);
        s.nx = esc.x;
        s.ny = esc.y;
        s.nudge = 0.8;
        s.stuck = 0;
      }
    } else s.stuck = 0;
    const pen = s.state === "free" ? penAt(w, s) : -1;
    if (pen >= 0) {
      s.state = "penned";
      s.boost = s.sprint = 0;
      s.pen = pen;
      s.home = freeSlot(g, pen);
      // duel : la brebis reste dans cet enclos (l'entrée lui est fermée) et compte pour son équipe
      if (g.score) g.score[w.pens[pen].team]++;
      ev.push({ type: "penned", sheep: s.id, pen });
    }
  }

  /* chocs entre animaux (positions corrigées par paires) */
  const solids: { b: Body; r: number }[] = [
    ...g.dogs.map((b) => ({ b, r: T.dogRadius })),
    ...g.sheep.filter(alive).map((b) => ({ b, r: T.sheepRadius })),
    ...g.wolves.map((b) => ({ b, r: T.wolfRadius })),
  ];
  const fixed = new Set<Body>(g.sheep.filter((s) => s.state === "penned" && s.home >= 0));
  for (let i = 0; i < solids.length; i++)
    for (let j = i + 1; j < solids.length; j++) {
      const A = solids[i], B = solids[j];
      const dx = B.b.x - A.b.x, dy = B.b.y - A.b.y, d = len(dx, dy), min = A.r + B.r;
      if (d >= min) continue;
      const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
      // une brebis à sa place dans l'enclos ne se laisse pas pousser
      const fa = fixed.has(A.b), fb = fixed.has(B.b);
      if (fa && fb) continue;
      const pa = fa ? 0 : fb ? 1 : 0.5, pb = 1 - pa;
      A.b.x -= nx * (min - d) * pa;
      A.b.y -= ny * (min - d) * pa;
      B.b.x += nx * (min - d) * pb;
      B.b.y += ny * (min - d) * pb;
    }
  for (const d of g.dogs) collide(w, d, T.dogRadius, false);
  for (const s of g.sheep) if (alive(s) && !fixed.has(s)) collide(w, s, T.sheepRadius, s.state === "penned");

  /* loups (mode difficile) */
  if (MODE_INFO[g.mode].wolves && g.tick >= g.nextWolf) {
    g.nextWolf = g.tick + T.wolfEvery * TICK_RATE;
    spawnWolf(g, ev);
  }
  for (const wf of g.wolves) stepWolf(g, wf, ev);
  g.wolves = g.wolves.filter((wf) => wf.t >= 0);

  /* mines */
  for (const mn of g.mines) {
    if (mn.boomTick !== null) continue;
    const hit =
      g.dogs.some((d) => len(d.x - mn.x, d.y - mn.y) < T.mineTrigger + T.dogRadius * 0.5) ||
      g.sheep.some((s) => s.state === "free" && len(s.x - mn.x, s.y - mn.y) < T.mineTrigger + T.sheepRadius * 0.5) ||
      g.wolves.some((wf) => len(wf.x - mn.x, wf.y - mn.y) < T.mineTrigger + T.wolfRadius * 0.5);
    if (!hit) continue;
    mn.boomTick = g.tick;
    ev.push({ type: "boom", mine: mn.id });
    for (const s of g.sheep)
      if (s.state === "free" && len(s.x - mn.x, s.y - mn.y) < T.mineBlast) {
        s.state = "down";
        s.downT = T.downTime;
        ev.push({ type: "killed", sheep: s.id, by: "mine" });
      }
    for (const d of g.dogs)
      if (len(d.x - mn.x, d.y - mn.y) < T.mineBlast) {
        d.stun = T.stunTime;
        ev.push({ type: "stun", dog: d.id });
      }
    for (const wf of g.wolves) if (len(wf.x - mn.x, wf.y - mn.y) < T.mineBlast) wf.t = -1;
  }
  g.wolves = g.wolves.filter((wf) => wf.t >= 0);

  /* fin */
  if (g.course) {
    stepCourse(g, ev);
    // Concours : les 4 obstacles terminés (bleus), ou la minute écoulée
    if (g.course.gates.every((x) => x.state === "done") || g.tick >= CONTEST.time * TICK_RATE) {
      const lost = g.sheep.filter((s) => !alive(s)).length;
      g.over = { tick: g.tick, saved: g.sheep.length - lost, lost, total: g.sheep.length, perfect: true, points: g.course.points };
      ev.push({ type: "end" });
    }
    return ev;
  }
  if (g.score) {
    // Duel : une équipe a la majorité des brebis, ou le temps est écoulé (la mieux placée gagne, sinon égalité)
    const best = Math.max(...g.score);
    const leaders = g.score.flatMap((v, team) => (v === best ? [team] : []));
    if (best >= duelTarget(g) || g.tick >= DUEL.time * TICK_RATE) {
      const saved = g.sheep.filter((s) => s.state === "penned").length;
      g.over = { tick: g.tick, saved, lost: 0, total: g.sheep.length, perfect: false, scores: [...g.score], winner: leaders.length === 1 ? leaders[0] : null };
      ev.push({ type: "end" });
    }
    return ev;
  }
  const total = g.sheep.length;
  const saved = g.sheep.filter((s) => s.state === "penned").length;
  const living = g.sheep.filter(alive).length;
  const dying = g.sheep.some((s) => s.state === "down");
  if (!dying && (living === 0 || saved === living || g.tick >= MAX_TICKS)) {
    g.over = { tick: g.tick, saved, lost: total - living, total, perfect: saved === total && g.tick < MAX_TICKS };
    ev.push({ type: "end" });
  }
  return ev;
}

/** Bord de la carte le plus proche d'un point (pour les entrées et sorties des loups). */
function nearestEdge(w: World, x: number, y: number): V {
  const [l, t, r, b] = w.bounds;
  const opts: [number, V][] = [
    [x - l, { x: l - 30, y }],
    [r - x, { x: r + 30, y }],
    [y - t, { x, y: t - 30 }],
    [b - y, { x, y: b + 30 }],
  ];
  opts.sort((a, c) => a[0] - c[0]);
  return opts[0][1];
}

function spawnWolf(g: Game, ev: GameEvent[]) {
  const w = g.world;
  const [l, t, r, b] = w.bounds;
  // case accessible près d'un bord, loin du chien et de l'enclos
  const gate = { x: (w.gate[0][0] + w.gate[1][0]) / 2, y: (w.gate[0][1] + w.gate[1][1]) / 2 };
  const p = randomFreeCell(g, (x, y) => Math.min(x - l, r - x, y - t, b - y) < 40 && g.dogs.every((d) => len(x - d.x, y - d.y) > 200) && len(x - gate.x, y - gate.y) > 150);
  if (!p) return;
  const e = nearestEdge(w, p.x, p.y);
  const wf: Wolf = { ...body(g.nextId++, p.x, p.y), state: "hunt", target: -1, ex: e.x, ey: e.y, t: 0 };
  g.wolves.push(wf);
  ev.push({ type: "wolf", wolf: wf.id });
}

function stepWolf(g: Game, wf: Wolf, ev: GameEvent[]) {
  const T = TUNING;
  const w = g.world;
  wf.t += DT;
  let tx = wf.ex, ty = wf.ey, speed = T.wolfFleeSpeed;
  if (wf.state === "hunt") {
    // la brebis libre la plus proche
    let best: Sheep | null = null, bd = Infinity;
    for (const s of g.sheep) {
      if (s.state !== "free") continue;
      const d = len(s.x - wf.x, s.y - wf.y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    if (!best) wf.state = "leave";
    else {
      wf.target = best.id;
      // le chien s'est mis entre le loup et la brebis : le loup s'enfuit
      const a: Pt = [wf.x, wf.y], b: Pt = [best.x, best.y];
      const blocked = g.dogs.some((d) => {
        if (d.stun > 0) return false;
        const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy;
        if (l2 < 1) return false;
        const k = ((d.x - a[0]) * vx + (d.y - a[1]) * vy) / l2;
        return k > 0 && k < 1.15 && distToSeg(d, a, b) < T.wolfBlockWidth && len(d.x - wf.x, d.y - wf.y) < 170;
      });
      if (blocked) {
        wf.state = "flee";
        const e = nearestEdge(w, wf.x, wf.y);
        wf.ex = e.x;
        wf.ey = e.y;
        ev.push({ type: "wolfFled", wolf: wf.id });
      } else if (bd < T.wolfRadius + T.sheepRadius + 2) {
        best.state = "down";
        best.downT = T.downTime;
        ev.push({ type: "killed", sheep: best.id, by: "wolf" });
        wf.state = "leave";
      } else {
        tx = best.x;
        ty = best.y;
        speed = T.wolfSpeed;
      }
    }
  }
  if (wf.state === "flee") {
    // fuit en s'écartant du chien le plus proche
    let d: Dog | undefined, dd = Infinity;
    for (const o of g.dogs) {
      const l = len(o.x - wf.x, o.y - wf.y);
      if (l < dd) {
        dd = l;
        d = o;
      }
    }
    if (d) {
      const ax = wf.x - d.x, ay = wf.y - d.y, l = len(ax, ay) || 1;
      tx = wf.x + (ax / l) * 60 + (wf.ex - wf.x) * 0.3;
      ty = wf.y + (ay / l) * 60 + (wf.ey - wf.y) * 0.3;
    }
  }
  const ax = tx - wf.x, ay = ty - wf.y, l = len(ax, ay);
  const wantX = l > 1e-6 ? (ax / l) * speed : 0, wantY = l > 1e-6 ? (ay / l) * speed : 0;
  wf.vx += (wantX - wf.vx) * 0.3;
  wf.vy += (wantY - wf.vy) * 0.3;
  wf.x += wf.vx * DT;
  wf.y += wf.vy * DT;
  wf.moving = true;
  wf.dir = dirOf(wf.vx, wf.vy, wf.dir);
  // le loup atteint le bord de la carte : il sort (retiré)
  const [L, Tp, R, B] = w.bounds;
  const edge = T.wolfRadius + 2;
  if (wf.state !== "hunt" && (wf.x < L + edge || wf.x > R - edge || wf.y < Tp + edge || wf.y > B - edge)) {
    wf.t = -1;
    return;
  }
  if (wf.t > 25) wf.t = -1; // sécurité : jamais coincé indéfiniment
  else collide(w, wf, T.wolfRadius, true);
}

/* ---------------------------------- rejeu ---------------------------------- */

/** Commandes d'une partie : [pas, x, y, aboie] à chaque changement (valables jusqu'au suivant). */
export type InputLog = [number, number, number, 0 | 1][];

/** Rejoue une partie entière à partir des commandes (serveur : vérification du temps). */
export function replay(opts: { mapId: string; mode: Mode; seed: number; dog: DogKind; tight?: Tight }, log: InputLog, maxTicks = MAX_TICKS): Game {
  const g = createGame({ mapId: opts.mapId, mode: opts.mode, seed: opts.seed, dogs: [opts.dog], tight: opts.tight });
  let k = 0;
  let cur: Input = NO_INPUT;
  while (!g.over && g.tick < maxTicks) {
    while (k < log.length && log[k][0] <= g.tick) {
      cur = { x: log[k][1], y: log[k][2], bark: log[k][3] === 1 };
      k++;
    }
    step(g, [cur]);
  }
  return g;
}

/** Temps affiché : « 1:23.4 ». */
export function formatTime(ticks: number) {
  const tenths = Math.floor((ticks * 10) / TICK_RATE);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, "0")}.${tenths % 10}`;
}
