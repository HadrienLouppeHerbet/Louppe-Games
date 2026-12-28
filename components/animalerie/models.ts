/** La rue des animaux : animaux, personnages et meubles en 3D, construits avec des formes simples (aucun fichier à charger). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ball, box, part, tube, type Part } from "@/components/kart/models";
import { materials as shiny, rod, soft } from "@/components/kart/vehicles";
import { DECOR, SLOT, type Item, type Place } from "@/lib/animalerie/game";

/** Matières de la course, plus : `body` animaux et personnes, `cloth` toile (stores, parapluies), `water` eau, `glow` ampoules. */
export type Mats = ReturnType<typeof shiny> & { body: THREE.Material; cloth: THREE.Material; water: THREE.Material; glow: THREE.Material };
/** Matières du jeu : comme celles de la course, avec un mat plus simple à calculer, donc plus fluide. */
export function materials(gl: THREE.WebGLRenderer): Mats { const m = shiny(gl); (m.gloss as THREE.MeshStandardMaterial).envMapIntensity = 0.45; m.matte.dispose(); 
  const matte = () => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.015 }), kind = (x: THREE.Material, k: string) => { x.userData.kind = k; return x; };
  return { ...m, gloss: kind(m.gloss, "gloss") as typeof m.gloss, glass: kind(m.glass, "glass") as typeof m.glass, matte: kind(matte(), "matte") as unknown as typeof m.matte, body: kind(matte(), "body"), cloth: kind(matte(), "cloth"), water: kind(m.gloss.clone(), "water"), glow: kind(new THREE.MeshBasicMaterial({ vertexColors: true }), "glow") };
}
/** Soude les points identiques : même forme, trois à cinq fois moins de points à calculer. */
export function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.index) return g;
  const names = Object.keys(g.attributes), n = g.attributes.position.count, arrays = names.map((k) => g.attributes[k] as THREE.BufferAttribute), wide = arrays.reduce((s, a) => s + a.itemSize, 0), all = new Float32Array(n * wide);
  let shift = 0; for (const a of arrays) { const src = a.array, k = a.itemSize; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) all[i * wide + shift + j] = Math.round(src[i * k + j] * 4096) / 4096; shift += k; }
  const bits = new Int32Array(all.buffer), size = 1 << Math.ceil(Math.log2(n * 2 + 2)), table = new Int32Array(size).fill(-1), kept: number[] = [], index = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let h = 17; for (let j = 0; j < wide; j++) h = Math.imul(h ^ (all[i * wide + j] === 0 ? 0 : bits[i * wide + j]), 0x5bd1e995) ^ (h >>> 13);
    for (let at = h & (size - 1); ; at = (at + 1) & (size - 1)) {
      const k = table[at]; if (k < 0) { table[at] = kept.length; index[i] = kept.length; kept.push(i); break; }
      let same = true; for (let j = 0, a = kept[k] * wide, b = i * wide; j < wide; j++) if (all[a + j] !== all[b + j]) { same = false; break; }
      if (same) { index[i] = k; break; }
    }
  }
  const out = new THREE.BufferGeometry(); names.forEach((name, q) => { const src = arrays[q].array, k = arrays[q].itemSize, to = new Float32Array(kept.length * k); kept.forEach((i, w) => { for (let j = 0; j < k; j++) to[w * k + j] = src[i * k + j]; }); out.setAttribute(name, new THREE.BufferAttribute(to, k)); });
  out.setIndex(new THREE.BufferAttribute(kept.length < 65536 ? new Uint16Array(index) : index, 1)); g.dispose(); return out;
}
/** Assombrit le bas et le dessous d'une forme, comme si elle touchait le sol : tout paraît posé, même sans ombres. */
function settle<T extends THREE.BufferGeometry>(g: T, high = 0.6, floor = 0): T {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) { const ny = n.getY(i); if (ny > 0.6) continue; const k = Math.max(0, Math.min(1, (p.getY(i) - floor) / high)), v = (0.7 + 0.3 * k * (2 - k)) * (ny < -0.35 ? 0.86 : 1); c.setXYZ(i, c.getX(i) * v, c.getY(i) * (v * 0.97 + 0.03 * v * v), c.getZ(i) * v); }
  return g;
}
const HALF = Math.PI / 2, EYE = 0x20242c, PINK = 0xf49ab0, WOOD = 0xc98d52, WOOD2 = 0xa86f3c;
/** Boule étirée : le corps de presque tout. Plus elle est petite, moins elle a de facettes. */
export const egg = (rx: number, ry: number, rz: number, color: number, x: number, y: number, z: number, tilt = 0, roll = 0) => { const m = Math.max(rx, ry, rz), [a, b] = m < 0.075 ? [6, 4] : m < 0.15 ? [8, 6] : m < 0.3 ? [10, 7] : [14, 8]; return part(new THREE.SphereGeometry(1, a, b).scale(rx, ry, rz), color, x, y, z, tilt, 0, roll); };
const cone = (r: number, h: number, color: number, x: number, y: number, z: number, rx = 0, rz = 0, seg = 10) => part(new THREE.ConeGeometry(r, h, seg), color, x, y, z, rx, 0, rz);
const eyes = (x: number, y: number, z: number, r = 0.055) => [-1, 1].flatMap((s) => [ball(r, EYE, s * x, y, z, 8), ball(r * 0.4, 0xffffff, s * x - 0.015, y + r * 0.45, z + r * 0.8, 5)]);

