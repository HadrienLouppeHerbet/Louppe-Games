// Les formes de base des engins, avec juste assez de facettes. x à droite, y en haut, z vers l'avant.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const HALF = Math.PI / 2, TAU = Math.PI * 2;
/** finesse des boules et des tubes : baissée pour les passagers et les chiens, vus de loin ou très petits */
let fine = 1;
export function rough(f, go) { const old = fine; fine = f; go(); fine = old; }
const sides = (n) => Math.max(5, Math.round(n * fine));
const V = (p) => new THREE.Vector3(...p);

/** carrosserie : des coupes [z, largeur, bas, haut, carrure, resserrement du haut] reliées en douceur */
export function loft(secs, { n = 20, per = 4, cap = 0.07 } = {}) {
  n = sides(n); const steps = (secs.length - 1) * per, at = (t) => { const f = t * (secs.length - 1), i = Math.min(secs.length - 2, Math.floor(f)), u = f - i, g = (k, j) => secs[Math.max(0, Math.min(secs.length - 1, j))][k] ?? (k === 5 ? 1 : 3); return [0, 1, 2, 3, 4, 5].map((k) => { const a = g(k, i - 1), b = g(k, i), c = g(k, i + 1), d = g(k, i + 2); return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); }); };
  const end = (s, dir) => [0, 1, 2, 3].map((k) => { const a = (k / 3) * HALF, r = cap * (1 - Math.cos(a)); return [s[0] + dir * cap * Math.sin(a), s[1] - 2 * r, s[2] + r, s[3] - r, s[4], s[5]]; });
  const rings = [...end(at(0), -1).reverse(), ...Array.from({ length: steps - 1 }, (_, i) => at((i + 1) / steps)), ...end(at(1), 1)], p = [], ix = [];
  for (const [z, w, y0, y1, e, t] of rings) for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * TAU, c = Math.cos(a), s = Math.sin(a), X = Math.sign(c) * Math.abs(c) ** (2 / e), Y = Math.sign(s) * Math.abs(s) ** (2 / e); p.push((w / 2) * X * (1 + ((t - 1) * (Y + 1)) / 2), (y0 + y1) / 2 + ((y1 - y0) / 2) * Y, z); }
  for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + ((k + 1) % n); ix.push(a, b, a + n, b, b + n, a + n); }
  for (const [r, f] of [[0, 1], [rings.length - 1, 0]]) { const c = p.length / 3, s = rings[r]; p.push(0, (s[2] + s[3]) / 2, s[0]); for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + ((k + 1) % n); f ? ix.push(c, b, a) : ix.push(c, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** garde-boue : une lame bombée qui suit la roue, de l'angle a0 à a1 (0 = devant, 90 = dessus) */
export function fender(r, w, a0, a1, th = 0.05, crown = 0.08) {
  const n = 10, S = 14, p = [], ix = [];
  for (let i = 0; i <= S; i++) { const u = i / S, a = THREE.MathUtils.degToRad(a0 + (a1 - a0) * u), end = i === 0 || i === S ? 0.35 : 1; for (let k = 0; k < n; k++) { const b = ((k + 0.5) / n) * TAU, c = Math.cos(b), s = Math.sin(b), X = Math.sign(c) * Math.abs(c) ** 0.45 * (0.86 + 0.14 * end), Y = Math.sign(s) * Math.abs(s) ** 0.7 * end, rr = r + (th / 2) * Y + crown * (1 - X * X); p.push((w / 2) * X, Math.sin(a) * rr, Math.cos(a) * rr); } }
  for (let i = 0; i < S; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n); ix.push(a, a + n, b, b, a + n, b + n); }
  for (const i of [0, S]) for (let k = 1; k < n - 1; k++) i ? ix.push(i * n, i * n + k + 1, i * n + k) : ix.push(0, k, k + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** tôle : profil vu de côté [z, y, arrondi] ou { arch: [z, y, r] }, sur une largeur, resserré vers le haut */
export function side(pts, w, bevel = 0.04, narrow = 0, y0 = 0) {
  const s = new THREE.Shape(), N = pts.length; let started = false; const go = (x, y) => { started ? s.lineTo(x, y) : s.moveTo(x, y); started = true; };
  pts.forEach((q, i) => {
    if (q.arch) { const [z, y, r] = q.arch; go(z - r, y); s.absarc(z, y, r, Math.PI, 0, true); return; }
    const pick = (j) => { const o = pts[(j + N) % N]; return o.arch ? [o.arch[0] + (j < i ? 1 : -1) * o.arch[2], o.arch[1]] : o; }, a = pick(i - 1), b = pick(i + 1), r = q[2] ?? 0.03, mv = (o) => { const dx = o[0] - q[0], dy = o[1] - q[1], l = Math.hypot(dx, dy) || 1, k = Math.min(r, l * 0.48) / l; return [q[0] + dx * k, q[1] + dy * k]; };
    go(...mv(a)); if (r < 0.045) go(...mv(b)); else s.quadraticCurveTo(q[0], q[1], ...mv(b));
  });
  s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: bevel > 0.03 ? 2 : 1, curveSegments: 7, bevelOffset: -bevel }).translate(0, 0, -(w - bevel * 2) / 2).rotateY(-HALF);
  const q = g.attributes.position; if (narrow) for (let i = 0; i < q.count; i++) q.setX(i, q.getX(i) * (1 - narrow * Math.max(0, q.getY(i) - y0))); g.computeVertexNormals(); return toCreasedNormals(g, 0.8);
}
export const lathe = (pts, seg = 20, crease = 0.7) => toCreasedNormals(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), crease);
const round = (r) => (r < 0.03 ? 6 : r < 0.07 ? 10 : r < 0.16 ? 14 : 22);
/** cylindre aux bords cassés */
export const drum = (r, l, b = 0.015, seg = round(r)) => lathe(r < 0.03 ? [[0.0001, -l / 2], [r, -l / 2], [r, l / 2], [0.0001, l / 2]] : [[0.0001, -l / 2], [r - b, -l / 2], [r, -l / 2 + b], [r, l / 2 - b], [r - b, l / 2], [0.0001, l / 2]], seg, 1.0);
export const rbox = (w, h, d, r = 0.04) => (Math.max(w, h, d) < 0.09 || Math.min(w, h, d) < 0.022 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, r >= 0.08 ? 2 : 1, Math.min(r, w / 2.02, h / 2.02, d / 2.02)));
export const pipe = (pts, r, seg) => { const c = new THREE.CatmullRomCurve3(pts.map(V), false, "catmullrom", 0.35), t = new THREE.TubeGeometry(c, seg ?? (pts.length < 3 ? 1 : (pts.length - 1) * 3), r, r < 0.02 ? 4 : r < 0.05 ? sides(6) : sides(8)); return t; };
export const ball = (r, sx = 1, sy = 1, sz = 1) => { const n = sides(r < 0.03 ? 6 : r < 0.075 ? 9 : r < 0.16 ? 13 : 20); return new THREE.SphereGeometry(r, n, Math.ceil(n * 0.68)).scale(sx, sy, sz); };
export const torus = (R, r, seg = 18) => new THREE.TorusGeometry(R, r, 5, seg);
/** plaque découpée dans le plan xy */
export const plate = (shape, th = 0.05) => toCreasedNormals(new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -th / 2), 0.7);
/** rapporteur : demi-disque troué */
export function protractor(r, th = 0.05) { const s = new THREE.Shape(); s.moveTo(-r, -r * 0.1); s.lineTo(r, -r * 0.1); s.lineTo(r, 0); s.absarc(0, 0, r, 0, Math.PI, false); s.closePath(); const h = new THREE.Path(); h.absarc(0, 0.02 * r, r * 0.48, 0, Math.PI, false); h.closePath(); s.holes.push(h); return plate(s, th); }
/** équerre dans le plan (z, y), angle droit en bas à l'arrière */
export function square(a, b, th = 0.05) { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(a, 0); s.lineTo(0, b); s.closePath(); const h = new THREE.Path(), i = Math.min(a, b) * 0.2; h.moveTo(i, i); h.lineTo(i, b - i * (b / a) * 1.45 - i * 0.5); h.lineTo(a - i * 1.45 - i * 0.5 * (a / b), i); h.closePath(); s.holes.push(h); return plate(s, th).rotateY(-HALF); }
/** cylindre à pans plats (crayon) */
export const hex = (a, b, l) => { const g = new THREE.CylinderGeometry(a, b, l, 6).toNonIndexed(); g.computeVertexNormals(); return g.rotateX(HALF); };
export const cone = (a, b, l, seg = 14) => new THREE.CylinderGeometry(a, b, l, seg).rotateX(HALF);

