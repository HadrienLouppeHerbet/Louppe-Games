/** Ma petite animalerie : animaux, personnages et meubles en 3D, construits avec des formes simples (aucun fichier à charger). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ball, box, part, tube, type Part } from "@/components/kart/models";
import { materials, rod, soft } from "@/components/kart/vehicles";
import type { Item, Species } from "@/lib/animalerie/game";

export type Mats = ReturnType<typeof materials>;
const HALF = Math.PI / 2, EYE = 0x20242c, PINK = 0xf49ab0, WOOD = 0xc98d52, WOOD2 = 0xa86f3c;
/** Boule étirée : le corps de presque tout. */
const egg = (rx: number, ry: number, rz: number, color: number, x: number, y: number, z: number, tilt = 0, roll = 0) => part(new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz), color, x, y, z, tilt, 0, roll);
const cone = (r: number, h: number, color: number, x: number, y: number, z: number, rx = 0, rz = 0, seg = 10) => part(new THREE.ConeGeometry(r, h, seg), color, x, y, z, rx, 0, rz);
const eyes = (x: number, y: number, z: number, r = 0.055) => [-1, 1].flatMap((s) => [ball(r, EYE, s * x, y, z, 8), ball(r * 0.4, 0xffffff, s * x - 0.015, y + r * 0.45, z + r * 0.8, 5)]);