/* Animaux d'environ 0,7 m, tournés vers +z, posés au sol. Une forme par famille, réglée pour chaque variété. */
const both = (f: (s: number) => Part[]) => [-1, 1].flatMap(f);
function rabbit(c: number, soft2: number, o: { lop?: boolean; wool?: boolean } = {}): Part[] {
  const w = o.wool ? 1.22 : 1;
  return [egg(0.25 * w, 0.24 * w, 0.31 * w, c, 0, 0.25 * w, -0.06), egg(0.21, 0.2, 0.2, soft2, 0, 0.5, 0.19), ball(0.1, 0xffffff, 0, 0.26, -0.38 * w, 8), ball(0.035, PINK, 0, 0.5, 0.39, 6), ...eyes(0.12, 0.55, 0.34),
    ...(o.wool ? [...Array.from({ length: 12 }, (_, i) => ball(0.12, i % 2 ? c : soft2, Math.cos(i * 1.7) * 0.24, 0.27 + Math.sin(i * 2.3) * 0.14, Math.sin(i * 1.7) * 0.27 - 0.06, 7)), ball(0.11, soft2, 0, 0.72, 0.16, 8), ...both((s) => [ball(0.09, c, s * 0.18, 0.46, 0.16, 7)])] : []),
    ...both((s) => [...(o.lop ? [egg(0.065, 0.2, 0.09, c, s * 0.23, 0.46, 0.13, 0.1, s * 0.22), egg(0.035, 0.14, 0.06, PINK, s * 0.262, 0.43, 0.15, 0.1, s * 0.22)] : [egg(0.06, 0.23, 0.045, c, s * 0.09, 0.83, 0.12, -0.12, -s * 0.16), egg(0.034, 0.17, 0.03, PINK, s * 0.09, 0.83, 0.15, -0.12, -s * 0.16)]), egg(0.07, 0.05, 0.12, 0xffffff, s * 0.13, 0.05, 0.16), egg(0.09, 0.08, 0.17, c, s * 0.19, 0.08, -0.12)])];
}
function cavy(back: number, front: number, tufts: boolean): Part[] {
  return [egg(0.24, 0.22, 0.36, back, 0, 0.24, -0.06), egg(0.235, 0.215, 0.13, 0xfff6e8, 0, 0.245, 0.08), egg(0.2, 0.18, 0.2, front, 0, 0.33, 0.25), egg(0.06, 0.13, 0.05, 0xfff6e8, 0, 0.38, 0.415, -0.3), ball(0.035, PINK, 0, 0.32, 0.45, 6), ...eyes(0.125, 0.4, 0.37, 0.045),
    ...both((s) => [egg(0.075, 0.055, 0.04, 0xc77a62, s * 0.19, 0.46, 0.2, 0, s * 0.7), egg(0.05, 0.035, 0.08, PINK, s * 0.13, 0.03, 0.18), egg(0.05, 0.035, 0.08, PINK, s * 0.15, 0.03, -0.2)]),
    ...(tufts ? [[0, 0.46, -0.05, 0], [0.13, 0.4, -0.2, 0.5], [-0.13, 0.4, -0.2, -0.5], [0, 0.4, -0.32, 0], [0.16, 0.36, 0, 0.8], [-0.16, 0.36, 0, -0.8], [0, 0.52, 0.2, 0]].flatMap(([x, y, z, k], i) => [cone(0.055, 0.17, i % 2 ? front : 0xfff6e8, x, y + 0.05, z, -0.5, -k, 6), cone(0.045, 0.14, back, x + 0.05, y + 0.04, z + 0.03, 0.4, -k - 0.4, 6)]) : [])];
}
function bird(body: number, wing: number, o: { face?: number; tail?: number; beak?: number; crest?: number; bars?: number } = {}): Part[] {
  const tail = o.tail ?? wing;
  return [egg(0.2, 0.28, 0.2, body, 0, 0.36, 0, -0.18), egg(0.19, 0.18, 0.18, o.face ?? body, 0, 0.66, 0.06), cone(o.beak ? 0.05 : 0.075, o.beak ? 0.12 : 0.17, o.beak ?? 0xffb52e, 0, 0.63, 0.27, o.beak ? 1.7 : 2.3), ...eyes(0.095, 0.71, 0.205, 0.04), egg(0.07, 0.28, 0.04, tail, 0, 0.12, -0.24, 0.6), ...(o.crest ? [cone(0.05, 0.17, o.crest, 0, 0.87, 0, -0.5)] : []),
    ...(o.bars ? [0, 1, 2].map((i) => egg(0.15 - i * 0.01, 0.018, 0.12, o.bars!, 0, 0.8 - i * 0.045, -0.03 - i * 0.025)) : []),
    ...both((s) => [egg(0.06, 0.24, 0.15, wing, s * 0.2, 0.36, -0.04, 0.2, s * 0.12), ...(o.crest ? [egg(0.05, 0.12, 0.1, 0xffd23b, s * 0.215, 0.43, 0, 0.2, s * 0.12)] : []), tube(0.025, 0.025, 0.1, 0x55585f, s * 0.07, 0.05, 0.03)])];
}
function fish(body: number, fin: number, o: { bands?: number; veil?: boolean; disc?: boolean; tail?: number } = {}): Part[] {
  const t = o.tail ?? fin, v = o.veil ? 1.75 : 1, w = o.disc ? 0.09 : 0.13, h = o.disc ? 0.25 : 0.2;
  return [egg(w, h, 0.28, body, 0, 0.38, 0.03), ...(o.bands ? [egg(w + 0.005, h - 0.005, 0.055, o.bands, 0, 0.38, 0.13), egg(w - 0.012, h - 0.03, 0.045, o.bands, 0, 0.38, -0.08)] : []), ...(o.disc ? [egg(w + 0.006, 0.09, 0.17, 0x0c1f5c, 0, 0.42, -0.03, 0.35)] : []),
    egg(0.03, 0.17 * v, 0.13 * v, t, 0, 0.38 + 0.06 * v, -0.27 - 0.05 * v, 0.6), egg(0.03, 0.17 * v, 0.13 * v, t, 0, 0.38 - 0.06 * v, -0.27 - 0.05 * v, -0.6), egg(0.02, 0.12 * v, 0.15 * v, fin, 0, 0.58, -0.02 - 0.03 * v, -0.3), ...(o.veil ? [egg(0.02, 0.18, 0.2, fin, 0, 0.18, -0.08, 0.5)] : []),
    ...eyes(w * 0.78, 0.42, 0.22, 0.045), ...both((s) => [egg(0.1, 0.03, 0.08, fin, s * (w + 0.03), 0.32, 0.04, 0, s * 0.5)])];
}
function cat(c: number, dark: number, muzzle: number, o: { stripes?: boolean; points?: boolean; fluff?: boolean } = {}): Part[] {
  const tip = o.points ? dark : c, f = o.fluff ? 1.2 : 1, eye = o.points ? 0x2f7fd6 : EYE;
  return [egg(0.2 * f, 0.2 * f, 0.34, c, 0, 0.36, -0.08), egg(0.22, 0.19, 0.18, c, 0, 0.62, 0.24), egg(o.points ? 0.13 : 0.1, o.points ? 0.11 : 0.07, 0.06, muzzle, 0, 0.57, 0.385), ball(0.028, PINK, 0, 0.6, 0.445, 6), ...both((s) => [ball(0.058, eye, s * 0.1, 0.65, 0.385, 8), ball(0.022, 0xffffff, s * 0.1 - 0.015, 0.675, 0.43, 5)]),
    ...(o.stripes ? [...[-0.18, -0.04, 0.1].map((z) => egg(0.204, 0.12, 0.035, dark, 0, 0.45, z - 0.05)), egg(0.06, 0.04, 0.05, dark, 0, 0.78, 0.27)] : []),
    ...(o.fluff ? [egg(0.2, 0.19, 0.12, muzzle, 0, 0.42, 0.2), ...both((s) => [ball(0.11, muzzle, s * 0.18, 0.55, 0.22, 8)])] : []),
    ...both((s) => [cone(0.085, 0.16, tip, s * 0.13, 0.81, 0.2, 0, -s * 0.2, 4), cone(0.05, 0.1, PINK, s * 0.13, 0.8, 0.235, 0, -s * 0.2, 4), rod([s * 0.11, 0.3, 0.12], [s * 0.11, 0.06, 0.14], 0.06, c), rod([s * 0.12, 0.3, -0.28], [s * 0.12, 0.06, -0.28], 0.06, c), ball(0.068, o.points ? dark : 0xffffff, s * 0.11, 0.06, 0.16, 8), ball(0.068, o.points ? dark : 0xffffff, s * 0.12, 0.06, -0.26, 8)]),
    rod([0, 0.42, -0.38], [0, 0.62, -0.56], 0.045 * (o.fluff ? 2 : 1), o.points ? dark : c), rod([0, 0.62, -0.56], [0, 0.82, -0.52], 0.045 * (o.fluff ? 2.2 : 1), dark)];
}
function dog(c: number, light: number, ear: number, o: { up?: boolean; long?: boolean; collar: number; eye?: number; spots?: number; saddle?: number; curls?: boolean }): Part[] {
  // teckel : corps long, pattes courtes
  const y = o.long ? -0.13 : 0, z = o.long ? 0.14 : 0;
  return [egg(o.long ? 0.18 : 0.22, o.long ? 0.17 : 0.21, 0.36 + z, c, 0, 0.4 + y, -0.08), egg(0.16, 0.15, 0.14, light, 0, 0.38 + y, 0.2 + z), egg(0.21, 0.2, 0.19, c, 0, 0.7 + y, 0.24 + z), egg(0.115, 0.09, o.long ? 0.17 : 0.13, light, 0, 0.63 + y, 0.41 + z), ball(0.045, EYE, 0, 0.68 + y, (o.long ? 0.57 : 0.53) + z, 8), egg(0.04, 0.015, 0.06, 0xf0617c, 0, 0.555 + y, 0.47 + z, 0.5),
    ...(o.spots ? [[0.2, 0.46, 0.06], [-0.2, 0.42, -0.1], [0.19, 0.4, -0.3], [-0.17, 0.5, -0.32], [0.06, 0.6, -0.12], [-0.08, 0.59, 0.05], [0.12, 0.86, 0.2], [-0.17, 0.76, 0.2], [0.02, 0.58, -0.3]].map(([a, b, d]) => ball(0.055, o.spots!, a, b, d, 6)) : []), ...(o.saddle ? [egg(0.215, 0.15, 0.3, o.saddle, 0, 0.485, -0.12), egg(0.1, 0.075, 0.1, o.saddle, 0, 0.65, 0.45)] : []),
    ...(o.curls ? [ball(0.17, light, 0, 0.93, 0.2, 9), ball(0.11, light, 0, 0.82, -0.5, 8), ...Array.from({ length: 9 }, (_, i) => ball(0.12, i % 2 ? c : light, Math.cos(i * 1.8) * 0.17, 0.43 + Math.sin(i * 2.6) * 0.09, 0.12 + Math.sin(i * 1.8) * 0.14, 7)), ...both((s) => [ball(0.12, light, s * 0.23, 0.62, 0.22, 8), ball(0.1, light, s * 0.12, 0.14, 0.15, 8), ball(0.1, light, s * 0.13, 0.14, -0.27, 8)])] : []),
    ...both((s) => [ball(0.055, o.eye ?? EYE, s * 0.095, 0.76 + y, 0.405 + z, 8), ball(0.022, 0xffffff, s * 0.095 - 0.015, 0.785 + y, 0.45 + z, 5)]),
    ...(o.up ? both((s) => [egg(0.075, 0.07, 0.05, light, s * 0.1, 0.84 + y, 0.36 + z)]) : []), tube(0.17, 0.18, 0.06, o.collar, 0, 0.54 + y, 0.17 + z, 0.35, 0, 14), ball(0.045, 0xffd23b, 0, 0.47 + y, 0.34 + z, 8), ...(o.up ? [egg(0.08, 0.16, 0.09, c, 0, 0.66 + y, -0.47 - z, 0.6), ball(0.08, light, 0, 0.8 + y, -0.42 - z, 8)] : [rod([0, 0.5 + y, -0.4 - z], [0, 0.72 + y, -0.54 - z], 0.045, light)]),
    ...both((s) => [...(o.up ? [cone(0.085, 0.18, ear, s * 0.13, 0.92 + y, 0.2 + z, 0, -s * 0.15, 4), cone(0.045, 0.11, 0xf4c4c4, s * 0.13, 0.91 + y, 0.24 + z, 0, -s * 0.15, 4)] : [egg(0.06, 0.17, 0.09, ear, s * 0.215, 0.67 + y, 0.22 + z, 0, s * 0.2)]), rod([s * 0.12, 0.34 + y, 0.13 + z], [s * 0.12, 0.07, 0.15 + z], 0.065, c), rod([s * 0.13, 0.34 + y, -0.28 - z], [s * 0.13, 0.07, -0.28 - z], 0.065, c), ball(0.075, light, s * 0.12, 0.065, 0.17 + z, 8), ball(0.075, light, s * 0.13, 0.065, -0.26 - z, 8)])];
}
function hamster(c: number, belly: number): Part[] {
  return [egg(0.24, 0.23, 0.26, c, 0, 0.24, -0.05), egg(0.17, 0.16, 0.12, belly, 0, 0.22, 0.15), egg(0.21, 0.18, 0.18, c, 0, 0.43, 0.13), egg(0.1, 0.07, 0.07, belly, 0, 0.38, 0.28), ball(0.03, PINK, 0, 0.42, 0.345, 6), ...eyes(0.1, 0.49, 0.27, 0.045), ball(0.05, belly, 0, 0.2, -0.32, 6),
    ...both((s) => [ball(0.075, c, s * 0.15, 0.6, 0.08, 8), ball(0.045, PINK, s * 0.15, 0.6, 0.125, 6), ball(0.085, belly, s * 0.13, 0.38, 0.22, 7), egg(0.04, 0.03, 0.06, PINK, s * 0.07, 0.27, 0.3), egg(0.05, 0.03, 0.08, PINK, s * 0.14, 0.03, 0.1)])];
}
function turtle(shell: number, skin: number): Part[] {
  const d = new THREE.Color(shell).multiplyScalar(0.7).getHex();
  return [part(new THREE.SphereGeometry(0.33, 14, 6, 0, Math.PI * 2, 0, HALF).scale(1, 0.85, 1.12), shell, 0, 0.17, -0.04), tube(0.36, 0.34, 0.07, 0xe9d59a, 0, 0.16, -0.04, 0, 0, 16), egg(0.13, 0.02, 0.15, d, 0, 0.445, -0.04), ...Array.from({ length: 6 }, (_, i) => egg(0.09, 0.05, 0.09, d, Math.cos(i * 1.047 + 0.5) * 0.235, 0.33, Math.sin(i * 1.047 + 0.5) * 0.26 - 0.04)),
    rod([0, 0.18, 0.28], [0, 0.29, 0.42], 0.075, skin), egg(0.13, 0.12, 0.14, skin, 0, 0.36, 0.46), ...eyes(0.075, 0.4, 0.55, 0.038), cone(0.04, 0.12, skin, 0, 0.13, -0.44, -1.7), ...both((s) => [egg(0.09, 0.07, 0.12, skin, s * 0.27, 0.07, 0.2), egg(0.08, 0.06, 0.1, skin, s * 0.25, 0.06, -0.27)])];
}
const SACK = () => [soft(0.46, 0.6, 0.3, 0xf2b134, 0, 0.32, 0, 0.1), soft(0.36, 0.26, 0.32, 0xffffff, 0, 0.32, 0, 0.05), egg(0.09, 0.05, 0.17, 0x8a5426, 0, 0.32, 0.0), box(0.4, 0.07, 0.2, 0xd8902a, 0, 0.64, 0)];
const THING: Record<Item, () => Part[]> = {
  nain: () => rabbit(0xfaf3ea, 0xfffaf3), belier: () => rabbit(0xc58f5e, 0xe2b98c, { lop: true }), angora: () => rabbit(0xe9e6f2, 0xffffff, { wool: true }),
  cochon: () => cavy(0xc9793a, 0x5b3a26, false), rosette: () => cavy(0x4a3a36, 0xe08a3e, true),
  canari: () => bird(0xffd93b, 0xf6b91f, { beak: 0xff8a2a, tail: 0xf6b91f }), perruche: () => bird(0x59c94b, 0x2f9e57, { face: 0xffe552, tail: 0x2a6fd0, bars: 0x2b3a2b }), perroquet: () => bird(0xe53935, 0x1e88e5, { crest: 0xffd23b, tail: 0x1e66d0 }),
  rouge: () => fish(0xff7a1e, 0xffa53d), clown: () => fish(0xff8a1e, 0xffa53d, { bands: 0xffffff }), combattant: () => fish(0x5b3fd6, 0xe0398f, { veil: true, tail: 0x8a4bf0 }), chirurgien: () => fish(0x2b7bf0, 0x1b4fc0, { disc: true, tail: 0xffd42e }),
  golden: () => dog(0xd9a05a, 0xfff1dd, 0xb87a38, { collar: 0xe53935 }), husky: () => dog(0x6d7685, 0xffffff, 0x4b5361, { up: true, collar: 0x1e88e5, eye: 0x2f8fe0 }), teckel: () => dog(0x7a4322, 0xc98a4e, 0x552c14, { long: true, collar: 0x2e9d5b }),
  tigre: () => cat(0xf0a04b, 0xc9722a, 0xffffff, { stripes: true }), siamois: () => cat(0xf3e4cd, 0x5a3d2e, 0x5a3d2e, { points: true }), persan: () => cat(0xd7d9e2, 0xb3b7c6, 0xf6f7fb, { fluff: true }),
  hamster: () => hamster(0xe0a052, 0xfff4e2), tortue: () => turtle(0x7a9a3c, 0xa7cf62),
  caniche: () => dog(0xf3c9a4, 0xffe3c8, 0xf3c9a4, { collar: 0xec407a, curls: true }), dalmatien: () => dog(0xffffff, 0xffffff, 0x2a2d35, { collar: 0xe53935, spots: 0x2a2d35 }), berger: () => dog(0xc88d4d, 0xe0b178, 0x3a2b22, { up: true, collar: 0x2e7d32, saddle: 0x3a2b22 }), corgi: () => dog(0xe38b3c, 0xffffff, 0xd27a2c, { up: true, long: true, collar: 0x3f7de0 }),
  // tasse sur sa soucoupe, part de gâteau à la cerise
  cafe: () => [tube(0.25, 0.2, 0.04, 0xffffff, 0, 0.03, 0, 0, 0, 16), tube(0.17, 0.12, 0.2, 0xff8a65, 0, 0.15, 0, 0, 0, 14), tube(0.15, 0.15, 0.02, 0xf4dfc0, 0, 0.255, 0, 0, 0, 14), egg(0.06, 0.012, 0.05, 0x7a4a2a, 0, 0.266, 0), part(new THREE.TorusGeometry(0.07, 0.022, 5, 10), 0xff8a65, 0.18, 0.16, 0)],
  gateau: () => [tube(0.27, 0.22, 0.04, 0xffffff, 0, 0.03, 0, 0, 0, 16), ...[[0xf6cf8f, 0.1], [0xff9fbe, 0.16], [0xf6cf8f, 0.22], [0xffffff, 0.29]].map(([c, y]) => part(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 6, 1, false, -0.45, 0.9), c, 0, y, -0.14)), ball(0.06, 0xe53935, 0, 0.37, 0.06, 8)],
  food: SACK,
  savon: () => [tube(0.15, 0.17, 0.42, 0x4fc3e8, 0, 0.21, 0, 0, 0, 14), tube(0.172, 0.172, 0.18, 0xffffff, 0, 0.22, 0, 0, 0, 14), egg(0.06, 0.06, 0.18, 0xff8fb3, 0, 0.22, 0), tube(0.05, 0.13, 0.08, 0x2f8fb8, 0, 0.46, 0, 0, 0, 12), tube(0.03, 0.03, 0.12, 0xffffff, 0, 0.55, 0), box(0.07, 0.05, 0.18, 0xffffff, 0, 0.62, 0.05)],
  // sac de foin et boîte de graines
  nourriture: () => [soft(0.36, 0.46, 0.26, 0x58b368, -0.08, 0.24, -0.02, 0.07), soft(0.27, 0.2, 0.28, 0xfff6df, -0.08, 0.25, -0.02, 0.04), egg(0.05, 0.08, 0.15, 0xff8a2a, -0.08, 0.25, 0), box(0.3, 0.06, 0.16, 0x3d8f4d, -0.08, 0.49, -0.02), tube(0.13, 0.13, 0.26, 0xe65a4d, 0.2, 0.13, 0.1, 0, 0, 14), tube(0.134, 0.134, 0.12, 0xffe08a, 0.2, 0.13, 0.1, 0, 0, 14)],
  // balle, os et gamelle
  accessoire: () => [tube(0.2, 0.26, 0.14, 0x3f7de0, -0.02, 0.07, 0, 0, 0, 16), ball(0.15, 0xff5a5f, -0.08, 0.25, 0.02, 12), tube(0.153, 0.153, 0.04, 0xffffff, -0.08, 0.25, 0.02, 0.5, 0, 14), rod([0.02, 0.24, 0.02], [0.24, 0.42, 0.02], 0.045, 0xfff3d8), ...[[0.22, 0.47], [0.28, 0.41], [0.0, 0.19], [0.05, 0.27]].map(([x, y]) => ball(0.06, 0xfff3d8, x, y, 0.02, 7))],
};
export const ITEMS: Item[] = Object.keys(THING);
/** Teintes des pelages : chaque petit est un peu différent. */
const TINT: Record<string, number[]> = { lapin: [0xffffff, 0xf0dcc4, 0xd8d9df, 0xffeedd], cochon: [0xffffff, 0xffe9d2, 0xe9e2dc], oiseau: [0xffffff, 0xfff0c8, 0xe6f6ff], poisson: [0xffffff, 0xfff0c0, 0xffdcdc], tortue: [0xffffff, 0xf4e6c0, 0xdff0d8], chien: [0xffffff, 0xffeed6, 0xe6dcd2], chat: [0xffffff, 0xe9e9ef, 0xfff0dc] };
export const coatOf = (i: Item, n: number) => { const c = TINT[SLOT[i]?.family]; return c ? c[n % c.length] : 0xffffff; };
export const itemGeometry = (i: Item) => weld(settle(mergeGeometries(THING[i]())!, 0.45));

