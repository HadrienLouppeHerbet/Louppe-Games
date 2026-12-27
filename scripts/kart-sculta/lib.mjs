// Écrit des scripts Sculta en coordonnées du jeu : x à droite de l'écran, y en haut, z vers l'avant. (Sculta : z en haut, avant = -y)
const f = (v) => String(Math.round(v * 10000) / 10000);
export const P = (x, y, z) => `(${f(x)},${f(-z)},${f(y)})`;
/** formes fondues : maille plus grosse, puis allégée (les normales douces cachent la différence) */
const light = (e) => e.replace(/smooth_add\((\w+), ([\d.]+)\)/g, "smooth_add($1, $2, voxel_size=0.034)").replace(/decimate\(ratio=([\d.]+)\)/, (_, r) => `decimate(ratio=${f(r * 0.5)})`);
/** allège les pièces rondes : les triangles inutiles des faces plates partent en premier */
const thin = (role, e) => (/decimate|^cone|^box\(.*segs=1\) \| (rot|move)/.test(e) || role === "lug" || /segs=6,axis/.test(e) ? e : `${e} | decimate(ratio=${/^(sphere|torus|tube|cyl)/.test(e) ? 0.62 : 0.5})`);
export class Model {
  constructor(name) { this.name = name; this.lines = []; this.n = 0; }
  /** pièce visible : `role` donne sa matière et sa couleur */
  add(role, expr) { const list = Array.isArray(expr) ? expr : [expr]; for (const e of list) this.lines.push(`${role}_${this.n++} = ${thin(role, light(e))}`); return this; }
  tmp(expr) { const id = `_t${this.n++}`; this.lines.push(`${id} = ${light(expr)}`); return id; }
  get text() { return this.lines.join("\n") + "\n"; }
}
export const box = (w, h, d, x, y, z, r = 0.04, segs = 2) => `box(${f(w)},${f(d)},${f(h)}) | bevel(all, ${f(Math.min(r, w / 2.1, h / 2.1, d / 2.1))}, segs=${segs}) | move${P(x, y, z)}`;
export const tilt = (e, rx, x, y, z) => { const i = e.lastIndexOf(" | move"); return `${e.slice(0, i)} | rot(${f(-rx * 57.2958 * -1)},0,0) | move${P(x, y, z)}`; };
export const cyl = (axis, r, len, x, y, z, segs = 14, b = 0) => `cyl(${f(r)},${f(len)},segs=${segs},axis=${{ x: "x", y: "z", z: "y" }[axis]})${b ? ` | bevel(sharp, ${f(b)}, segs=2)` : ""} | move${P(x, y, z)}`;
export const ball = (r, x, y, z, segs = 10) => `sphere(${f(r)},segs=${segs},rings=${Math.round(segs * 0.6)}) | move${P(x, y, z)}`;
export const egg = (a, b, c, x, y, z, segs = 12) => `sphere(1,segs=${segs},rings=${Math.round(segs * 0.6)}) | scale(${f(a)},${f(c)},${f(b)}) | move${P(x, y, z)}`;
export const tube = (pts, r) => `tube([${pts.map((p) => P(...p)).join(",")}], r=${f(r)}, segs=8)`;
export const curve = (pts, r, segs = 10) => `tube(bezier([${pts.map((p) => P(...p)).join(",")}], segs=${segs}), r=${f(r)}, segs=8)`;
/** profil vu de côté : points [z, y], épaissi en largeur autour de x */
export const side = (pts, w, x = 0, round = 0.1, b = 0.05, segs = 2) => `extrude2d([${pts.map(([z, y]) => `(${f(-z)},${f(y)})`).join(",")}] | fillet2d(${f(round)}, segs=4), ${f(x - w / 2)}, ${f(x + w / 2)}, plane="yz") | bevel("sharp:50", ${f(b)}, segs=${segs})`;
/** aile de roue : profil arrondi tiré le long d'un arc autour de (z, y) ; angles en degrés depuis l'avant */
export const fender = (z, y, r, from, to, w, x, t = 0.09, b = 0.035, n = 11) => { const out = []; for (let i = 0; i <= n; i++) { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; out.push(P(x, y + Math.sin(a) * (r + t / 2), z + Math.cos(a) * (r + t / 2))); } return `sweep(rect2d(${f(t)},${f(w)},r=${f(Math.min(b, t * 0.45))},segs=2), [${out.join(",")}], up=(1,0,0))`; };
/** forme tournée autour de l'axe x : profil [rayon, x] */
export const lathe = (pts, x, y, z, segs = 28, flip = 1) => `revolve([${pts.map(([r, h]) => `(${f(r)},${f(h * flip)})`).join(",")}], segs=${segs}) | rot(0,90,0) | move${P(x, y, z)}`;
export const both = (fn) => [-1, 1].flatMap(fn);
export { f };