/** Animaux d'environ 0,7 m, tournés vers +z, posés au sol. */
const ANIMAL: Record<Species, () => Part[]> = {
  lapin: () => [egg(0.25, 0.24, 0.31, 0xfaf3ea, 0, 0.25, -0.06), egg(0.21, 0.2, 0.2, 0xfffaf3, 0, 0.5, 0.19), ball(0.1, 0xffffff, 0, 0.26, -0.38, 8), ball(0.035, PINK, 0, 0.5, 0.39, 6), ...eyes(0.12, 0.55, 0.34),
    ...[-1, 1].flatMap((s) => [egg(0.06, 0.23, 0.045, 0xfaf3ea, s * 0.09, 0.83, 0.12, -0.12, -s * 0.16), egg(0.034, 0.17, 0.03, PINK, s * 0.09, 0.83, 0.15, -0.12, -s * 0.16), egg(0.07, 0.05, 0.12, 0xffffff, s * 0.13, 0.05, 0.16), egg(0.09, 0.08, 0.17, 0xfaf3ea, s * 0.19, 0.08, -0.12)])],
  hamster: () => [egg(0.27, 0.25, 0.3, 0xe9a45b, 0, 0.26, 0), egg(0.2, 0.18, 0.2, 0xfff3df, 0, 0.22, 0.14), egg(0.21, 0.18, 0.17, 0xe9a45b, 0, 0.43, 0.13), ball(0.03, PINK, 0, 0.42, 0.31, 6), ...eyes(0.1, 0.48, 0.265, 0.045),
    ...[-1, 1].flatMap((s) => [egg(0.08, 0.075, 0.07, 0xfff3df, s * 0.1, 0.38, 0.24), ball(0.065, 0xd18a43, s * 0.15, 0.6, 0.06, 8), ball(0.04, PINK, s * 0.15, 0.6, 0.095, 7), ball(0.05, PINK, s * 0.09, 0.27, 0.31, 6), egg(0.06, 0.04, 0.09, PINK, s * 0.13, 0.03, 0.14)])],
  poisson: () => [egg(0.13, 0.2, 0.28, 0xff8a1e, 0, 0.38, 0.03), egg(0.135, 0.195, 0.055, 0xffffff, 0, 0.38, 0.13), egg(0.118, 0.17, 0.045, 0xffffff, 0, 0.38, -0.08), egg(0.03, 0.17, 0.13, 0xffa53d, 0, 0.44, -0.3, 0.6), egg(0.03, 0.17, 0.13, 0xffa53d, 0, 0.32, -0.3, -0.6), egg(0.02, 0.12, 0.15, 0xff7410, 0, 0.58, -0.02, -0.3),
    ...eyes(0.1, 0.42, 0.22, 0.045), ...[-1, 1].map((s) => egg(0.1, 0.03, 0.08, 0xffa53d, s * 0.16, 0.32, 0.04, 0, s * 0.5))],
  perroquet: () => [egg(0.2, 0.28, 0.2, 0xe53935, 0, 0.36, 0, -0.18), egg(0.19, 0.18, 0.18, 0xe53935, 0, 0.66, 0.06), egg(0.13, 0.12, 0.06, 0xffffff, 0, 0.66, 0.19), cone(0.075, 0.17, 0xffb52e, 0, 0.63, 0.28, 2.3), ...eyes(0.095, 0.71, 0.215, 0.04), egg(0.07, 0.28, 0.04, 0x1e66d0, 0, 0.12, -0.24, 0.6), cone(0.05, 0.17, 0xffd23b, 0, 0.87, 0, -0.5),
    ...[-1, 1].flatMap((s) => [egg(0.06, 0.24, 0.15, 0x1e88e5, s * 0.2, 0.36, -0.04, 0.2, s * 0.12), egg(0.05, 0.12, 0.1, 0xffd23b, s * 0.215, 0.43, 0, 0.2, s * 0.12), tube(0.025, 0.025, 0.1, 0x55585f, s * 0.07, 0.05, 0.03)])],
  chat: () => [egg(0.2, 0.2, 0.34, 0xf0a04b, 0, 0.36, -0.08), egg(0.22, 0.19, 0.18, 0xf0a04b, 0, 0.62, 0.24), egg(0.1, 0.07, 0.06, 0xffffff, 0, 0.56, 0.39), ball(0.028, PINK, 0, 0.6, 0.445, 6), ...eyes(0.1, 0.65, 0.385), ...[-0.18, -0.04, 0.1].map((z) => egg(0.204, 0.12, 0.035, 0xc9722a, 0, 0.45, z - 0.05)), egg(0.06, 0.04, 0.05, 0xc9722a, 0, 0.78, 0.27),
    ...[-1, 1].flatMap((s) => [cone(0.085, 0.16, 0xf0a04b, s * 0.13, 0.81, 0.2, 0, -s * 0.2, 4), cone(0.05, 0.1, PINK, s * 0.13, 0.8, 0.235, 0, -s * 0.2, 4), rod([s * 0.11, 0.3, 0.12], [s * 0.11, 0.06, 0.14], 0.06, 0xf0a04b), rod([s * 0.12, 0.3, -0.28], [s * 0.12, 0.06, -0.28], 0.06, 0xf0a04b), ball(0.068, 0xffffff, s * 0.11, 0.06, 0.16, 8), ball(0.068, 0xffffff, s * 0.12, 0.06, -0.26, 8)]),
    rod([0, 0.42, -0.38], [0, 0.62, -0.56], 0.045, 0xf0a04b), rod([0, 0.62, -0.56], [0, 0.82, -0.52], 0.045, 0xc9722a)],
  chien: () => [egg(0.22, 0.21, 0.36, 0xc98a4e, 0, 0.4, -0.08), egg(0.16, 0.15, 0.14, 0xfff1dd, 0, 0.38, 0.2), egg(0.21, 0.2, 0.19, 0xc98a4e, 0, 0.7, 0.24), egg(0.115, 0.09, 0.13, 0xfff1dd, 0, 0.63, 0.41), ball(0.045, EYE, 0, 0.68, 0.53, 8), egg(0.04, 0.015, 0.06, 0xf0617c, 0, 0.555, 0.47, 0.5), ...eyes(0.095, 0.76, 0.405),
    tube(0.17, 0.18, 0.06, 0xe53935, 0, 0.54, 0.17, 0.35, 0, 14), ball(0.045, 0xffd23b, 0, 0.47, 0.34, 8), rod([0, 0.5, -0.4], [0, 0.72, -0.54], 0.045, 0xfff1dd),
    ...[-1, 1].flatMap((s) => [egg(0.06, 0.17, 0.09, 0x8a5426, s * 0.215, 0.67, 0.22, 0, s * 0.2), rod([s * 0.12, 0.34, 0.13], [s * 0.12, 0.07, 0.15], 0.065, 0xc98a4e), rod([s * 0.13, 0.34, -0.28], [s * 0.13, 0.07, -0.28], 0.065, 0xc98a4e), ball(0.075, 0xfff1dd, s * 0.12, 0.065, 0.17, 8), ball(0.075, 0xfff1dd, s * 0.13, 0.065, -0.26, 8)])],
};
/** Teintes des pelages : chaque petit est un peu différent. */
export const COATS: Record<Species, number[]> = {
  lapin: [0xffffff, 0xe6c79c, 0xbfc3cc, 0xffe3c4], hamster: [0xffffff, 0xffe6bf, 0xd9d4d0], poisson: [0xffffff, 0xffe06b, 0xff9f9f], perroquet: [0xffffff, 0xffe27a, 0xff9fd0],
  chat: [0xffffff, 0xc4c7d1, 0xffe5c2, 0x9a8f8b], chien: [0xffffff, 0xffe2b0, 0xb99a86, 0xe9e4e0],
};
const SACK = () => [soft(0.46, 0.6, 0.3, 0xf2b134, 0, 0.32, 0, 0.1), soft(0.36, 0.26, 0.32, 0xffffff, 0, 0.32, 0, 0.05), egg(0.09, 0.05, 0.17, 0x8a5426, 0, 0.32, 0.0), box(0.4, 0.07, 0.2, 0xd8902a, 0, 0.64, 0)];
export const itemGeometry = (i: Item) => mergeGeometries(i === "food" ? SACK() : ANIMAL[i]())!;