/* --- personnages --- */

export type Look = { shirt: number; pants: number; skin: number; hair: number; style: number; apron?: number; cap?: number; bag?: number; hat?: number; stripe?: number };
const SKINS = [0xf6cba4, 0xe9b080, 0xb9794a, 0x7d4e2d], HAIRS = [0x3a2618, 0x7a4a24, 0xd9a441, 0x1d1b1f, 0xb5472a, 0x9a9aa2], SHIRTS = [0xef5350, 0x42a5f5, 0xffca28, 0xab47bc, 0x26a69a, 0xff8a65, 0xec407a, 0x7e57c2], PANTS = [0x3f5aa6, 0x4b4f5c, 0x8d6e63, 0x37695a];
export const lookOf = (n: number): Look => ({ shirt: SHIRTS[n % 8], pants: PANTS[(n >> 2) % 4], skin: SKINS[(n >> 1) % 4], hair: HAIRS[(n >> 3) % 6], style: n % 3, ...(n % 5 === 1 ? { bag: SHIRTS[(n + 3) % 8] } : {}), ...(n % 7 === 3 ? { hat: SHIRTS[(n + 5) % 8] } : {}), ...(n % 4 === 2 ? { stripe: 0xffffff } : {}) });
export const STAFF_LOOK: Record<string, Look> = {
  me: { shirt: 0xfff4dd, pants: 0x35548c, skin: SKINS[0], hair: 0x7a4a24, style: 3, apron: 0x2e9d5b, cap: 0x2e9d5b },
  caissier: { shirt: 0xffffff, pants: 0x37415c, skin: SKINS[2], hair: 0x1d1b1f, style: 1, apron: 0x7e57c2 },
  soigneur: { shirt: 0xffe0a3, pants: 0x5b7a3a, skin: SKINS[1], hair: 0xb5472a, style: 0, apron: 0xf08a24, cap: 0xf08a24 },
  toiletteur: { shirt: 0xfff0f6, pants: 0x5b4a7a, skin: SKINS[1], hair: 0x3a2618, style: 1, apron: 0xe75a93 },
  serveur: { shirt: 0xffffff, pants: 0x2b2f3a, skin: SKINS[2], hair: 0x3a2618, style: 2, apron: 0x7a4a2a },
  menage: { shirt: 0xd8f1ff, pants: 0x37415c, skin: SKINS[3], hair: 0x1d1b1f, style: 2, apron: 0x1e9ac0 },
};
const bodies = new Map<string, THREE.BufferGeometry>();
/** Une personne : un seul dessin, articulé par cinq os (corps, jambes, bras). */
export type Doll = { group: THREE.Group; skin: THREE.SkinnedMesh; body: THREE.Bone; legs: THREE.Bone[]; arms: THREE.Bone[]; phase: number };
const LIMBS: [number, number, number][] = [[0, 0, 0], [-0.13, 0.47, 0], [0.13, 0.47, 0], [-0.32, 0.97, 0], [0.32, 0.97, 0]], BIND = LIMBS.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));
export function doll(l: Look, mats: Mats): Doll {
  const key = JSON.stringify(l);
  if (!bodies.has(key)) {
    const dark = new THREE.Color(l.skin).multiplyScalar(0.55).getHex(), brow = new THREE.Color(l.hair).multiplyScalar(0.75).getHex();
    const b: Part[] = [soft(0.52, 0.56, 0.36, l.shirt, 0, 0.79, 0, 0.17), soft(0.46, 0.2, 0.33, l.pants, 0, 0.5, 0, 0.09), tube(0.1, 0.12, 0.12, l.skin, 0, 1.06, 0, 0, 0, 12), egg(0.34, 0.33, 0.32, l.skin, 0, 1.32, 0.02), egg(0.05, 0.042, 0.05, l.skin, 0, 1.27, 0.35), ...both((s) => [egg(0.05, 0.062, 0.03, EYE, s * 0.125, 1.35, 0.315), ball(0.02, 0xffffff, s * 0.125 - 0.012, 1.378, 0.345, 6), egg(0.055, 0.014, 0.02, brow, s * 0.13, 1.45, 0.305, 0, -s * 0.12), egg(0.055, 0.035, 0.02, 0xf58f8f, s * 0.21, 1.25, 0.27), egg(0.05, 0.07, 0.04, l.skin, s * 0.335, 1.31, 0)]), egg(0.055, 0.02, 0.02, dark, 0, 1.19, 0.315)];
    b.push(part(new THREE.TorusGeometry(0.14, 0.035, 4, 12), new THREE.Color(l.shirt).lerp(new THREE.Color(0xffffff), 0.45).getHex(), 0, 1.03, 0.01, HALF));
    if (l.stripe) b.push(soft(0.535, 0.09, 0.375, l.stripe, 0, 0.8, 0, 0.04));
    b.push(part(new THREE.SphereGeometry(0.365, 14, 6, 0, Math.PI * 2, 0, HALF * 0.95), l.hair, 0, 1.35, -0.04, -0.25), egg(0.32, 0.26, 0.14, l.hair, 0, 1.29, -0.2), ...both((s) => [egg(0.07, 0.13, 0.1, l.hair, s * 0.31, 1.4, 0.06)]));
    if (!l.cap && !l.hat) b.push(egg(0.17, 0.08, 0.1, l.hair, -0.12, 1.56, 0.24, 0.4, 0.3), egg(0.15, 0.075, 0.09, l.hair, 0.13, 1.57, 0.22, 0.4, -0.35), egg(0.1, 0.06, 0.1, l.hair, 0.02, 1.7, 0.02));
    if (l.bag) b.push(soft(0.4, 0.46, 0.2, l.bag, 0, 0.8, -0.27, 0.09), soft(0.28, 0.17, 0.08, new THREE.Color(l.bag).multiplyScalar(0.75).getHex(), 0, 0.71, -0.38, 0.04), ...both((s) => [soft(0.06, 0.5, 0.4, new THREE.Color(l.bag!).multiplyScalar(0.75).getHex(), s * 0.18, 0.84, 0, 0.03)]));
    if (l.hat) b.push(part(new THREE.SphereGeometry(0.385, 14, 6, 0, Math.PI * 2, 0, HALF), l.hat, 0, 1.4, -0.02), part(new THREE.TorusGeometry(0.36, 0.055, 5, 14), new THREE.Color(l.hat).lerp(new THREE.Color(0xffffff), 0.4).getHex(), 0, 1.42, -0.01, HALF), ball(0.09, 0xffffff, 0, 1.82, -0.02, 9));
    if (l.style === 1) b.push(egg(0.13, 0.13, 0.13, l.hair, 0, 1.68, -0.12)); // chignon
    if (l.style === 2) b.push(egg(0.1, 0.26, 0.1, l.hair, 0, 1.15, -0.34, 0.3)); // queue de cheval
    if (l.apron) b.push(soft(0.42, 0.62, 0.06, l.apron, 0, 0.68, 0.17, 0.03), soft(0.2, 0.12, 0.03, 0xffffff, 0, 0.84, 0.205, 0.01), egg(0.05, 0.04, 0.015, l.apron, 0, 0.84, 0.225));
    if (l.cap) b.push(part(new THREE.SphereGeometry(0.385, 14, 6, 0, Math.PI * 2, 0, HALF), l.cap, 0, 1.4, 0), part(new THREE.CylinderGeometry(0.27, 0.27, 0.045, 16, 1, false, -HALF, Math.PI), new THREE.Color(l.cap).multiplyScalar(0.8).getHex(), 0, 1.42, 0.26), ball(0.05, 0xffffff, 0, 1.79, 0, 8), egg(0.09, 0.075, 0.02, 0xffffff, 0, 1.55, 0.35, -0.4));
    const [trunk, leg, arm] = [settle(mergeGeometries(b)!, 0.35, 0.45), mergeGeometries([rod([0, 0, 0], [0, -0.32, 0], 0.1, l.pants), soft(0.2, 0.13, 0.31, l.bag ?? 0x3a3f4b, 0, -0.38, 0.05, 0.06), soft(0.21, 0.05, 0.33, 0xfffaf0, 0, -0.445, 0.05, 0.02)])!, mergeGeometries([rod([0, 0, 0], [0, -0.27, 0], 0.075, l.shirt), ball(0.088, l.skin, 0, -0.37, 0, 8)])!];
    bodies.set(key, weld(mergeGeometries([trunk, leg, leg, arm, arm].map((g, i) => { const c = g.clone().translate(...LIMBS[i]), n = c.attributes.position.count, id = new Float32Array(n * 4), w = new Float32Array(n * 4); for (let v = 0; v < n; v++) { id[v * 4] = i; w[v * 4] = 1; } c.setAttribute("skinIndex", new THREE.BufferAttribute(id, 4)); c.setAttribute("skinWeight", new THREE.BufferAttribute(w, 4)); return c; }))!));
  }
  const group = new THREE.Group(), skin = new THREE.SkinnedMesh(bodies.get(key)!, mats.body), bones = LIMBS.map(([x, y, z]) => { const o = new THREE.Bone(); o.position.set(x, y, z); return o; }), [body, l1, l2, a1, a2] = bones;
  body.add(a1, a2); group.add(body, l1, l2, skin); skin.bind(new THREE.Skeleton(bones, BIND), new THREE.Matrix4());
  // immobile : la pose n'est pas renvoyée à la carte graphique
  const sk = skin.skeleton, send = sk.update.bind(sk); let was = NaN; sk.update = () => { let k = 0; for (const o of [group, ...bones]) { const e = o.matrixWorld.elements; k += e[12] * 1.7 + e[13] * 3.1 + e[14] * 5.3 + e[0] * 7.9 + e[1] * 11.3 + e[2] * 13.1 + e[6] * 17.9; } if (k !== was) { was = k; send(); } }; skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35);
  skin.castShadow = skin.receiveShadow = true;
  return { group, skin, body, legs: [l1, l2], arms: [a1, a2], phase: 0 };
}

