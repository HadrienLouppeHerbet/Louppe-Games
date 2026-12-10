/**
 * Robot berger pour les tests de Dog Shepherd : vérifie qu'on peut gagner sur chaque carte.
 * Carte des distances à l'enclos (parcours en largeur sur la grille) ; le robot choisit la brebis libre
 * la plus éloignée, se place derrière elle (à l'opposé de son chemin vers l'enclos) en la contournant, et la pousse.
 */
import { freeAt, type Game, type Input, type InputLog } from "../lib/dogshepherd/sim.ts";

type Field = { cols: number; rows: number; cell: number; d: Int32Array };
const CELL = 6;

function bfs(g: Game, from: { x: number; y: number }[], r: number, avoid: { x: number; y: number; r: number }[] = []): Field {
  const w = g.world;
  const cols = Math.floor(w.def.w / CELL), rows = Math.floor(w.def.h / CELL);
  const d = new Int32Array(cols * rows).fill(-1);
  const free = (i: number, j: number) => {
    const x = i * CELL + CELL / 2, y = j * CELL + CELL / 2;
    return freeAt(w, x, y, r) && avoid.every((a) => Math.hypot(x - a.x, y - a.y) > a.r);
  };
  const q: number[] = [];
  for (const p of from) {
    const k = Math.floor(p.y / CELL) * cols + Math.floor(p.x / CELL);
    if (k >= 0 && k < d.length && d[k] < 0) {
      d[k] = 0;
      q.push(k);
    }
  }
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % cols, j = (k - i) / cols;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const nk = nj * cols + ni;
      if (d[nk] >= 0 || !free(ni, nj)) continue;
      d[nk] = d[k] + 1;
      q.push(nk);
    }
  }
  return { cols, rows, cell: CELL, d };
}

const at = (f: Field, x: number, y: number) => {
  const i = Math.floor(x / f.cell), j = Math.floor(y / f.cell);
  return i < 0 || j < 0 || i >= f.cols || j >= f.rows ? -1 : f.d[j * f.cols + i];
};

/** Direction (unitaire) qui descend la carte des distances depuis un point (moyenne des voisins plus bas). */
function downhill(f: Field, x: number, y: number, reach = 3): { x: number; y: number } | null {
  const i = Math.floor(x / f.cell), j = Math.floor(y / f.cell);
  let here = at(f, x, y);
  if (here < 0) here = 1e9;
  let sx = 0, sy = 0;
  for (let dj = -reach; dj <= reach; dj++)
    for (let di = -reach; di <= reach; di++) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= f.cols || nj >= f.rows) continue;
      const v = f.d[nj * f.cols + ni];
      if (v < 0 || v >= here) continue;
      const gain = here === 1e9 ? 1 : here - v;
      const l = Math.hypot(di, dj);
      sx += (di / l) * gain;
      sy += (dj / l) * gain;
    }
  const l = Math.hypot(sx, sy);
  return l < 1e-6 ? null : { x: sx / l, y: sy / l };
}

export function makeBot(g: Game) {
  const w = g.world;
  const cx = w.penPoly.reduce((s, p) => s + p[0], 0) / w.penPoly.length;
  const cy = w.penPoly.reduce((s, p) => s + p[1], 0) / w.penPoly.length;
  const mines = () => g.mines.filter((m) => m.boomTick === null);
  const sheepField = bfs(g, [{ x: cx, y: cy }], 8, mines().map((m) => ({ x: m.x, y: m.y, r: 40 })));
  let dogField: Field | null = null, goal = { x: 0, y: 0 }, last = -999, focus = -1;
  // brebis qui n'avance plus vers l'enclos : le robot recule un moment pour la laisser sortir de son coin
  let bestDist = Infinity, since = 0, retreat = 0;
  return (): Input => {
    const dog = g.dogs[0];
    const free = g.sheep.filter((s) => s.state === "free");
    if (!free.length) return { x: 0, y: 0, bark: false };
    if (retreat > 0) {
      retreat--;
      const s = free.find((x) => x.id === focus) ?? free[0];
      const ax = dog.x - s.x, ay = dog.y - s.y, l = Math.hypot(ax, ay) || 1;
      return { x: Math.round((ax / l) * 8), y: Math.round((ay / l) * 8), bark: false };
    }
    // brebis la plus loin de l'enclos ; on la garde tant qu'elle reste la plus loin à peu près
    const dist = (s: { x: number; y: number }) => at(sheepField, s.x, s.y);
    let far = free.reduce((m, s) => (dist(s) > dist(m) ? s : m));
    const kept = free.find((s) => s.id === focus);
    if (kept && dist(kept) > dist(far) - 12) far = kept;
    if (far.id !== focus) {
      bestDist = Infinity;
      since = 0;
    }
    focus = far.id;
    const dNow = dist(far) < 0 ? 1e9 : dist(far);
    if (dNow < bestDist - 2) {
      bestDist = dNow;
      since = 0;
    } else if (++since > 90) {
      since = 0;
      bestDist = Infinity;
      retreat = 40;
    }
    const path = downhill(sheepField, far.x, far.y) ?? { x: cx - far.x, y: cy - far.y };
    const pl = Math.hypot(path.x, path.y) || 1;
    const back = { x: path.x / pl, y: path.y / pl };
    // derrière la brebis ; si c'est dans un mur, on tourne un peu autour
    let tx = far.x, ty = far.y;
    search: for (const k of [32, 24, 18]) for (const a of [0, 0.5, -0.5, 1, -1, 1.4, -1.4]) {
      const bx = back.x - a * back.y * 1, by = back.y + a * back.x * 1, bl = Math.hypot(bx, by);
      const x = far.x - (bx / bl) * k, y = far.y - (by / bl) * k;
      if (freeAt(w, x, y, 9)) {
        tx = x;
        ty = y;
        break search;
      }
    }
    const near = Math.hypot(dog.x - tx, dog.y - ty);
    if (g.tick - last > 5 || Math.hypot(tx - goal.x, ty - goal.y) > 12) {
      goal = { x: tx, y: ty };
      // contourner la brebis visée (sauf tout près du but)
      dogField = bfs(g, [goal], 8, [...(near > 30 ? [{ x: far.x, y: far.y, r: 20 }] : []), ...mines().map((m) => ({ x: m.x, y: m.y, r: 24 }))]);
      last = g.tick;
    }
    let mv = near < 5 ? null : downhill(dogField!, dog.x, dog.y, 2);
    if (!mv && near >= 5) mv = { x: (tx - dog.x) / near, y: (ty - dog.y) / near };
    if (!mv) return { x: 0, y: 0, bark: false };
    const slow = near < 25 ? 0.5 : 1;
    return { x: Math.round(mv.x * 8 * slow), y: Math.round(mv.y * 8 * slow), bark: false };
  };
}

/** Joue une partie avec le robot ; renvoie ses commandes (pour le rejeu). */
export function playBot(g: Game, step: (g: Game, i: Input[]) => unknown, maxTicks: number) {
  const bot = makeBot(g);
  const log: InputLog = [];
  let prev = "";
  while (!g.over && g.tick < maxTicks) {
    const inp = bot();
    const key = `${inp.x},${inp.y},${inp.bark ? 1 : 0}`;
    if (key !== prev) {
      log.push([g.tick, inp.x, inp.y, inp.bark ? 1 : 0]);
      prev = key;
    }
    step(g, [inp]);
  }
  return log;
}