/* --- personnages --- */

export type Look = { shirt: number; pants: number; skin: number; hair: number; style: number; apron?: number; cap?: number };
const SKINS = [0xf6cba4, 0xe9b080, 0xb9794a, 0x7d4e2d], HAIRS = [0x3a2618, 0x7a4a24, 0xd9a441, 0x1d1b1f, 0xb5472a, 0x9a9aa2], SHIRTS = [0xef5350, 0x42a5f5, 0xffca28, 0xab47bc, 0x26a69a, 0xff8a65, 0xec407a, 0x7e57c2], PANTS = [0x3f5aa6, 0x4b4f5c, 0x8d6e63, 0x37695a];
export const lookOf = (n: number): Look => ({ shirt: SHIRTS[n % 8], pants: PANTS[(n >> 2) % 4], skin: SKINS[(n >> 1) % 4], hair: HAIRS[(n >> 3) % 6], style: n % 3 });
export const STAFF_LOOK: Record<string, Look> = {
  me: { shirt: 0xfff4dd, pants: 0x35548c, skin: SKINS[0], hair: 0x7a4a24, style: 3, apron: 0x2e9d5b, cap: 0x2e9d5b },
  caissier: { shirt: 0xffffff, pants: 0x37415c, skin: SKINS[2], hair: 0x1d1b1f, style: 1, apron: 0x7e57c2 },
  soigneur: { shirt: 0xffe0a3, pants: 0x5b7a3a, skin: SKINS[1], hair: 0xb5472a, style: 0, apron: 0xf08a24, cap: 0xf08a24 },
  menage: { shirt: 0xd8f1ff, pants: 0x37415c, skin: SKINS[3], hair: 0x1d1b1f, style: 2, apron: 0x1e9ac0 },
};
const bodies = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]>();
export type Doll = { group: THREE.Group; body: THREE.Mesh; legs: THREE.Mesh[]; arms: THREE.Mesh[]; phase: number };
export function doll(l: Look, mats: Mats): Doll {
  const key = JSON.stringify(l);
  if (!bodies.has(key)) {
    const b: Part[] = [soft(0.52, 0.58, 0.34, l.shirt, 0, 0.78, 0, 0.15), soft(0.46, 0.2, 0.32, l.pants, 0, 0.5, 0, 0.09), egg(0.32, 0.31, 0.3, l.skin, 0, 1.3, 0.02), ball(0.05, l.skin, 0, 1.26, 0.33, 7), ...eyes(0.12, 1.33, 0.29, 0.045)];
    b.push(part(new THREE.SphereGeometry(0.34, 14, 8, 0, Math.PI * 2, 0, HALF * 0.95), l.hair, 0, 1.33, -0.04, -0.25), egg(0.3, 0.24, 0.12, l.hair, 0, 1.28, -0.2));
    if (l.style === 1) b.push(egg(0.13, 0.13, 0.13, l.hair, 0, 1.68, -0.12)); // chignon
    if (l.style === 2) b.push(egg(0.1, 0.26, 0.1, l.hair, 0, 1.15, -0.34, 0.3)); // queue de cheval
    if (l.apron) b.push(soft(0.42, 0.62, 0.06, l.apron, 0, 0.68, 0.17, 0.03), soft(0.2, 0.12, 0.03, 0xffffff, 0, 0.84, 0.205, 0.01), egg(0.05, 0.04, 0.015, l.apron, 0, 0.84, 0.225));
    if (l.cap) b.push(part(new THREE.SphereGeometry(0.355, 16, 8, 0, Math.PI * 2, 0, HALF), l.cap, 0, 1.38, 0), part(new THREE.CylinderGeometry(0.27, 0.27, 0.045, 16, 1, false, -HALF, Math.PI), l.cap, 0, 1.4, 0.24), ball(0.045, 0xffffff, 0, 1.74, 0, 7));
    bodies.set(key, [mergeGeometries(b)!, mergeGeometries([rod([0, 0, 0], [0, -0.32, 0], 0.095, l.pants), soft(0.19, 0.13, 0.3, 0x3a3f4b, 0, -0.4, 0.05, 0.05)])!, mergeGeometries([rod([0, 0, 0], [0, -0.27, 0], 0.075, l.shirt), ball(0.088, l.skin, 0, -0.37, 0, 8)])!]);
  }
  const [bg, lg, ag] = bodies.get(key)!, group = new THREE.Group(), body = new THREE.Mesh(bg, mats.matte);
  const legs = [-1, 1].map((s) => { const m = new THREE.Mesh(lg, mats.matte); m.position.set(s * 0.13, 0.47, 0); return m; });
  const arms = [-1, 1].map((s) => { const m = new THREE.Mesh(ag, mats.matte); m.position.set(s * 0.32, 0.97, 0); return m; });
  body.add(...arms); group.add(body, ...legs);
  group.traverse((o) => { o.castShadow = true; });
  return { group, body, legs, arms, phase: 0 };
}