/* --- meubles : matière mate, brillante, vitre --- */

export type Kit = { matte: Part[]; gloss: Part[]; glass: Part[]; cloth?: Part[]; water?: Part[]; glow?: Part[] };
/** sol de l'enclos, couleur de la vitrine */
const COLOR: Record<string, [number, number]> = { nain: [0x8bcf5e, 0xf48fb1], belier: [0x9ccf6a, 0xc98a4e], angora: [0xcfe0ee, 0x9a86d8], cochon: [0xf0cf8e, 0xffa726], rosette: [0xe8c58a, 0xa0522d], hamster: [0xf6dca6, 0xe39a2e], tortue: [0xa9d77a, 0x5f9e4a], cafe: [0xd9b27c, 0xc0603a], gateau: [0xd9b27c, 0xec6f9c], caniche: [0xf6d9e4, 0xec407a], dalmatien: [0xd9e3ea, 0x4b5361], berger: [0xb6d58c, 0x3a2b22], corgi: [0xf3dca4, 0xd27a2c], canari: [0xd8eaa8, 0xf2b417], perruche: [0xbfe3a0, 0x43a047], perroquet: [0xbfe3a0, 0xe53935], rouge: [0x4fc3f7, 0xf4742a], clown: [0x4fc3f7, 0x0288d1], combattant: [0x4fc3f7, 0x7b4fe0], chirurgien: [0x4fc3f7, 0x1c5fd6], nourriture: [0xd9b27c, 0x43a35a], accessoire: [0xd9b27c, 0x3f7de0], golden: [0xa5d6a7, 0xb87a38], husky: [0xdfeaf2, 0x4b6a92], teckel: [0xb9d99a, 0x7a4322], tigre: [0xe1bee7, 0xe08a3a], siamois: [0xf1e0cf, 0x5a3d2e], persan: [0xdcd8f0, 0x8e7cc3] };
const TOP = 4, DEEP = 3;
function fence(k: Kit, color: number, h = 0.62) {
  const post = (x: number, z: number) => k.matte.push(soft(0.16, h + 0.16, 0.16, color, x, (h + 0.16) / 2, z, 0.05));
  for (const z of [-DEEP / 2, DEEP / 2]) { for (const y of [0.25, 0.52]) k.matte.push(soft(TOP, 0.11, 0.07, color, 0, y, z, 0.03)); for (let i = 0; i < 5; i++) post(-TOP / 2 + (i * TOP) / 4, z); }
  for (const x of [-TOP / 2, TOP / 2]) { for (const y of [0.25, 0.52]) k.matte.push(soft(0.07, 0.11, DEEP, color, x, y, 0, 0.03)); post(x, 0); }
}
const tuft = (k: Kit, x: number, z: number, c: number) => k.matte.push(cone(0.05, 0.24, c, x, 0.2, z, 0.1, 0.25, 5), cone(0.05, 0.3, c, x + 0.07, 0.22, z, 0, -0.1, 5), cone(0.05, 0.22, c, x + 0.13, 0.19, z + 0.04, 0, -0.4, 5));
/** Enclos de 4 × 3 m, centré. */
export function penKit(id: string): Kit {
  const k: Kit = { matte: [], gloss: [], glass: [] }, [floor, main] = COLOR[id], s = SLOT[id].family;
  if (SLOT[id].kind === "goods") { // palette de livraison et mur de cartons
    k.matte.push(...[-1.1, 0, 1.1].map((z) => soft(3.7, 0.14, 0.7, WOOD, 0, 0.17, z * 0.95, 0.03)), ...[-1.5, 0, 1.5].map((x) => soft(0.2, 0.12, 2.8, WOOD2, x, 0.06, 0, 0.02)));
    for (let i = 0; i < 7; i++) { const x = -1.45 + (i % 4) * 0.95, y = i < 4 ? 0.62 : 1.36; k.matte.push(soft(0.86, 0.72, 0.8, i % 2 ? 0xd9a866 : 0xcc9853, x + (i > 3 ? 0.4 : 0), y, -0.95, 0.03), box(0.16, 0.73, 0.81, 0xf0e2c0, x + (i > 3 ? 0.4 : 0), y, -0.95)); k.gloss.push(soft(0.34, 0.26, 0.02, main, x + (i > 3 ? 0.4 : 0) + 0.2, y, -0.54, 0.01)); }
    return k;
  }
  if (s === "tortue") { // berge, mare et rochers
    k.matte.push(soft(TOP, 0.12, DEEP, floor, 0, 0.06, 0, 0.05), egg(0.36, 0.26, 0.3, 0x9aa3ad, -1.4, 0.2, -1), egg(0.24, 0.17, 0.2, 0xb6bec7, -0.95, 0.17, -1.15), soft(1.1, 0.12, 0.3, WOOD2, 0.4, 0.2, -0.35, 0.05), egg(1.05, 0.05, 0.72, 0xe9d9a8, 1, 0.115, -0.75)); k.gloss.push(egg(0.92, 0.05, 0.6, 0x58c4ee, 1, 0.14, -0.75), egg(0.15, 0.02, 0.13, 0x57b35a, 1.3, 0.19, -0.6), egg(0.12, 0.02, 0.11, 0x6cc56a, 0.7, 0.19, -0.95), ball(0.06, 0xff8fc0, 1.3, 0.23, -0.6, 7));
    for (const [x, z] of [[-1.6, 0.6], [1.6, 0.7], [-0.2, -1.1], [0.3, 1.1]]) tuft(k, x, z, 0x4f9a45);
    k.glass.push(...[-1.5, 1.5].map((z) => part(new THREE.BoxGeometry(TOP, 0.5, 0.04), 0xffffff, 0, 0.32, z)), ...[-2, 2].map((x) => part(new THREE.BoxGeometry(0.04, 0.5, DEEP), 0xffffff, x, 0.32, 0))); for (const x of [-2, 2]) for (const z of [-1.5, 1.5]) k.gloss.push(soft(0.12, 0.62, 0.12, main, x, 0.31, z, 0.03));
    return k;
  }
  if (s === "poisson") {
    k.gloss.push(soft(TOP + 0.1, 0.5, DEEP + 0.1, 0x33507e, 0, 0.25, 0, 0.08)); k.matte.push(box(TOP - 0.1, 0.08, DEEP - 0.1, 0xf6dfa0, 0, 0.53, 0));
    for (const [x, z, h, c] of [[-1.5, -0.9, 0.7, 0x3fa34d], [1.4, -1, 0.9, 0x2e8b57], [0.4, -1.1, 0.6, 0x66bb6a]] as const) for (let i = 0; i < 3; i++) k.matte.push(egg(0.06, h / 2, 0.03, c, x + i * 0.13, 0.55 + h / 2, z + (i % 2) * 0.1, 0, (i - 1) * 0.2));
    k.matte.push(egg(0.35, 0.25, 0.3, 0x9aa3ad, 1.2, 0.65, 0.5), egg(0.22, 0.16, 0.2, 0xb6bec7, 0.8, 0.6, 0.8), ...[0, 1, 2].map((i) => rod([-0.9, 0.55, 0.7], [-1.1 + i * 0.2, 1, 0.7], 0.06, 0xff7a90)), soft(0.6, 0.5, 0.5, main, -0.3, 0.78, -0.6, 0.1), part(new THREE.CylinderGeometry(0.25, 0.25, 0.52, 14, 1, false, 0, Math.PI), 0x7a4a24, -0.3, 1.02, -0.6, 0, 0, HALF));
    k.glass.push(part(new THREE.BoxGeometry(TOP, 1.05, DEEP), 0xffffff, 0, 1.05, 0)); for (const x of [-2, 2]) for (const z of [-1.5, 1.5]) k.gloss.push(soft(0.1, 1.2, 0.1, 0x33507e, x, 1.05, z, 0.03));
    return k;
  }
  if (s === "cochon") {
    k.gloss.push(soft(TOP + 0.1, 0.3, DEEP + 0.1, main, 0, 0.15, 0, 0.08)); k.matte.push(box(TOP - 0.1, 0.1, DEEP - 0.1, floor, 0, 0.3, 0));
    k.glass.push(...[-1.5, 1.5].map((z) => part(new THREE.BoxGeometry(TOP, 0.55, 0.04), 0xffffff, 0, 0.58, z)), ...[-2, 2].map((x) => part(new THREE.BoxGeometry(0.04, 0.55, DEEP), 0xffffff, x, 0.58, 0)));
    k.gloss.push(part(new THREE.TorusGeometry(0.5, 0.05, 6, 20), 0x42a5f5, -1.2, 0.98, -0.95), ...[0, 1, 2, 3].map((i) => part(new THREE.CylinderGeometry(0.02, 0.02, 0.98, 5), 0x42a5f5, -1.2, 0.98, -0.95, 0, 0, (i * Math.PI) / 4)), rod([-1.2, 0.98, -1.05], [-1.2, 0.35, -1.25], 0.04, 0x90a4ae));
    k.gloss.push(part(new THREE.TorusGeometry(0.5, 0.17, 8, 14, Math.PI), 0xab47bc, 0.9, 0.35, -0.95), soft(0.8, 0.5, 0.6, 0xef5350, 1.4, 0.58, 0.55, 0.12), egg(0.17, 0.17, 0.05, EYE, 1.4, 0.55, 0.86)); return k;
  }
  k.matte.push(soft(TOP, 0.12, DEEP, floor, 0, 0.06, 0, 0.05));
  if (s === "lapin") {
    fence(k, 0xffffff); for (const [x, z] of [[-1.5, 0.6], [1, 1], [0.2, -0.4], [-0.6, 1.05], [1.6, -0.2]]) tuft(k, x, z, 0x5ea33a);
    k.matte.push(soft(1.3, 0.75, 0.9, WOOD, -1.1, 0.48, -0.9, 0.05), egg(0.22, 0.26, 0.04, 0x4a2c17, -1.1, 0.42, -0.44)); k.gloss.push(soft(0.95, 0.09, 1.1, main, -1.5, 1.02, -0.9, 0.04, 0, 0.55), soft(0.95, 0.09, 1.1, main, -0.7, 1.02, -0.9, 0.04, 0, -0.55));
    k.matte.push(...[0, 1, 2].flatMap((i) => [cone(0.09, 0.36, 0xff8a2a, 1.2 + i * 0.22, 0.24, -1, HALF * 1.2, 0.3), ball(0.06, 0x43a047, 1.2 + i * 0.22, 0.28, -1.2, 6)]));
  } else if (s === "oiseau") {
    for (const x of [-2, 2]) for (const z of [-1.5, 1.5]) k.gloss.push(rod([x, 0, z], [x, 2.3, z], 0.07, 0xf2c14e));
    for (const z of [-1.5, 1.5]) k.gloss.push(rod([-2, 2.3, z], [2, 2.3, z], 0.06, 0xf2c14e), rod([-2, 0.6, z], [2, 0.6, z], 0.03, 0xf2c14e)); for (const x of [-2, 2]) k.gloss.push(rod([x, 2.3, -1.5], [x, 2.3, 1.5], 0.06, 0xf2c14e), rod([x, 0.6, -1.5], [x, 0.6, 1.5], 0.03, 0xf2c14e));
    for (let i = 1; i < 10; i++) k.gloss.push(rod([-2 + i * 0.4, 0, -1.5], [-2 + i * 0.4, 2.3, -1.5], 0.018, 0xf2c14e));
    k.matte.push(rod([-1.9, 0.75, 0.55], [1.9, 0.75, 0.55], 0.06, WOOD2), rod([-1.9, 1.35, -0.6], [1.9, 1.35, -0.6], 0.06, WOOD2), rod([1.5, 0.1, -1.1], [1.5, 1.6, -1.1], 0.09, WOOD2), egg(0.6, 0.32, 0.4, 0x4caf50, 1.5, 1.85, -1.1), egg(0.4, 0.28, 0.35, 0x66bb6a, 1.1, 1.65, -1.05));
  } else if (s === "chat") {
    fence(k, 0xb39ddb); k.matte.push(egg(1.1, 0.03, 0.75, 0xffffff, 0.4, 0.13, 0.4), tube(0.14, 0.14, 1.5, 0xe9cfa2, -1.3, 0.85, -0.9), tube(0.14, 0.14, 0.8, 0xe9cfa2, -0.6, 0.5, -0.9), tube(0.5, 0.5, 0.12, main, -1.3, 1.62, -0.9, 0, 0, 16), tube(0.42, 0.42, 0.12, main, -0.6, 0.92, -0.9, 0, 0, 16), soft(1.4, 0.14, 0.9, main, -0.95, 0.17, -0.9, 0.05), egg(0.5, 0.16, 0.4, 0xff8fb3, 1.3, 0.2, -0.85), egg(0.36, 0.1, 0.28, 0xffd0de, 1.3, 0.3, -0.83)); k.gloss.push(ball(0.13, 0xff5252, 0.9, 0.25, 0.8, 10));
  } else {
    fence(k, WOOD2); for (const [x, z] of [[-1.6, 0.9], [0.3, 1.05], [1.6, 0.4]]) tuft(k, x, z, 0x4f9a45);
    k.matte.push(soft(1.3, 0.85, 1.05, 0xe57373, -1.1, 0.52, -0.8, 0.05), egg(0.27, 0.33, 0.04, 0x3b2314, -1.1, 0.46, -0.27)); k.gloss.push(soft(1, 0.1, 1.3, 0x5d4037, -1.52, 1.15, -0.8, 0.04, 0, 0.6), soft(1, 0.1, 1.3, 0x5d4037, -0.68, 1.15, -0.8, 0.04, 0, -0.6), ball(0.14, 0x42a5f5, 1.1, 0.26, -0.7, 10));
    k.matte.push(rod([0.3, 0.2, -1], [0.65, 0.2, -0.9], 0.05, 0xfff8e7), ...[[0.27, -1.07], [0.25, -0.95], [0.68, -0.97], [0.66, -0.84]].map(([x, z]) => ball(0.07, 0xfff8e7, x, 0.2, z, 7)));
  }
  return k;
}
/* --- café à chats --- */
/** Comptoir de 4 × 3 m : machine à café ou vitrine à gâteaux, étagère au fond, store rayé. */
export function barKit(id: string): Kit {
  const c = COLOR[id][1], k: Kit = { matte: [], gloss: [], glass: [] }, cake = id === "gateau";
  k.matte.push(soft(3.9, 0.86, 0.9, WOOD, 0, 0.43, 0.95, 0.06), ...Array.from({ length: 8 }, (_, i) => soft(0.4, 0.66, 0.04, i % 2 ? 0xfff3df : c, -1.68 + i * 0.48, 0.43, 1.41, 0.02)), soft(3.8, 1.9, 0.36, WOOD2, 0, 0.95, -1.25, 0.04)); k.gloss.push(soft(4, 0.1, 1.05, 0xfff3d6, 0, 0.9, 0.95, 0.04));
  for (const y of [0.55, 1.1, 1.62]) { k.matte.push(soft(3.6, 0.07, 0.5, WOOD, 0, y, -1.08, 0.02)); for (let i = 0; i < 9; i++) k.gloss.push(i % 3 === 1 ? tube(0.09, 0.09, 0.24, 0x7a4a2a, -1.6 + i * 0.4, y + 0.16, -1, 0, 0, 9) : tube(0.1, 0.07, 0.15, [0xffffff, c, 0xffd56b][i % 3], -1.6 + i * 0.4, y + 0.11, -1, 0, 0, 9)); }
  k.cloth = Array.from({ length: 8 }, (_, i) => soft(0.5, 0.06, 0.95, i % 2 ? 0xffffff : c, -1.75 + i * 0.5, 2.16, -0.95, 0.02, 0.32)); for (const x of [-1.95, 1.95]) k.gloss.push(rod([x, 0, -1.4], [x, 2.3, -1.4], 0.05, 0xfff3d6));
  if (cake) { k.gloss.push(soft(1.3, 0.08, 0.6, c, 1.15, 1, 0.9, 0.02), soft(1.3, 0.08, 0.6, c, 1.15, 1.52, 0.9, 0.02), tube(0.24, 0.24, 0.16, 0xffc1d6, 0.85, 1.13, 0.9, 0, 0, 14), tube(0.24, 0.24, 0.16, 0x8a5a38, 1.45, 1.13, 0.9, 0, 0, 14), ball(0.06, 0xe53935, 0.85, 1.25, 0.9, 7), ball(0.06, 0xfff3d6, 1.45, 1.25, 0.9, 7)); k.glass.push(part(new THREE.BoxGeometry(1.26, 0.46, 0.56), 0xffffff, 1.15, 1.27, 0.9)); }
  else k.gloss.push(soft(1.05, 0.56, 0.55, 0xd6dde4, 1.2, 1.24, 0.8, 0.07), soft(1.08, 0.12, 0.6, c, 1.2, 1.54, 0.8, 0.04), ...[-0.25, 0.25].flatMap((x) => [tube(0.06, 0.05, 0.12, 0x37415c, 1.2 + x, 1.2, 1.12, 0, 0, 9), rod([1.2 + x, 1.22, 1.12], [1.2 + x, 1.18, 1.36], 0.025, 0x37415c)]), tube(0.12, 0.09, 0.28, 0x7a4a2a, 0.45, 1.09, 0.8, 0, 0, 10));
  return k;
}
/** Table ronde et ses deux tabourets (à `seat` m du centre). */
export const cafeTableKit = (id: string, seat: number): Kit => { const c = COLOR[id][1]; return { glass: [], matte: [], gloss: [tube(0.86, 0.86, 0.08, 0xfff6e4, 0, 0.78, 0, 0, 0, 24), tube(0.9, 0.9, 0.05, c, 0, 0.73, 0, 0, 0, 24), rod([0, 0.05, 0], [0, 0.72, 0], 0.07, 0x6b4a30), tube(0.4, 0.45, 0.06, 0x6b4a30, 0, 0.03, 0, 0, 0, 16), tube(0.07, 0.05, 0.16, 0xffffff, 0, 0.9, 0, 0, 0, 9), ball(0.07, 0xff7aa8, 0, 1.03, 0, 7), ball(0.05, 0xffd23b, 0.06, 1, 0.05, 6), ...both((s) => [tube(0.3, 0.3, 0.1, c, s * seat, 0.42, 0, 0, 0, 16), tube(0.27, 0.27, 0.05, 0xfff3d6, s * seat, 0.48, 0, 0, 0, 16), rod([s * seat, 0, 0], [s * seat, 0.38, 0], 0.055, 0x6b4a30), tube(0.24, 0.27, 0.05, 0x6b4a30, s * seat, 0.025, 0, 0, 0, 12)])] }; };
/** Grand arbre à chat, trois plateaux. */
export const catTreeKit = (): Kit => ({ glass: [], gloss: [ball(0.1, 0xff5a5f, 0.42, 0.62, 0.3, 8)], matte: [soft(1.4, 0.14, 1.4, 0xb98a5a, 0, 0.07, 0, 0.05), tube(0.13, 0.13, 1, 0xe9cfa2, -0.35, 0.6, -0.3), tube(0.13, 0.13, 1.9, 0xe9cfa2, 0.35, 1.05, -0.35), tube(0.11, 0.11, 0.6, 0xe9cfa2, 0.3, 0.4, 0.4), tube(0.42, 0.42, 0.12, 0x9a86d8, -0.35, 1.14, -0.25, 0, 0, 16), tube(0.45, 0.45, 0.12, 0xff8fb3, 0.33, 2.04, -0.3, 0, 0, 16), tube(0.36, 0.36, 0.12, 0x5fbfae, 0.3, 0.74, 0.38, 0, 0, 16), soft(0.6, 0.5, 0.55, 0xd9b27c, -0.36, 0.4, 0.3, 0.06), egg(0.17, 0.18, 0.03, 0x4a2c17, -0.36, 0.38, 0.58)] });
/** Bord de la terrasse : garde-corps vitré le long de deux points, et guirlande lumineuse au-dessus. */
export function terraceKit(x0: number, z0: number, x1: number, z1: number, lights = true): Kit {
  const k: Kit = { matte: [], gloss: [], glass: [] }, L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.8), at = (u: number) => [x0 + (x1 - x0) * u, z0 + (z1 - z0) * u];
  for (let i = 0; i <= n; i++) { const [x, z] = at(i / n), tall = lights && i % 2 === 0; k.gloss.push(soft(0.12, tall ? 2.7 : 1, 0.12, tall ? 0x6b4a30 : 0xfff3d6, x, tall ? 1.35 : 0.5, z, 0.03)); }
  k.gloss.push(rod([x0, 1, z0], [x1, 1, z1], 0.06, 0xfff3d6)); k.glass.push(part(new THREE.BoxGeometry(Math.abs(x1 - x0) || 0.04, 0.8, Math.abs(z1 - z0) || 0.04), 0xffffff, (x0 + x1) / 2, 0.5, (z0 + z1) / 2));
  if (lights) for (let i = 0, m = Math.round(L * 1.4); i <= m; i++) { const u = i / m, [x, z] = at(u); (k.glow ??= []).push(ball(0.085, [0xffe27a, 0xff9f7a, 0x9be7ff, 0xffb3d1][i % 4], x, 2.62 - Math.abs(Math.sin((u * n * Math.PI) / 2)) * 0.45, z, 7)); }
  return k;
}
/** Vitre entre la salle et la terrasse, dans une boîte de w × d. */
export const paneKit = (w: number, d: number): Kit => ({ matte: [soft(w, 0.3, d, 0x2f8f83, 0, 0.15, 0, 0.04)], gloss: [soft(w, 0.1, d, 0x2f8f83, 0, 2, 0, 0.03), ...[-1, 0, 1].map((i) => soft(w * 0.9, 2, 0.12, 0xfff3d6, 0, 1, (i * (d - 0.12)) / 2, 0.02))], glass: [part(new THREE.BoxGeometry(0.05, 1.7, d), 0xffffff, 0, 1.1, 0)] });

