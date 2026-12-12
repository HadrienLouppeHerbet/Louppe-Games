/**
 * Tag-Tag : les robots (mode test, pour jouer seul ou compléter une salle). Ils ne comptent pas au classement.
 *
 * Un robot ne « sait » que ce qu'un joueur verrait (fonction `sees`) :
 * - chat : il court vers le joueur visible le plus proche, sinon il se promène ;
 * - fuyard : si le chat est visible et proche, il s'en éloigne, sinon il se promène.
 * Se promener : vers un point libre de sa zone, ou vers un passage (porte, escalier) qu'il franchit.
 * Pour aller quelque part, il suit un chemin calculé sur une grille de la zone (contourne bâtiments et murs) ;
 * pour avancer, il essaie 16 directions sur un petit pas et garde la meilleure qui ne bute pas sur un obstacle ;
 * s'il reste bloqué, il part un moment dans une direction au hasard.
 */
import { mapOf, sees, type Input, type Player, type Room } from "./game.ts";
import type { Landing, TagMap } from "./world.ts";

/** les robots courent un peu moins vite que les joueurs : on peut leur échapper (et les rattraper) */
export const BOT_PACE = 0.88;
const DIRS = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)] as const);

/* ------------------------------ chemins sur grille ------------------------------ */

type Grid = { cs: number; cols: number; rows: number; free: Uint8Array };
const grids = new WeakMap<TagMap, Map<string, Grid>>();
const NEIGH = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

/** grille des cases libres d'une zone (calculée une fois par carte et par zone) */
function gridOf(m: TagMap, z: string): Grid {
  let byZone = grids.get(m);
  if (!byZone) grids.set(m, (byZone = new Map()));
  let g = byZone.get(z);
  if (!g) {
    const cs = Math.max(10, m.R * 1.5),
      cols = Math.ceil(m.W / cs),
      rows = Math.ceil(m.H / cs);
    const free = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) free[j * cols + i] = m.free(z, (i + 0.5) * cs, (j + 0.5) * cs) ? 1 : 0;
    byZone.set(z, (g = { cs, cols, rows, free }));
  }
  return g;
}

/** case libre la plus proche d'un point (les pieds peuvent être libres sans que le centre de leur case le soit) */
function cellAt(g: Grid, x: number, y: number) {
  const i0 = Math.floor(x / g.cs),
    j0 = Math.floor(y / g.cs);
  for (let r = 0; r <= 3; r++)
    for (let j = j0 - r; j <= j0 + r; j++)
      for (let i = i0 - r; i <= i0 + r; i++)
        if (i >= 0 && j >= 0 && i < g.cols && j < g.rows && g.free[j * g.cols + i]) return j * g.cols + i;
  return -1;
}

/** distances (en cases) de chaque case libre jusqu'au but ; -1 : inaccessible */
function field(g: Grid, goal: number) {
  const dist = new Int32Array(g.cols * g.rows).fill(-1);
  if (goal < 0) return dist;
  const queue = new Int32Array(g.cols * g.rows);
  let head = 0,
    tail = 0;
  dist[goal] = 0;
  queue[tail++] = goal;
  while (head < tail) {
    const c = queue[head++],
      i = c % g.cols,
      j = (c - i) / g.cols;
    for (const [a, b] of NEIGH) {
      const u = i + a,
        v = j + b;
      if (u < 0 || v < 0 || u >= g.cols || v >= g.rows) continue;
      const k = v * g.cols + u;
      // en diagonale, seulement si les deux côtés sont libres (pas de coin coupé)
      if (dist[k] >= 0 || !g.free[k] || (a && b && (!g.free[j * g.cols + u] || !g.free[v * g.cols + i]))) continue;
      dist[k] = dist[c] + 1;
      queue[tail++] = k;
    }
  }
  return dist;
}

/** prochain point du chemin : quelques cases plus loin en descendant les distances */
function waypoint(g: Grid, dist: Int32Array, x: number, y: number, ahead = 3) {
  let c = cellAt(g, x, y);
  if (c < 0 || dist[c] < 0) return null;
  for (let s = 0; s < ahead && dist[c] > 0; s++) {
    const i = c % g.cols,
      j = (c - i) / g.cols;
    let best = c;
    for (const [a, b] of NEIGH) {
      const u = i + a,
        v = j + b;
      if (u < 0 || v < 0 || u >= g.cols || v >= g.rows) continue;
      const k = v * g.cols + u;
      if (dist[k] >= 0 && dist[k] < dist[best]) best = k;
    }
    if (best === c) break;
    c = best;
  }
  const i = c % g.cols;
  return { x: (i + 0.5) * g.cs, y: ((c - i) / g.cols + 0.5) * g.cs };
}

/* ------------------------------------ robot ------------------------------------ */

type Brain = {
  /** distances vers le but courant (zone, case du but, date du calcul) */
  path: { z: string; goal: number; at: number; dist: Int32Array } | null;
  tx: number;
  ty: number;
  /** palier visé (passage à franchir une fois arrivé devant) */
  door: Landing | null;
  until: number;
  /** poussée à travers un passage, ou direction de secours quand il est bloqué */
  forced: { x: number; y: number; until: number } | null;
  last: { x: number; y: number; at: number };
  /** nombre de passages franchis la dernière fois (p.j) */
  j: number;
  dir: { x: number; y: number };
};
const brains = new WeakMap<Player, Brain>();