/* --- meubles : matière mate, brillante, vitre --- */

export type Kit = { matte: Part[]; gloss: Part[]; glass: Part[] };
const COLOR: Record<Species, [number, number]> = { lapin: [0x8bcf5e, 0xf48fb1], hamster: [0xf0cf8e, 0xffa726], poisson: [0x4fc3f7, 0x0288d1], perroquet: [0xbfe3a0, 0xe53935], chat: [0xe1bee7, 0x8e24aa], chien: [0xa5d6a7, 0x6d4c41] };
const TOP = 4, DEEP = 3;
function fence(k: Kit, color: number, h = 0.62) {
  const post = (x: number, z: number) => k.matte.push(soft(0.16, h + 0.16, 0.16, color, x, (h + 0.16) / 2, z, 0.05));
  for (const z of [-DEEP / 2, DEEP / 2]) { for (const y of [0.25, 0.52]) k.matte.push(soft(TOP, 0.11, 0.07, color, 0, y, z, 0.03)); for (let i = 0; i < 5; i++) post(-TOP / 2 + (i * TOP) / 4, z); }
  for (const x of [-TOP / 2, TOP / 2]) { for (const y of [0.25, 0.52]) k.matte.push(soft(0.07, 0.11, DEEP, color, x, y, 0, 0.03)); post(x, 0); }
}
const tuft = (k: Kit, x: number, z: number, c: number) => k.matte.push(cone(0.05, 0.24, c, x, 0.2, z, 0.1, 0.25, 5), cone(0.05, 0.3, c, x + 0.07, 0.22, z, 0, -0.1, 5), cone(0.05, 0.22, c, x + 0.13, 0.19, z + 0.04, 0, -0.4, 5));
/** Enclos de 4 × 3 m, centré. */
export function penKit(s: Species): Kit {
  const k: Kit = { matte: [], gloss: [], glass: [] }, [floor, main] = COLOR[s];
  if (s === "poisson") {
    k.gloss.push(soft(TOP + 0.1, 0.5, DEEP + 0.1, 0x33507e, 0, 0.25, 0, 0.08)); k.matte.push(box(TOP - 0.1, 0.08, DEEP - 0.1, 0xf6dfa0, 0, 0.53, 0));
    for (const [x, z, h, c] of [[-1.5, -0.9, 0.7, 0x3fa34d], [1.4, -1, 0.9, 0x2e8b57], [0.4, -1.1, 0.6, 0x66bb6a]] as const) for (let i = 0; i < 3; i++) k.matte.push(egg(0.06, h / 2, 0.03, c, x + i * 0.13, 0.55 + h / 2, z + (i % 2) * 0.1, 0, (i - 1) * 0.2));
    k.matte.push(egg(0.35, 0.25, 0.3, 0x9aa3ad, 1.2, 0.65, 0.5), egg(0.22, 0.16, 0.2, 0xb6bec7, 0.8, 0.6, 0.8), ...[0, 1, 2].map((i) => rod([-0.9, 0.55, 0.7], [-1.1 + i * 0.2, 1, 0.7], 0.06, 0xff7a90)), soft(0.6, 0.5, 0.5, main, -0.3, 0.78, -0.6, 0.1), part(new THREE.CylinderGeometry(0.25, 0.25, 0.52, 14, 1, false, 0, Math.PI), 0x7a4a24, -0.3, 1.02, -0.6, 0, 0, HALF));
    k.glass.push(part(new THREE.BoxGeometry(TOP, 1.05, DEEP), 0xffffff, 0, 1.05, 0)); for (const x of [-2, 2]) for (const z of [-1.5, 1.5]) k.gloss.push(soft(0.1, 1.2, 0.1, 0x33507e, x, 1.05, z, 0.03));
    return k;
  }
  if (s === "hamster") {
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
  } else if (s === "perroquet") {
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
/** Vitrine de 3 × 1,5 m à deux étages. */
export function shelfKit(s: Species): Kit {
  const c = COLOR[s][1], k: Kit = { matte: [], gloss: [], glass: [] };
  k.matte.push(soft(3, 0.62, 1.5, 0xfff7ea, 0, 0.31, 0, 0.08), soft(2.8, 0.5, 0.66, 0xfff7ea, 0, 0.8, -0.38, 0.05)); k.gloss.push(soft(3.08, 0.09, 1.56, c, 0, 0.66, 0, 0.04), soft(2.88, 0.08, 0.72, c, 0, 1.07, -0.38, 0.04));
  for (let i = 0; i < 6; i++) k.gloss.push(soft(0.25, 0.4, 0.03, i % 2 ? c : 0xffffff, -1.25 + i * 0.5, 0.33, 0.755, 0.01));
  k.glass.push(part(new THREE.BoxGeometry(3, 0.34, 0.04), 0xffffff, 0, 0.87, 0.72));
  return k;
}
export const shelfSpot = (i: number): [number, number, number] => [-1.05 + (i % 4) * 0.7, i < 4 ? 0.7 : 1.11, i < 4 ? 0.28 : -0.4];

/** Meubles fixes, au centre de leur emplacement. */
export const depotKit = (): Kit => ({ glass: [], gloss: [], matte: [soft(1.7, 0.12, 2.1, WOOD2, 0, 0.12, 0, 0.03), soft(1.7, 0.1, 2.1, WOOD, 0, 0.95, 0, 0.03), ...[-0.78, 0.78].flatMap((x) => [-0.98, 0.98].map((z) => soft(0.12, 1.8, 0.12, WOOD2, x, 0.9, z, 0.03))), ...[0, 1, 2, 3, 4, 5].flatMap((i) => SACK().map((g) => g.translate(-0.35 + (i % 2) * 0.7, i < 4 ? 0.18 : 1, -0.6 + (i >> 1) * 0.62 - (i > 3 ? 0.6 : 0)))), ...SACK().map((g) => g.translate(0.3, 1, 0.5))] });
export const cashKit = (): Kit => ({ glass: [], matte: [soft(2.6, 0.85, 1.05, 0x35b5a5, 0, 0.42, 0, 0.08), ...[0, 1, 2, 3, 4].map((i) => soft(0.3, 0.6, 0.03, 0xffffff, -1.04 + i * 0.52, 0.42, -0.53, 0.01))], gloss: [soft(2.7, 0.1, 1.15, 0xfff3d6, 0, 0.9, 0, 0.04), soft(0.6, 0.26, 0.45, 0x37415c, 0.6, 1.08, 0.05, 0.05), soft(0.5, 0.34, 0.07, 0x263043, 0.6, 1.36, -0.08, 0.03, -0.3), soft(0.42, 0.26, 0.02, 0x7fe3ff, 0.6, 1.36, -0.03, 0.01, -0.3), tube(0.16, 0.2, 0.08, 0xffd23b, -0.6, 0.98, -0.2, 0, 0, 14), egg(0.13, 0.1, 0.13, 0xffd23b, -0.6, 1.04, -0.2)] });
export const plantKit = (): Kit => ({ glass: [], gloss: [tube(0.34, 0.25, 0.5, 0xe57f4f, 0, 0.25, 0, 0, 0, 14)], matte: [...Array.from({ length: 7 }, (_, i) => egg(0.1, 0.42, 0.05, i % 2 ? 0x43a047 : 0x66bb6a, Math.cos(i * 0.9) * 0.22, 0.85, Math.sin(i * 0.9) * 0.22, Math.sin(i * 0.9) * 0.5, -Math.cos(i * 0.9) * 0.5)), egg(0.1, 0.5, 0.06, 0x81c784, 0, 0.95, 0)] });
export const fountainKit = (): Kit => ({ glass: [], matte: [tube(1, 1.05, 0.4, 0xcfd6df, 0, 0.2, 0, 0, 0, 20), tube(0.16, 0.24, 1, 0xdfe5ec, 0, 0.7, 0, 0, 0, 12), tube(0.5, 0.2, 0.2, 0xcfd6df, 0, 1.2, 0, 0, 0, 16)], gloss: [tube(0.88, 0.88, 0.05, 0x4fc3f7, 0, 0.4, 0, 0, 0, 20), tube(0.42, 0.42, 0.05, 0x81d4fa, 0, 1.3, 0, 0, 0, 16), egg(0.13, 0.17, 0.13, 0xe1f5fe, 0, 1.42, 0)] });
export const treeKit = (): Kit => ({ glass: [], gloss: [], matte: [tube(0.14, 0.2, 1.4, WOOD2, 0, 0.7, 0), egg(0.85, 0.75, 0.85, 0x5fae4b, 0, 1.9, 0), egg(0.6, 0.55, 0.6, 0x74c05c, 0.35, 2.4, 0.1)] });
export const bowlKit = (): Kit => ({ glass: [], matte: [], gloss: [tube(0.3, 0.38, 0.18, 0xe53935, 0, 0.09, 0, 0, 0, 16)] });
export function kitMesh(k: Kit, mats: Mats) {
  const g = new THREE.Group();
  for (const m of ["matte", "gloss", "glass"] as const) if (k[m].length) { const x = new THREE.Mesh(mergeGeometries(k[m].map((p) => (p.index ? p.toNonIndexed() : p)))!, mats[m]); x.castShadow = m !== "glass"; x.receiveShadow = m !== "glass"; g.add(x); }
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
  for (const s of Object.keys(ANIMAL) as Species[]) shoot(s, new THREE.Mesh(itemGeometry(s), mats.matte), s === "hamster" || s === "poisson" ? 0.78 : 1.02, s === "poisson" ? 0.38 : s === "hamster" ? 0.32 : 0.48, s === "poisson" ? -1.1 : -0.45);
  shoot("food", new THREE.Mesh(itemGeometry("food"), mats.matte), 0.85, 0.34);
  for (const k of ["caissier", "soigneur", "menage"]) shoot(k, doll(STAFF_LOOK[k], mats).group, 1.75, 0.95, -0.35);
  shoot("fontaine", kitMesh(fountainKit(), mats), 2.1, 0.75);
  shoot("agrandir", kitMesh({ glass: [], gloss: [soft(1.5, 0.12, 1.5, 0xfff3d6, 0, 0.06, 0, 0.03), ...[0, 1, 2, 3].map((i) => box(0.36, 0.02, 0.36, 0x8fd0c4, -0.54 + (i % 2) * 0.72, 0.13, -0.36 + (i >> 1) * 0.72)), soft(1.5, 0.9, 0.12, 0xffb74d, 0, 0.5, -0.7, 0.04), soft(0.12, 0.9, 1.5, 0xffa726, -0.7, 0.5, 0, 0.04)], matte: [] }, mats), 1.7, 0.4, -0.5);
  out.soigneur2 = out.soigneur3 = out.soigneur;
  gl.dispose(); gl.forceContextLoss();
  return out;
}

/** L'image du menu des jeux (public/games/animalerie.webp), à refaire en développement avec `__shop.poster()`. */
export function poster(size = 1120): string {
  const cv = document.createElement("canvas"), gl = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(size, size, false); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  const mats = materials(gl), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50), sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sun.position.set(-3, 7, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xcdb9a4, 1.7));
  const add = (o: THREE.Object3D, x: number, y: number, z: number, h: number, k = 1) => { o.position.set(x, y, z); o.rotation.y = h; o.scale.setScalar(k); o.traverse((m) => { m.castShadow = m.receiveShadow = true; }); scene.add(o); return o; };
  const pet = (s: Species, x: number, y: number, z: number, h: number, k = 1) => add(new THREE.Mesh(itemGeometry(s), mats.matte), x, y, z, h, k);
  add(kitMesh({ glass: [], gloss: [tube(1.72, 1.78, 0.2, 0x2f8f83, 0, -0.1, 0, 0, 0, 48), tube(1.62, 1.62, 0.04, 0x9fd3bd, 0, 0.01, 0, 0, 0, 48)], matte: [] }, mats), 0, 0, 0, 0);
  const d = doll(STAFF_LOOK.me, mats); d.arms.forEach((a, i) => { a.rotation.x = -1.25; a.rotation.z = (i ? 1 : -1) * -0.15; }); add(d.group, 0, 0.03, -0.35, 0.08, 1.12);
  pet("lapin", 0.03, 0.7, 0.2, 0.1, 0.72); pet("chien", -1.02, 0.03, 0.42, 0.45, 1.1); pet("chat", 1.02, 0.03, 0.38, -0.45, 1.05); pet("hamster", 0.02, 0.03, 0.95, 0, 0.95); pet("perroquet", 0.72, 1.3, -0.4, -0.35, 0.85);
  add(kitMesh({ glass: [], gloss: [], matte: [rod([0, 0, 0], [0, 1.3, 0], 0.06, WOOD2), rod([-0.3, 1.32, 0], [0.3, 1.32, 0], 0.05, WOOD2)] }, mats), 0.72, 0, -0.42, 0);
  cam.position.set(0, 1.9, 7.8); cam.lookAt(0, 0.88, 0); gl.render(scene, cam);
  const url = cv.toDataURL("image/png"); gl.dispose(); gl.forceContextLoss(); return url;
}