/* --- grandes décorations --- */
export const benchKit = (): Kit => ({ glass: [], gloss: [], matte: [...[-0.25, 0.02, 0.29].map((z) => soft(2.7, 0.09, 0.22, WOOD, 0, 0.48, z, 0.03)), ...[0.75, 1].map((y) => soft(2.7, 0.17, 0.07, WOOD, 0, y, -0.4, 0.03)), ...both((s) => [soft(0.12, 0.46, 0.7, 0x2f8f83, s * 1.1, 0.23, 0, 0.03), soft(0.1, 0.7, 0.1, 0x2f8f83, s * 1.1, 0.78, -0.42, 0.03)]), soft(0.42, 0.3, 0.12, 0xffd56b, -0.9, 0.68, -0.28, 0.05, -0.25), soft(0.42, 0.3, 0.12, 0xff8fb3, 0.9, 0.68, -0.28, 0.05, -0.25)] });
export function decorKit(id: string): Kit {
  const k: Kit = { matte: [], gloss: [], glass: [] }, { w, d } = DECOR[id].box, X = w / 2, Z = d / 2;
  if (id === "a.1voliere") {
    k.water = [tube(0.43, 0.43, 0.04, 0x6fd0f2, 2.3, 0.72, 0.9, 0, 0, 16)];
    k.matte.push(soft(w, 0.4, d, 0xfff1dc, 0, 0.2, 0, 0.08), box(w - 0.3, 0.06, d - 0.3, 0x9ccf6a, 0, 0.42, 0)); k.gloss.push(soft(w + 0.08, 0.12, d + 0.08, 0x43a047, 0, 0.36, 0, 0.04));
    for (const z of [-Z + 0.1, Z - 0.1]) { for (let i = 0; i <= 24; i++) k.gloss.push(rod([-X + 0.1 + (i * (w - 0.2)) / 24, 0.4, z], [-X + 0.1 + (i * (w - 0.2)) / 24, z < 0 || i % 6 === 0 ? 2.6 : 1.1, z], i % 6 ? 0.016 : 0.055, 0xf2c14e)); for (const y of z < 0 ? [1.5, 2.6] : [1.1, 2.6]) k.gloss.push(rod([-X + 0.1, y, z], [X - 0.1, y, z], 0.05, 0xf2c14e)); }
    for (const x of [-X + 0.1, -X / 2, 0, X / 2, X - 0.1]) k.gloss.push(rod([x, 2.6, -Z + 0.1], [x, 2.6, Z - 0.1], 0.04, 0xf2c14e)); for (const x of [-X + 0.1, X - 0.1]) k.gloss.push(rod([x, 1.5, -Z + 0.1], [x, 1.5, Z - 0.1], 0.03, 0xf2c14e));
    for (const [x, z, h] of [[-4.4, -0.5, 1.5], [0.2, 0.3, 1.7], [4.3, -0.4, 1.4]]) k.matte.push(rod([x, 0.4, z], [x + 0.1, h, z], 0.11, WOOD2), rod([x, h * 0.6, z], [x + 0.9, h * 0.75, z + 0.1], 0.05, WOOD2), rod([x, h * 0.7, z], [x - 0.9, h * 0.85, z], 0.05, WOOD2), egg(0.7, 0.36, 0.5, 0x4caf50, x + 0.1, h + 0.2, z - 0.1), egg(0.45, 0.28, 0.4, 0x74c05c, x - 0.35, h + 0.36, z + 0.1), egg(0.42, 0.26, 0.36, 0x8fd46f, x + 0.5, h + 0.34, z));
    k.matte.push(rod([-3.2, 1.25, 0.9], [-1.2, 1.25, 0.9], 0.05, WOOD2), rod([1.6, 1.4, 0.8], [3.2, 1.4, 0.8], 0.05, WOOD2)); k.gloss.push(tube(0.5, 0.35, 0.2, 0xcfd6df, 2.3, 0.62, 0.9, 0, 0, 16)); for (const x of [-5.2, -2.4, 1.2, 5.2]) { tuft(k, x, 1.2, 0x5ea33a); k.matte.push(ball(0.09, 0xff7aa8, x + 0.2, 0.62, 1.1, 7)); }
  } else if (id === "a.2aquarium") {
    k.gloss.push(soft(w, 0.6, d, 0x2c4a78, 0, 0.3, 0, 0.1), soft(w + 0.06, 0.12, d + 0.06, 0xffd23b, 0, 0.58, 0, 0.04)); k.matte.push(box(w - 0.3, 0.1, d - 0.3, 0x86d3ea, 0, 0.66, 0), egg(1.6, 0.1, 0.7, 0xf6dfa0, 1.6, 0.68, 0), egg(1.5, 0.1, 0.6, 0xf6dfa0, -1.7, 0.68, 0.1));
    k.glass.push(part(new THREE.BoxGeometry(w - 0.2, 1.4, d - 0.2), 0xffffff, 0, 1.35, 0)); for (const x of [-X + 0.1, X - 0.1]) for (const z of [-Z + 0.1, Z - 0.1]) k.gloss.push(soft(0.13, 1.5, 0.13, 0x2c4a78, x, 1.35, z, 0.03));
    for (let i = 0; i < 9; i++) { const x = -3.2 + i * 0.8, z = i % 2 ? -0.9 : 0.75, h = 0.5 + (i % 3) * 0.28; k.matte.push(...[0, 1, 2].map((j) => egg(0.07, h / 2, 0.03, [0x2e8b57, 0x3fa34d, 0x66bb6a][j], x + j * 0.13, 0.7 + h / 2, z, 0, (j - 1) * 0.2)), ...(i % 3 === 0 ? [0, 1, 2].map((j) => rod([x + 0.4, 0.7, z], [x + 0.2 + j * 0.2, 1.1, z], 0.055, i % 2 ? 0xff7a90 : 0xffa54f)) : [])); }
    k.matte.push(egg(0.6, 0.45, 0.5, 0x8d97a3, 2.4, 0.85, -0.3), egg(0.4, 0.3, 0.36, 0xaab3bd, 1.8, 0.8, 0.1), soft(1.3, 0.42, 0.55, 0xa86f3c, -1.6, 0.95, -0.1, 0.12, 0, 0.18), soft(0.7, 0.3, 0.5, 0x8f5a30, -2, 1.22, -0.1, 0.08, 0, 0.18), rod([-1.4, 1.1, -0.1], [-1.55, 1.85, -0.1], 0.05, 0x6b4a30)); k.gloss.push(soft(0.55, 0.36, 0.4, 0xc98a2a, 0.4, 0.88, 0.7, 0.08), ball(0.07, 0xffe27a, 0.4, 1.08, 0.86, 7), ball(0.06, 0xffe27a, 0.25, 1.07, 0.84, 7));
  } else if (id === "s.detente") {
    const c = 0xe58ab0; k.matte.push(soft(2.7, 0.42, 1, c, -0.7, 0.32, -0.1, 0.14), soft(2.7, 0.62, 0.3, c, -0.7, 0.72, -0.62, 0.12), ...both((s) => [soft(0.3, 0.6, 1.05, 0xd4709b, -0.7 + s * 1.3, 0.42, -0.12, 0.12), soft(1.1, 0.16, 0.8, 0xf6b4cd, -0.7 + s * 0.57, 0.56, 0, 0.07)]), soft(0.42, 0.34, 0.14, 0xffe08a, -1.5, 0.78, -0.35, 0.06, -0.3), soft(0.42, 0.34, 0.14, 0x9ad7ee, 0.05, 0.78, -0.35, 0.06, -0.3)); k.gloss.push(tube(0.5, 0.5, 0.07, 0xfff6e4, 1.5, 0.5, 0.15, 0, 0, 20), rod([1.5, 0, 0.15], [1.5, 0.48, 0.15], 0.06, 0xc24f8c), tube(0.3, 0.32, 0.04, 0xc24f8c, 1.5, 0.02, 0.15, 0, 0, 14), soft(0.34, 0.03, 0.26, 0x42a5f5, 1.4, 0.56, 0.2, 0.01), soft(0.3, 0.03, 0.24, 0xffca28, 1.62, 0.58, 0.05, 0.01), tube(0.2, 0.15, 0.4, 0xffffff, 1.95, 0.2, -0.5, 0, 0, 12)); k.matte.push(...Array.from({ length: 6 }, (_, i) => egg(0.07, 0.34, 0.04, i % 2 ? 0x43a047 : 0x66bb6a, 1.95 + Math.cos(i) * 0.13, 0.68, -0.5 + Math.sin(i) * 0.13, Math.sin(i) * 0.4, -Math.cos(i) * 0.4)));
  } else {
    // agilité : haies, tunnel, passerelle et slalom, sur une piste de sable
    const R = 0xe8453c, B = 0x3f7de0, Y = 0xffd23b; k.matte.push(soft(w, 0.06, d, 0xecd9a6, 0, 0.03, 0, 0.03), soft(1.5, 0.08, 0.7, B, 2.35, 0.45, -0.7, 0.03, 0, 0.55), soft(1.5, 0.08, 0.7, Y, 3.6, 0.45, -0.7, 0.03, 0, -0.55), soft(0.4, 0.8, 0.5, 0xffffff, 2.97, 0.42, -0.7, 0.04));
    for (const [x, z, c] of [[-4, 0.7, R], [-2, 0.7, B], [0.2, 0.7, Y]] as const) k.matte.push(...both((s) => [soft(0.14, 0.9, 0.14, 0xffffff, x, 0.45, z + s * 0.6, 0.04), ball(0.1, c, x, 0.95, z + s * 0.6, 7)]), ...[0.25, 0.42].map((y) => rod([x, y, z - 0.6], [x, y, z + 0.6], 0.045, c)));
    for (let i = 0; i < 6; i++) { k.gloss.push(part(new THREE.TorusGeometry(0.46, 0.09, 6, 14, Math.PI), i % 2 ? Y : R, -3.6 + i * 0.36, 0.06, -0.75, 0, HALF)); k.matte.push(...[0, 1].map((j) => soft(0.07, 0.75, 0.07, j ? R : 0xffffff, 1.6 + i * 0.5, 0.38 + j * 0.2, 0.75, 0.02))); }
    k.matte.push(...both((s) => [soft(0.16, 1.7, 0.16, 0xffffff, -4.7, 0.85, s * 1.25, 0.04)]), soft(0.12, 0.42, 2.7, R, -4.7, 1.65, 0, 0.04));
  }
  return k;
}
/** Vitrine de 3 × 1,5 m à deux étages. */
export function shelfKit(s: string): Kit {
  const c = COLOR[s][1], k: Kit = { matte: [], gloss: [], glass: [] };
  k.matte.push(soft(3, 0.62, 1.5, 0xfff7ea, 0, 0.31, 0, 0.08), soft(2.8, 0.5, 0.66, 0xfff7ea, 0, 0.8, -0.38, 0.05)); k.gloss.push(soft(3.08, 0.09, 1.56, c, 0, 0.66, 0, 0.04), soft(2.88, 0.08, 0.72, c, 0, 1.07, -0.38, 0.04));
  for (let i = 0; i < 6; i++) k.gloss.push(soft(0.25, 0.4, 0.03, i % 2 ? c : 0xffffff, -1.25 + i * 0.5, 0.33, 0.755, 0.01));
  k.glass.push(part(new THREE.BoxGeometry(3, 0.34, 0.04), 0xffffff, 0, 0.87, 0.72));
  return k;
}
export const shelfSpot = (i: number): [number, number, number] => [-1.05 + (i % 4) * 0.7, i < 4 ? 0.7 : 1.11, i < 4 ? 0.28 : -0.4];