/** Un engin en construction : une liste de pièces, chacune avec son rôle de couleur, et des dessins posés dessus. */
export class Kit {
  parts = []; marks = [];
  frame = new THREE.Matrix4();
  /** sous-ensemble placé et tourné : `f` y ajoute ses pièces */
  at(x, y, z, rx, ry, rz, f, scale = 1) { const old = this.frame; this.frame = old.clone().multiply(new THREE.Matrix4().compose(V([x, y, z]), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V([scale, scale, scale]))); f(); this.frame = old; }
  add(geo, role, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, fine = false) { this.at(x, y, z, rx, ry, rz, () => this.parts.push({ geo: geo.clone().applyMatrix4(this.frame), role, fine })); }
  /** des deux côtés */
  two(geo, role, x, y, z, rx = 0, ry = 0, rz = 0) { this.add(geo, role, x, y, z, rx, ry, rz); this.add(geo, role, -x, y, z, rx, -ry, -rz); }
  /** tubes en miroir */
  rails(pts, r, role) { this.add(pipe(pts, r), role); this.add(pipe(pts.map(([x, y, z]) => [-x, y, z]), r), role); }
  /** dessin `key` (components/kart/decals.ts) sur un rectangle ; `u` : la partie du dessin utilisée */
  mark(key, w, h, x, y, z, rx = 0, ry = 0, rz = 0, u = [0, 1]) { this.at(x, y, z, rx, ry, rz, () => this.quad(key, u, [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]])); }
  quad(key, u, corners) { this.marks.push([key, ...u, ...corners.flatMap((c) => V(c).applyMatrix4(this.frame).toArray())]); }
  /** phare à LED */
  lamp(x, y, z, r, w = r * 2.4) { this.two(rbox(w, r * 1.15, 0.09, 0.03), "dark", x, y, z, 0, 0.2); this.two(rbox(w * 0.86, r * 0.42, 0.03), "lamp", x, y + r * 0.22, z + 0.045, 0, 0.2); this.two(rbox(w * 0.36, r * 0.36, 0.03), "lamp", x * 0.96, y - r * 0.27, z + 0.045, 0, 0.2); }
  volant(x, y, z, r, rx) { this.at(x, y, z, rx, 0, 0, () => { this.add(torus(r, r * 0.11), "dark"); for (let i = 0; i < 3; i++) this.at(0, 0, 0, 0, 0, (i / 3) * TAU + Math.PI, () => this.add(rbox(r * 0.14, r * 0.95, 0.015), "steel", 0, r * 0.5)); this.add(ball(r * 0.2, 1, 1, 0.6), "dark"); }); }
  /** conducteur : `head` grossit la tête, `hands` = [écart, y, z] ; `stand` : debout ; `legs` : jambes visibles */
  driver(x, y, z, { shirt = "cap", cap = "cap", head = 1, hands, k = 1, stand = false, legs = true, plain = false } = {}) {
    const H = 0.23 * head, hy = 0.56 + H * 0.9, add = (...a) => this.add(...a);
    this.at(x, y, z, 0, 0, 0, () => {
      add(loft([[0, 0.36, -0.14, 0.14, 2.6], [0.2, 0.4, -0.145, 0.14, 2.6], [0.42, 0.42, -0.13, 0.12, 2.4], [0.56, 0.2, -0.08, 0.08, 2]], { cap: 0.05, n: 14, per: 2 }).rotateX(-HALF), shirt);
      if (!plain) { add(loft([[-0.01, 0.385, -0.155, 0.155, 2.8], [0.2, 0.418, -0.158, 0.156, 2.8]], { cap: 0.03, n: 14, per: 1 }).rotateX(-HALF), "jean"); add(rbox(0.24, 0.2, 0.03, 0.01), "jean", 0, 0.3, 0.135, -0.06); }
      for (const s of [1, -1]) {
        if (!plain) add(pipe([[s * 0.1, 0.37, 0.142], [s * 0.12, 0.5, 0.09], [s * 0.12, 0.53, -0.02], [s * 0.1, 0.4, -0.135]], 0.02), "jean");
        if (legs) { add(pipe(stand ? [[s * 0.1, 0.04, 0], [s * 0.12, -0.22, 0.04], [s * 0.12, -0.68, 0]] : [[s * 0.1, 0.02, 0.02], [s * 0.13, 0.06, 0.3], [s * 0.13, -0.04, 0.45], [s * 0.13, -0.3, 0.46]], 0.078), "jean"); add(ball(0.1, 0.8, 0.6, 1.4), "leather", s * 0.13, stand ? -0.72 : -0.33, stand ? 0.04 : 0.5); }
        if (plain) { this.add(ball(H * 0.14, 0.8, 1.15, 0.5), "ink", s * H * 0.34, hy + H * 0.03, H * 0.9); continue; }
        const h = [(s * hands[0]) / k, (hands[1] - y) / k, (hands[2] - z) / k]; add(pipe([[s * 0.17, 0.45, 0], [s * 0.27, 0.28, 0.1], h], 0.058), shirt); add(ball(0.074), "white", ...h);
        add(ball(H * 0.17, 1, 1, 0.7), "skin", s * H * 0.98, hy - H * 0.05, 0); add(ball(H * 0.17, 0.8, 1.15, 0.4), "white", s * H * 0.36, hy + H * 0.04, H * 0.885); add(ball(H * 0.1, 0.85, 1.2, 0.45), "ink", s * H * 0.34, hy + H * 0.03, H * 0.945);
        if (!plain) add(pipe([[s * H * 0.2, hy + H * 0.29, H * 0.95], [s * H * 0.37, hy + H * 0.33, H * 0.91], [s * H * 0.52, hy + H * 0.27, H * 0.84]], H * 0.04, 3), "hair");
      }
      add(ball(H, 0.98, 1.02, 0.98), "skin", 0, hy, 0); if (!plain) add(ball(H * 0.12, 1, 0.9, 0.9), "skin", 0, hy - H * 0.13, H); if (!plain) add(pipe([[-H * 0.27, hy - H * 0.36, H * 0.88], [0, hy - H * 0.45, H * 0.895], [H * 0.27, hy - H * 0.36, H * 0.88]], H * 0.035, 5), "leather");
      add(new THREE.SphereGeometry(H * 1.04, sides(18), sides(8), 0, TAU, 0, Math.PI * 0.62).rotateX(-0.75), "hair", 0, hy, -H * 0.02);
      if (cap) { add(new THREE.SphereGeometry(H * 1.1, 20, 8, 0, TAU, 0, Math.PI * 0.44), cap, 0, hy + H * 0.06, -H * 0.02, -0.12); add(new THREE.SphereGeometry(H * 0.8, 16, 6).scale(1, 0.09, 0.95), cap, 0, hy + H * 0.33, H * 0.86, 0.16); add(ball(H * 0.12), cap, 0, hy + H * 1.16, -H * 0.15); add(drum(H * 0.3, 0.016, 0.004, 12).rotateX(HALF), "white", 0, hy + H * 0.66, H * 0.84, -0.6); }
    }, k);
  }
  /** règle graduée le long de z ; `edge` : debout sur la tranche */
  ruler(len, w, x, y, z, { edge = false, role = "ruler", key = "cm", th = 0.045, rx = 0, ry = 0, u = [0, 1] } = {}) {
    this.at(x, y, z, rx, ry, 0, () => { this.add(edge ? rbox(th, w, len, 0.012) : rbox(w, th, len, 0.012), role); if (edge) for (const s of [1, -1]) this.mark(key, len, w, s * (th / 2 + 0.004), 0, 0, 0, s * HALF, 0, u); else { this.mark(key, len, w, 0, th / 2 + 0.004, 0, -HALF, 0, HALF, u); this.mark(key, len, w, 0, -th / 2 - 0.004, 0, HALF, 0, HALF, u); } });
  }
  /** crayon le long de z, pointe vers +z */
  pencil(len, r, role, x, y, z, rx = 0, ry = 0, rz = 0, rubber = true) {
    this.at(x, y, z, rx, ry, rz, () => { const L = len / 2, tip = r * 2.3, body = len - tip - (rubber ? r * 1.9 : 0); this.add(hex(r, r, body), role, 0, 0, L - tip - body / 2); this.add(cone(r * 0.26, r * 0.985, tip * 0.74, 10), "timber", 0, 0, L - tip * 0.63); this.add(cone(r * 0.03, r * 0.27, tip * 0.27, 6), "ink", 0, 0, L - tip * 0.13); if (rubber) { this.add(cone(r * 1.05, r * 1.05, r * 1.1, 10), "chrome", 0, 0, -L + r * 1.4); this.add(drum(r * 0.96, r, r * 0.28, 10).rotateX(HALF), "pink", 0, 0, -L + r * 0.42); } });
  }
  /** livre couché */
  book(x, y, z, w, h, d, role, ry = 0) { this.at(x, y, z, 0, ry, 0, () => { this.add(rbox(w * 0.96, h * 0.78, d * 0.95, 0.01), "cream", 0.01); for (const s of [1, -1]) this.add(rbox(w, h * 0.17, d), role, 0, s * h * 0.44); this.add(rbox(h * 0.16, h, d), role, -w / 2 + 0.01); }); }
  /** chien ; y = le sol. `run` : au trot, sans pattes (le jeu les anime) ; `sit` : assis */
  dog(x, y, z, { coat = "fur", ears = "up", pose = "run", s = 1, ry = 0, collar = "red", eye = "ink" } = {}) {
    const B = "muzzle", add = (...a) => this.add(...a), sit = pose === "sit", hy = sit ? 0.83 : 0.99, hz = sit ? 0.1 : 0.5;
    this.at(x, y, z, 0, ry, 0, () => {
      if (!sit) {
        add(loft([[-0.4, 0.24, 0.44, 0.7, 2.4], [-0.15, 0.27, 0.43, 0.7, 2.4], [0.12, 0.33, 0.36, 0.74, 2.4], [0.3, 0.3, 0.38, 0.75, 2.3]], { cap: 0.09, n: 14, per: 2 }), coat); add(ball(0.15, 1, 1.15, 0.9), B, 0, 0.55, 0.32); add(loft([[-0.2, 0.2, 0.41, 0.52, 2.2], [0.22, 0.26, 0.34, 0.5, 2.2]], { cap: 0.05, n: 12, per: 2 }), B); add(pipe([[0, 0.6, 0.2], [0, 0.78, 0.36], [0, 0.95, 0.46]], 0.135), coat); add(ball(0.12, 1, 1.3, 0.8), B, 0, 0.72, 0.42);
        for (const q of [1, -1]) { add(ball(0.095, 0.72, 1.25, 1), coat, q * 0.105, 0.5, 0.24); add(ball(0.12, 0.72, 1.25, 1), coat, q * 0.105, 0.5, -0.36); }
        add(pipe([[0, 0.64, -0.44], [0, 0.82, -0.62], [0, 1.0, -0.56], [0, 1.0, -0.42]], 0.065), coat); add(ball(0.078), B, 0, 1.0, -0.4);
      } else {
        add(loft([[0, 0.38, -0.2, 0.16, 2.3], [0.25, 0.35, -0.16, 0.16, 2.3], [0.5, 0.28, -0.1, 0.14, 2.2]], { cap: 0.08, n: 14, per: 2 }).rotateX(-HALF), coat); add(ball(0.16, 0.85, 1.35, 0.6), B, 0, 0.36, 0.12); add(pipe([[0, 0.45, 0], [0, 0.62, 0.05], [0, 0.78, 0.08]], 0.13), coat); for (const q of [1, -1]) { add(pipe([[q * 0.13, 0.43, 0.06], [q * 0.17, 0.2, 0.2], [q * 0.14, 0.02, 0.24]], 0.052), coat); add(ball(0.07, 1, 0.8, 1.2), B, q * 0.14, 0.03, 0.27); }
      }
      add(torus(0.135, 0.028, 14), collar, 0, sit ? 0.63 : 0.79, sit ? 0.05 : 0.36, sit ? HALF : 0.95); add(drum(0.04, 0.014).rotateX(HALF), "gold", 0, sit ? 0.56 : 0.68, sit ? 0.2 : 0.49);
      add(ball(0.2, 1, 0.95, 0.98), coat, 0, hy, hz);
      for (const q of [1, -1]) { add(ball(0.1, 0.85, 0.9, 0.7), B, q * 0.075, hy - 0.06, hz + 0.115); add(ball(0.036, 0.9, 1.15, 0.5), eye, q * 0.082, hy + 0.045, hz + 0.182); add(ball(0.03, 1, 0.55, 0.6), B, q * 0.075, hy + 0.11, hz + 0.158); if (ears === "up") { add(new THREE.ConeGeometry(0.078, 0.2, 9).scale(1, 1, 0.55), coat, q * 0.115, hy + 0.23, hz - 0.02, 0, 0, -q * 0.16); add(new THREE.ConeGeometry(0.048, 0.14, 7).scale(1, 1, 0.4), "pink", q * 0.114, hy + 0.22, hz + 0.016, 0, 0, -q * 0.16); } else add(ball(0.1, 0.42, 1.45, 0.95), "brown", q * 0.2, hy - 0.03, hz - 0.01, 0, 0, q * 0.2); }
      add(loft([[0, 0.18, -0.07, 0.07, 2.2], [0.14, 0.13, -0.055, 0.055, 2.2]], { cap: 0.045, n: 12, per: 1 }), B, 0, hy - 0.06, hz + 0.13); add(ball(0.04, 1.15, 0.85, 0.8), "ink", 0, hy - 0.012, hz + 0.315); add(ball(0.045, 0.85, 0.25, 1.3), "pink", 0, hy - 0.125, hz + 0.25, 0.45);
    }, s);
  }
}