/** un point libre au hasard dans la zone du robot */
function randomSpot(m: TagMap, z: string, rand: () => number) {
  for (let i = 0; i < 80; i++) {
    const x = m.W * (0.04 + 0.92 * rand()),
      y = m.H * (0.04 + 0.92 * rand());
    if (m.free(z, x, y)) return { x, y };
  }
  return null;
}

/** la meilleure des 16 directions selon `score` (plus grand = mieux), sans buter dans un obstacle */
function bestDir(m: TagMap, p: Player, b: Brain, score: (x: number, y: number) => number) {
  const L = m.speed * 0.22;
  let best: { x: number; y: number } | null = null,
    top = -Infinity;
  for (const [dx, dy] of DIRS) {
    if (!m.free(p.z, p.x + (dx * L) / 2, p.y + (dy * L) / 2) || !m.free(p.z, p.x + dx * L, p.y + dy * L)) continue;
    // un peu d'inertie : il ne zigzague pas d'une direction à l'autre
    const s = score(p.x + dx * L, p.y + dy * L) + (dx * b.dir.x + dy * b.dir.y) * L * 0.25;
    if (s > top) {
      top = s;
      best = { x: dx, y: dy };
    }
  }
  return best;
}

/** Commande d'un robot pour ce pas (même forme que celle d'un navigateur). */
export function botInput(r: Room, p: Player, now: number, rand: () => number = Math.random): Input {
  const m = mapOf(r);
  let b = brains.get(p);
  if (!b) brains.set(p, (b = { path: null, tx: p.x, ty: p.y, door: null, until: 0, forced: null, last: { x: p.x, y: p.y, at: now }, j: p.j, dir: { x: 0, y: 0 } }));
  const go = (x: number, y: number): Input => {
    b.dir = { x, y };
    return { x: x * BOT_PACE, y: y * BOT_PACE, at: now };
  };
  /** direction vers (x, y) en suivant le chemin de la grille (recalculé si le but change, ou toutes les `every` ms) */
  const toward = (x: number, y: number, every = Infinity) => {
    const g = gridOf(m, p.z),
      goal = cellAt(g, x, y);
    if (!b.path || b.path.z !== p.z || (b.path.goal !== goal && now - b.path.at > Math.min(every, 400)) || now - b.path.at > every)
      b.path = { z: p.z, goal, at: now, dist: field(g, goal) };
    const w = (Math.hypot(x - p.x, y - p.y) < g.cs * 2 ? null : waypoint(g, b.path.dist, p.x, p.y)) ?? { x, y };
    return bestDir(m, p, b, (a, c) => -Math.hypot(w.x - a, w.y - c));
  };
  if (r.phase !== "play") {
    b.until = 0;
    b.forced = null;
    b.last = { x: p.x, y: p.y, at: now };
    return { x: 0, y: 0, at: now };
  }
  // passage franchi (ou nouvelle manche) : nouvelle zone, nouveau but
  if (p.j !== b.j) {
    b.j = p.j;
    b.until = 0;
    b.door = null;
    b.forced = null;
    b.last = { x: p.x, y: p.y, at: now };
  }
  // bloqué depuis 0,5 s : on part un moment au hasard
  if (now - b.last.at > 500) {
    const moved = Math.hypot(p.x - b.last.x, p.y - b.last.y);
    if (moved < 6 && !b.forced) {
      const [x, y] = DIRS[Math.floor(rand() * DIRS.length)];
      b.forced = { x, y, until: now + 450 };
      b.until = 0;
    }
    b.last = { x: p.x, y: p.y, at: now };
  }
  if (b.forced) {
    if (now < b.forced.until) return go(b.forced.x, b.forced.y);
    b.forced = null;
  }

  const cat = r.players.find((q) => q.n === r.cat);
  if (cat === p) {
    let prey: Player | null = null,
      near = Infinity;
    for (const q of r.players)
      if (q !== p && !q.away && sees(m, p, q)) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < near) {
          near = d;
          prey = q;
        }
      }
    if (prey) {
      const d = toward(prey.x, prey.y, 300);
      if (d) return go(d.x, d.y);
    }
  } else if (cat && !cat.away && sees(m, p, cat) && Math.hypot(cat.x - p.x, cat.y - p.y) < m.reach * 7) {
    const d = bestDir(m, p, b, (x, y) => Math.hypot(cat.x - x, cat.y - y));
    if (d) return go(d.x, d.y);
  }

  // promenade
  if (now > b.until || Math.hypot(b.tx - p.x, b.ty - p.y) < 14) {
    if (b.door && now <= b.until) {
      // devant le passage : on le franchit
      b.forced = { x: b.door.dx, y: b.door.dy, until: now + 700 };
      b.door = null;
      b.until = 0;
      return go(b.forced.x, b.forced.y);
    }
    const doors = m.portals.flatMap((g) => [g.a, g.b]).filter((s) => s.zone === p.z);
    if (doors.length && rand() < 0.35) {
      const s = doors[Math.floor(rand() * doors.length)];
      b.door = s;
      b.tx = s.x - s.dx * 18;
      b.ty = s.y - s.dy * 18;
    } else {
      const spot = randomSpot(m, p.z, rand) ?? { x: p.x, y: p.y };
      b.door = null;
      b.tx = spot.x;
      b.ty = spot.y;
    }
    // le temps d'y aller (avec de la marge pour les détours), puis un autre but
    b.until = now + 2500 + (Math.hypot(b.tx - p.x, b.ty - p.y) / (m.speed * BOT_PACE)) * 1800;
  }
  const d = toward(b.tx, b.ty);
  return d ? go(d.x, d.y) : { x: 0, y: 0, at: now };
}