/* --- salon : une table par soin, 3 × 1,5 m ; l'animal est posé à TABLE_Y --- */
export const TABLE_Y = 0.86;
/** Hauteur où l'animal est posé, selon la table. */
export const topOf = (id: string) => ({ spa: 0.5, bain: 0.48, photo: 0.32, podium: 0.52 })[id] ?? TABLE_Y;
export function careKit(id: string): Kit {
  const k: Kit = { matte: [], gloss: [], glass: [] }, W = 0xffffff;
  const table = (top: number, leg: number) => { k.gloss.push(soft(2, 0.12, 1.15, top, 0, TABLE_Y - 0.06, 0, 0.05), rod([0, 0.1, 0], [0, TABLE_Y - 0.1, 0], 0.13, leg), soft(1.3, 0.1, 0.9, leg, 0, 0.05, 0, 0.04)); };
  const { w, d } = SLOT[id], shelf = () => k.matte.push(soft(0.6, 0.75, 1, 0xfff0f5, w / 2 - 0.3, 0.38, 0, 0.06)); // desserte aux flacons
  shelf();
  if (id === "bain") k.water = [soft(1.8, 0.1, 1, 0x7fd8f5, 0, 0.74, 0, 0.05)], k.gloss.push(soft(2.1, 0.62, 1.3, W, 0, 0.45, 0, 0.25), ...[-0.8, 0.8].flatMap((x) => [-0.45, 0.45].map((z) => ball(0.12, 0xf2b417, x, 0.1, z, 8))), rod([-1.15, 0.5, 0], [-1.15, 1.45, 0], 0.045, 0xb8c4cf), rod([-1.15, 1.45, 0], [-0.75, 1.5, 0], 0.045, 0xb8c4cf), tube(0.16, 0.07, 0.12, 0xb8c4cf, -0.7, 1.42, 0));
  else if (id === "brossage") { table(0xffb3c9, 0x9aa7b5); k.gloss.push(soft(0.4, 0.07, 0.16, 0x8e5bd0, -0.75, TABLE_Y + 0.04, 0.4, 0.03), rod([-0.55, TABLE_Y + 0.05, 0.4], [-0.25, TABLE_Y + 0.05, 0.4], 0.035, 0x8e5bd0)); }
  else if (id === "coupe") { table(0xbfe8dc, 0x9aa7b5); k.gloss.push(rod([-0.9, 0.8, -0.45], [-0.9, 1.75, -0.45], 0.04, 0x9aa7b5), rod([-0.9, 1.75, -0.45], [-0.1, 1.75, -0.45], 0.04, 0x9aa7b5), ...[-1, 1].flatMap((s) => [part(new THREE.TorusGeometry(0.08, 0.025, 6, 12), 0xe53935, -0.75 + s * 0.09, TABLE_Y + 0.03, 0.48, HALF), rod([-0.75 + s * 0.05, TABLE_Y + 0.04, 0.4], [-0.75 - s * 0.06, TABLE_Y + 0.04, 0.12], 0.02, 0xc7d0da)])); }
  else if (id === "spa") { // grand bassin : trois places, jets, transats à canards et marches
    k.water = [soft(6.9, 0.08, d - 0.7, 0x74dcf4, -0.35, 0.74, 0, 0.04)]; k.gloss.push(soft(7.5, 0.7, d, 0xb18bea, -0.35, 0.35, 0, 0.3), soft(7.6, 0.1, d + 0.1, 0xf2e9ff, -0.35, 0.7, 0, 0.05), ...[-1, 0, 1].map((i) => part(new THREE.TorusGeometry(0.72, 0.09, 6, 20), 0xffffff, i * 2.6, 0.78, 0, HALF)), ...[-1.3, 1.3].flatMap((x) => [rod([x, 0.75, -1.35], [x, 1.5, -1.35], 0.07, 0xd6dde4), rod([x, 1.5, -1.35], [x, 1.42, -0.95], 0.07, 0xd6dde4), tube(0.05, 0.1, 0.62, 0xbdf0fb, x, 1.08, -0.9, 0, 0, 9)]));
    k.matte.push(...[0, 1].map((i) => soft(1.6, 0.24 * (2 - i), 0.32, 0xf2e9ff, -0.2, 0.12 * (2 - i), d / 2 + 0.12 + i * 0.26, 0.04)), ...[[-3.2, 0.9], [1.3, 1], [-1.3, 0.95]].flatMap(([x, z]) => [egg(0.17, 0.12, 0.21, 0xffd93b, x, 0.86, z), ball(0.11, 0xffd93b, x, 1.02, z + 0.12, 8), cone(0.05, 0.1, 0xff8a2a, x, 1, z + 0.24, HALF)]));
  }
  else if (id === "sechage") { table(0xffd9b0, 0x9aa7b5); k.gloss.push(rod([-1.15, 0, -0.35], [-1.15, 1.75, -0.35], 0.06, 0x9aa7b5), rod([-1.15, 1.75, -0.35], [-0.6, 1.8, -0.15], 0.05, 0x9aa7b5), tube(0.15, 0.24, 0.42, 0xff7043, -0.42, 1.68, -0.08, 0, 0.7, 14), tube(0.25, 0.25, 0.05, 0xfff3d6, -0.27, 1.52, -0.08, 0, 0.7, 14), soft(0.5, 0.18, 0.4, 0x9ad7ee, -0.7, TABLE_Y + 0.09, 0.35, 0.06), soft(0.46, 0.14, 0.36, 0xffffff, -0.7, TABLE_Y + 0.24, 0.35, 0.06)); }
  else if (id === "massage") { table(0xc7ead8, 0xb98a5a); k.matte.push(soft(1.9, 0.12, 1, 0xffffff, 0, TABLE_Y, 0, 0.05), soft(0.4, 0.14, 0.8, 0x8fd0b4, -0.78, TABLE_Y + 0.1, 0, 0.06), ...[0, 1, 2].map((i) => egg(0.13 - i * 0.03, 0.05, 0.11 - i * 0.02, 0x6f7a86, 0.7, TABLE_Y + 0.1 + i * 0.08, 0.35))); k.gloss.push(tube(0.07, 0.08, 0.16, 0xfff3d6, -1.25, 0.96, -0.45, 0, 0, 10), ball(0.045, 0xffa726, -1.25, 1.09, -0.45, 6), rod([-1.25, 0, -0.45], [-1.25, 0.88, -0.45], 0.05, 0xb98a5a)); }
  else if (id === "podium") { // estrade, tapis rouge, ampoules et arche étoilée
    k.matte.push(soft(4.7, 0.42, d, 0xfff3e2, -0.35, 0.21, 0, 0.08), soft(4.3, 0.06, 1.5, 0xd8344a, -0.35, 0.44, 0, 0.02), soft(4.5, 1.1, 0.14, 0x7e57c2, -0.35, 0.95, -d / 2 + 0.12, 0.05)); k.glow = [...Array.from({ length: 11 }, (_, i) => ball(0.085, i % 2 ? 0xffe27a : 0xffffff, -2.6 + i * 0.45, 0.4, d / 2 + 0.02, 8)), ...Array.from({ length: 11 }, (_, i) => ball(0.07, i % 2 ? 0xffe27a : 0xff9fd0, -2.5 + i * 0.43, 1.52, -d / 2 + 0.14, 7))]; k.gloss.push(...[-1.9, -0.35, 1.2].map((x) => part(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 5), 0xffd23b, x, 1, -d / 2 + 0.22, HALF)), ...[-2.55, 1.85].flatMap((x) => [tube(0.05, 0.07, 0.8, 0xffd23b, x, 0.82, 1.1, 0, 0, 9), ball(0.1, 0xffd23b, x, 1.26, 1.1, 8)]), rod([-2.55, 1.15, 1.1], [-1.6, 0.95, 1.15], 0.035, 0xd8344a));
  }
  else if (id === "griffes") { table(0xffe08a, 0x8a6fc0); k.gloss.push(soft(0.7, 0.16, 0.4, 0xff7aa8, -0.5, TABLE_Y + 0.06, 0.32, 0.07), ...[0xff5a5f, 0x42a5f5, 0xffca28].map((c, i) => tube(0.05, 0.06, 0.16, c, 0.5 + i * 0.15, TABLE_Y + 0.08, 0.42, 0, 0, 8))); }
  else if (id === "noeud") { table(0xd8c2ff, 0xe08fb4); k.gloss.push(...[-1, 1].map((s) => cone(0.16, 0.3, 0xff4f8b, -0.75 + s * 0.16, TABLE_Y + 0.14, 0.38, 0, s * HALF, 12)), ball(0.09, 0xff86b0, -0.75, TABLE_Y + 0.14, 0.38, 8), tube(0.07, 0.09, 0.22, 0xffd56b, 0.6, TABLE_Y + 0.11, 0.4, 0, 0, 10), ball(0.05, 0xff86b0, 0.6, TABLE_Y + 0.26, 0.4, 7)); }
  else { // studio photo : grand fond de couleur, accessoires, parapluies et appareil sur pied
    k.matte.push(soft(5.2, 0.14, d, 0xffe3ee, -0.4, 0.07, 0, 0.05), soft(3.6, 1.55, 0.12, 0x7fc8f0, 0, 0.85, -d / 2 + 0.15, 0.04), soft(3.5, 0.1, 2.2, 0x9ad7f5, 0, 0.17, -0.45, 0.04), ...[[-1.1, 1.15, 0.4], [-0.7, 1.25, 0.3], [0.9, 1, 0.42], [1.3, 1.08, 0.28]].map(([x, y, r]) => egg(r, r * 0.62, 0.06, 0xffffff, x, y, -d / 2 + 0.24)), tube(0.75, 0.8, 0.12, 0xfff3d6, 0, 0.26, 0, 0, 0, 22), egg(0.3, 0.3, 0.3, 0xff7aa8, -1.4, 0.48, -0.5), egg(0.22, 0.22, 0.22, 0xffd23b, -1.05, 0.42, -0.2), soft(0.5, 0.42, 0.5, 0x8f7ae0, 1.35, 0.42, -0.5, 0.05), box(0.12, 0.43, 0.51, 0xffd23b, 1.35, 0.42, -0.5));
    k.cloth = [-1, 1].map((s) => part(new THREE.CylinderGeometry(0.12, 0.42, 0.34, 14), 0xfff6c8, s * 2 - 0.1, 1.75, 0.05, 0.4, 0, s * 1.1));
    k.gloss.push(...[-1, 1].flatMap((s) => [rod([s * 2.2 - 0.1, 0.1, 0.1], [s * 2.2 - 0.1, 1.75, 0.1], 0.04, 0x37415c)]), ...[-0.22, 0.02, 0.26].map((x) => rod([1.5, 1, 1.15], [1.38 + x, 0.14, 1.15 + (x > 0.2 ? -0.25 : 0.22)], 0.03, 0x37415c)), soft(0.42, 0.3, 0.26, 0x2b2f3a, 1.5, 1.14, 1.15, 0.05), tube(0.1, 0.12, 0.2, 0x55607a, 1.45, 1.14, 0.95, HALF, 0, 12), ball(0.035, 0xff5252, 1.62, 1.31, 1.2, 6));
  }
  return k;
}
/** Escalier de 1,4 × 3 m qui monte vers le fond ; `h` : hauteur d'un étage. En haut, on n'en voit que la trémie. */
export function stairsKit(h: number, top: boolean): Kit {
  const k: Kit = { matte: [], gloss: [], glass: [] }, N = 9;
  if (top) { k.matte.push(box(1.3, 0.02, 2.9, 0x4a3524, 0, 0.012, 0), ...Array.from({ length: 6 }, (_, i) => box(1.2, 0.02, 0.34, [0x6b4a30, 0x8a6240, 0xa87a50, 0xc09060, 0xd2a26e, 0xe0b17c][i], 0, 0.025, 1.2 - i * 0.48))); }
  else for (let i = 0; i < N; i++) { const y = ((i + 1) * h) / N, z = 1.5 - ((i + 0.5) * 3) / N; k.matte.push(box(1.3, y, 3 / N, i % 2 ? 0xe6b67c : 0xdaa766, 0, y / 2, z), box(1.36, 0.06, 3 / N + 0.05, 0xf6d5a3, 0, y, z)); }
  for (const s of [-1, 1]) if (top) k.gloss.push(rod([s * 0.7, 0.95, -1.5], [s * 0.7, 0.95, 1.5], 0.05, 0x2f8f83), ...[-1.5, -0.5, 0.5, 1.5].map((z) => rod([s * 0.7, 0, z], [s * 0.7, 0.95, z], 0.035, 0xffffff))); else k.gloss.push(rod([s * 0.7, 0.95, 1.5], [s * 0.7, h + 0.9, -1.5], 0.05, 0x2f8f83), ...[0, 1, 2, 3].map((i) => rod([s * 0.7, (i * h) / 3, 1.5 - i], [s * 0.7, (i * h) / 3 + 0.95, 1.5 - i], 0.035, 0xffffff)));
  if (top) k.gloss.push(rod([-0.7, 0.95, 1.5], [0.7, 0.95, 1.5], 0.05, 0x2f8f83));
  return k;
}
/** Cabine d'ascenseur, porte vers l'avant. */
export const liftKit = (): Kit => ({ matte: [soft(1.6, 2.5, 0.14, 0x5d6b80, 0, 1.25, -0.78, 0.03), ...[-0.74, 0.74].map((x) => soft(0.12, 2.5, 1.7, 0x6f7e95, x, 1.25, 0, 0.03)), box(1.4, 0.05, 1.6, 0xe3cfa8, 0, 0.03, 0)], gloss: [soft(1.75, 0.34, 0.2, 0xffd23b, 0, 2.5, 0.8, 0.06), ...[-1, 0, 1].map((i) => ball(0.07, i ? 0xffffff : 0xe8604c, i * 0.3, 2.5, 0.92, 8)), soft(0.09, 0.3, 0.05, 0x263043, 0.76, 1.2, 0.88, 0.02), ball(0.035, 0x6bff9a, 0.76, 1.26, 0.92, 6)], glass: [part(new THREE.BoxGeometry(0.34, 2.2, 0.04), 0xffffff, -0.52, 1.15, 0.8), part(new THREE.BoxGeometry(0.34, 2.2, 0.04), 0xffffff, 0.52, 1.15, 0.8)] });
export const signKit = (): Kit => ({ glass: [], gloss: [], matte: [soft(0.16, 2, 0.16, WOOD2, -1.3, 1, 0, 0.04), soft(0.16, 2, 0.16, WOOD2, 1.3, 1, 0, 0.04), soft(3.3, 1.5, 0.12, 0xfff7e6, 0, 1.9, 0, 0.05)] });

