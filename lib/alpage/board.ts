/**
 * Terres d'Alpage : géométrie du plateau (19 terrains à 6 côtés, 54 carrefours, 72 bords de chemin).
 * Coordonnées : côté d'un terrain = 1, centre du plateau en (0, 0), y vers le bas. Sans règle du jeu : utilisé aussi par l'écran.
 */
export type Vert = { x: number; y: number; hexes: number[]; edges: number[]; adj: number[] };
export type Edge = { a: number; b: number; hexes: number[] };

export const HEXES: { x: number; y: number; verts: number[] }[] = [];
export const VERTS: Vert[] = [];
export const EDGES: Edge[] = [];

const vKey = new Map<string, number>();
const eKey = new Map<string, number>();
for (let r = -2; r <= 2; r++)
  for (let q = Math.max(-2, -r - 2); q <= Math.min(2, -r + 2); q++) {
    const h = HEXES.length;
    const x = Math.sqrt(3) * (q + r / 2), y = 1.5 * r;
    const verts: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 90);
      const vx = x + Math.cos(a), vy = y + Math.sin(a);
      const k = `${Math.round(vx * 100)},${Math.round(vy * 100)}`;
      let v = vKey.get(k);
      if (v === undefined) {
        v = VERTS.length;
        vKey.set(k, v);
        VERTS.push({ x: vx, y: vy, hexes: [], edges: [], adj: [] });
      }
      VERTS[v].hexes.push(h);
      verts.push(v);
    }
    HEXES.push({ x, y, verts });
    for (let i = 0; i < 6; i++) {
      const a = Math.min(verts[i], verts[(i + 1) % 6]), b = Math.max(verts[i], verts[(i + 1) % 6]);
      const k = `${a},${b}`;
      let e = eKey.get(k);
      if (e === undefined) {
        e = EDGES.length;
        eKey.set(k, e);
        EDGES.push({ a, b, hexes: [] });
        VERTS[a].edges.push(e);
        VERTS[b].edges.push(e);
        VERTS[a].adj.push(b);
        VERTS[b].adj.push(a);
      }
      EDGES[e].hexes.push(h);
    }
  }

/** Terrains voisins de chaque terrain. */
export const HEX_ADJ: number[][] = HEXES.map((_, h) => [...new Set(EDGES.filter((e) => e.hexes.includes(h)).flatMap((e) => e.hexes))].filter((x) => x !== h));

/** Les 30 bords de la rive, dans l'ordre en faisant le tour. */
export const COAST: number[] = (() => {
  const mid = (e: Edge) => Math.atan2(VERTS[e.a].y + VERTS[e.b].y, VERTS[e.a].x + VERTS[e.b].x);
  return EDGES.map((e, i) => ({ e, i })).filter(({ e }) => e.hexes.length === 1).sort((p, q) => mid(p.e) - mid(q.e)).map(({ i }) => i);
})();

/** Bords des 9 pontons (jamais deux sur le même carrefour). */
export const PORT_EDGES = [0, 3, 7, 10, 13, 17, 20, 23, 27].map((k) => COAST[k]);