/** Ce qui rend le jardin vivant : buisson fleuri et mare. */
export const bushKit = (c: number): Kit => ({ glass: [], gloss: [], matte: [egg(0.5, 0.4, 0.45, 0x5fae4b, 0, 0.32, 0), egg(0.36, 0.32, 0.34, 0x74c05c, 0.34, 0.28, 0.12), ...[0, 1, 2, 3, 4, 5].map((i) => ball(0.09, i % 2 ? c : 0xffffff, Math.cos(i * 1.3) * 0.36 + 0.1, 0.5 + (i % 3) * 0.09, Math.sin(i * 1.3) * 0.28 + 0.12, 7))] });
/** Clôture de bois entre deux points, posée au sol. */
export function railKit(x0: number, z0: number, x1: number, z1: number): Kit {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2)), k: Kit = { matte: [], gloss: [], glass: [] };
  for (let i = 0; i <= n; i++) k.matte.push(soft(0.2, 1, 0.2, 0xfff4e0, x0 + ((x1 - x0) * i) / n, 0.5, z0 + ((z1 - z0) * i) / n, 0.05));
  for (const y of [0.42, 0.78]) k.matte.push(rod([x0, y, z0], [x1, y, z1], 0.06, 0xfff4e0));
  return k;
}

/** Meubles fixes, au centre de leur emplacement. */
export const depotKit = (feed: Item): Kit => ({ glass: [], gloss: [], matte: [soft(1.7, 0.12, 2.1, WOOD2, 0, 0.12, 0, 0.03), soft(1.7, 0.1, 2.1, WOOD, 0, 0.95, 0, 0.03), ...[-0.78, 0.78].flatMap((x) => [-0.98, 0.98].map((z) => soft(0.12, 1.8, 0.12, WOOD2, x, 0.9, z, 0.03))), ...[0, 1, 2, 3, 4, 5].flatMap((i) => THING[feed]().map((g) => g.translate(-0.35 + (i % 2) * 0.7, i < 4 ? 0.18 : 1, -0.6 + (i >> 1) * 0.62 - (i > 3 ? 0.6 : 0)))), ...THING[feed]().map((g) => g.translate(0.3, 1, 0.5))] });
export const cashKit = (): Kit => ({ glass: [], matte: [soft(2.6, 0.85, 1.05, 0x35b5a5, 0, 0.42, 0, 0.08), ...[0, 1, 2, 3, 4].map((i) => soft(0.3, 0.6, 0.03, 0xffffff, -1.04 + i * 0.52, 0.42, -0.53, 0.01))], gloss: [soft(2.7, 0.1, 1.15, 0xfff3d6, 0, 0.9, 0, 0.04), soft(0.6, 0.26, 0.45, 0x37415c, 0.6, 1.08, 0.05, 0.05), soft(0.5, 0.34, 0.07, 0x263043, 0.6, 1.36, -0.08, 0.03, -0.3), soft(0.42, 0.26, 0.02, 0x7fe3ff, 0.6, 1.36, -0.03, 0.01, -0.3), tube(0.16, 0.2, 0.08, 0xffd23b, -0.6, 0.98, -0.2, 0, 0, 14), egg(0.13, 0.1, 0.13, 0xffd23b, -0.6, 1.04, -0.2)] });
export const plantKit = (): Kit => ({ glass: [], gloss: [tube(0.34, 0.25, 0.5, 0xe57f4f, 0, 0.25, 0, 0, 0, 14)], matte: [...Array.from({ length: 7 }, (_, i) => egg(0.1, 0.42, 0.05, i % 2 ? 0x43a047 : 0x66bb6a, Math.cos(i * 0.9) * 0.22, 0.85, Math.sin(i * 0.9) * 0.22, Math.sin(i * 0.9) * 0.5, -Math.cos(i * 0.9) * 0.5)), egg(0.1, 0.5, 0.06, 0x81c784, 0, 0.95, 0)] });
export const fountainKit = (): Kit => ({ glass: [], matte: [tube(1, 1.05, 0.4, 0xcfd6df, 0, 0.2, 0, 0, 0, 20), tube(0.16, 0.24, 1, 0xdfe5ec, 0, 0.7, 0, 0, 0, 12), tube(0.5, 0.2, 0.2, 0xcfd6df, 0, 1.2, 0, 0, 0, 16)], gloss: [], water: [tube(0.88, 0.88, 0.05, 0x4fc3f7, 0, 0.4, 0, 0, 0, 20), tube(0.42, 0.42, 0.05, 0x81d4fa, 0, 1.3, 0, 0, 0, 16), egg(0.13, 0.17, 0.13, 0xe1f5fe, 0, 1.42, 0)] });
/** Arbre : `kind` 0 rond, 1 en fleurs, 2 élancé. */
export function treeKit(kind = 0): Kit {
  const G = kind === 1 ? [0xe889ad, 0xf4a9c4, 0xffcfe0] : kind === 2 ? [0x3f8f4a, 0x55a758, 0x7cc46c] : [0x4f9f43, 0x67b855, 0x8fd46f], k: Kit = { glass: [], gloss: [], matte: [tube(0.13, 0.22, 1.5, 0x8f5f3a, 0, 0.75, 0, 0, 0, 12), rod([0, 1.1, 0], [0.42, 1.7, 0.1], 0.07, 0x8f5f3a), rod([0, 1.2, 0], [-0.36, 1.75, -0.1], 0.06, 0x8f5f3a)] };
  if (kind === 2) k.matte.push(egg(0.78, 0.6, 0.78, G[0], 0, 1.6, 0), egg(0.66, 0.62, 0.66, G[1], 0.04, 2.25, 0), egg(0.48, 0.55, 0.48, G[2], 0, 2.9, 0.02));
  else k.matte.push(egg(0.82, 0.66, 0.8, G[0], 0, 1.85, -0.05), egg(0.55, 0.5, 0.55, G[0], -0.55, 1.8, 0.2), egg(0.55, 0.48, 0.55, G[1], 0.56, 1.9, 0.18), egg(0.62, 0.55, 0.6, G[1], -0.12, 2.35, 0.05), egg(0.4, 0.34, 0.4, G[2], 0.28, 2.6, 0.14), egg(0.32, 0.26, 0.3, G[2], -0.42, 2.25, 0.42), egg(0.3, 0.22, 0.26, G[2], 0.5, 2.15, 0.5));
  if (!kind) k.gloss.push(...[[-0.5, 1.75, 0.72], [0.15, 1.7, 0.78], [0.75, 1.75, 0.62], [-0.15, 2.35, 0.65], [0.55, 2.5, 0.45]].map(([x, y, z]) => ball(0.085, 0xe8453c, x, y, z, 8)));
  return k;
}
export const bowlKit = (): Kit => ({ glass: [], matte: [], gloss: [tube(0.3, 0.38, 0.18, 0xe53935, 0, 0.09, 0, 0, 0, 16)] });
export function kitMesh(k: Kit, mats: Mats) {
  const g = new THREE.Group();
  for (const m of ["matte", "gloss", "cloth", "water", "glow", "glass"] as const) if (k[m]?.length) { const q = mergeGeometries(k[m]!.map((p) => (p.index ? p.toNonIndexed() : p)))!, x = new THREE.Mesh(m === "glass" || m === "glow" ? q : weld(settle(q)), mats[m]); x.castShadow = m !== "glass" && m !== "water"; x.receiveShadow = m !== "glass" && m !== "glow"; g.add(x); }
  return g;
}

/** Petites images de tout ce qui a une icône, dessinées par le jeu (fond transparent). */
export type Icons = Record<string, HTMLCanvasElement>;
export function icons(): Icons {
  const S = 192, src = document.createElement("canvas"), gl = new THREE.WebGLRenderer({ canvas: src, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(S, S, false);
  const mats = materials(gl), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 50), sun = new THREE.DirectionalLight(0xfff4dc, 2.4), out: Icons = {};
  sun.position.set(3, 6, 6); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9a99a, 1.7));
  const shoot = (name: string, o: THREE.Object3D, size: number, y: number, turn = -0.45) => {
    o.rotation.y = turn; scene.add(o); cam.position.set(0, y + size * 0.9, size * 3.1); cam.lookAt(0, y, 0); gl.render(scene, cam); scene.remove(o);
    const c = document.createElement("canvas"); c.width = c.height = S; c.getContext("2d")!.drawImage(src, 0, 0); out[name] = c;
  };
  const FRAME: Record<string, [number, number, number]> = { poisson: [0.78, 0.38, -1.1], tortue: [0.8, 0.25, -0.6], cafe: [0.42, 0.14, -0.5], gateau: [0.5, 0.18, -0.6], cochon: [0.78, 0.3, -0.6], lapin: [1.02, 0.48, -0.45], oiseau: [0.98, 0.45, -0.45], chien: [1.02, 0.48, -0.45], chat: [1.02, 0.45, -0.45] };
  for (const s of ITEMS) { const [size, y, turn] = FRAME[SLOT[s]?.family] ?? [0.72, 0.3, -0.45]; shoot(s, new THREE.Mesh(itemGeometry(s), mats.matte), s === "belier" ? 0.86 : size, s === "belier" ? 0.38 : y, turn); }
  for (const s of ["bain", "brossage", "coupe", "sechage", "spa", "griffes", "massage", "noeud", "photo", "podium"]) shoot(s, kitMesh(careKit(s), mats), s === "spa" ? 3.5 : s === "photo" || s === "podium" ? 2.6 : s === "bain" ? 1.6 : 1.4, s === "bain" || s === "coupe" ? 0.95 : 0.75, -0.35);
  for (const id in DECOR) shoot(id, kitMesh(decorKit(id), mats), id === "s.detente" ? 2.1 : DECOR[id].box.w * 0.44, 0.7, -0.5);
  for (const k of ["caissier", "soigneur", "serveur", "menage"]) shoot(k, doll(STAFF_LOOK[k], mats).group, 1.75, 0.95, -0.35);
  shoot("toiletteur", doll(STAFF_LOOK.toiletteur, mats).group, 1.75, 0.95, -0.35);
  shoot("caisse", kitMesh(cashKit(), mats), 1.9, 0.7, 2.7); shoot("fontaine", kitMesh(fountainKit(), mats), 2.1, 0.75); shoot("etage", kitMesh(stairsKit(2.4, false), mats), 3.2, 1.3, -0.7); shoot("ascenseur", kitMesh(liftKit(), mats), 2.5, 1.2, -0.4);
  shoot("agrandir", kitMesh({ glass: [], gloss: [soft(1.5, 0.12, 1.5, 0xfff3d6, 0, 0.06, 0, 0.03), ...[0, 1, 2, 3].map((i) => box(0.36, 0.02, 0.36, 0x8fd0c4, -0.54 + (i % 2) * 0.72, 0.13, -0.36 + (i >> 1) * 0.72)), soft(1.5, 0.9, 0.12, 0xffb74d, 0, 0.5, -0.7, 0.04), soft(0.12, 0.9, 1.5, 0xffa726, -0.7, 0.5, 0, 0.04)], matte: [] }, mats), 1.7, 0.4, -0.5);
  Object.assign(out, { animalerie: out.nain, salon: out.savon, elevage: out.golden });
  gl.dispose(); gl.forceContextLoss();
  return out;
}

/** Une petite scène par lieu, pour choisir où commencer (images à poser dans la page). */
export function vignettes(): Record<Place, string> {
  const W = 480, H = 320, src = document.createElement("canvas"), gl = new THREE.WebGLRenderer({ canvas: src, antialias: true, alpha: true, preserveDrawingBuffer: true }); gl.setSize(W, H, false);
  const mats = materials(gl), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 60), out = {} as Record<Place, string>;
  const scenes: Record<Place, [Kit, [Item, number, number, number, number][]]> = {
    animalerie: [penKit("nain"), [["nain", -0.5, 0.12, 0.7, 0.3], ["belier", 0.6, 0.12, 0.5, -0.4], ["canari", -1.5, 0.75, 1.5, 0.5], ["cochon", 1.7, 0.12, 1.1, -0.6], ["perroquet", 1.95, 0.75, -1.5, -0.3]]],
    salon: [careKit("bain"), [["husky", 0, 0.62, 0, 0.35], ["savon", 1.15, 0.76, -0.2, 0], ["savon", 1.25, 0.76, 0.25, 0.5], ["tigre", -1.7, 0, 0.7, 0.5]]],
    elevage: [penKit("golden"), [["golden", -0.1, 0.12, 0.7, 0.3], ["teckel", 1.2, 0.12, 0.5, -0.5], ["siamois", 1.9, 0, 1.9, -0.4], ["husky", -1.7, 0, 1.9, 0.5]]],
  };
  for (const [p, [kit, folk]] of Object.entries(scenes) as [Place, (typeof scenes)[Place]][]) {
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff4dc, 2.4), k = p === "salon" ? 0.72 : 1; sun.position.set(3, 6, 6); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9a99a, 1.7), kitMesh(kit, mats));
    for (const [i, x, y, z, turn] of folk) { const m = new THREE.Mesh(itemGeometry(i), mats.matte); m.position.set(x, y, z); m.rotation.y = turn; m.scale.setScalar(p === "salon" ? 0.95 : 1.15); scene.add(m); }
    cam.position.set(1.2 * k, 4.6 * k, 9.6 * k); cam.lookAt(0, 0.55, 0.3); gl.render(scene, cam); out[p] = src.toDataURL("image/png");
  }
  gl.dispose(); gl.forceContextLoss();
  return out;
}
