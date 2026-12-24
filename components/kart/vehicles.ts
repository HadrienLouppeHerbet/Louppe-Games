/**
 * Course des engins de ferme : les engins en 3D, formes arrondies et peinture brillante, sans fichier à charger.
 * Une famille de formes par matière (peinture, mat, vitre), soudées : peu de dessins par image.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { VehicleId } from "@/lib/kart/sim";
import { ball, part, tube, type Part } from "./models";

const HALF = Math.PI / 2;
const DARK = 0x2a2d35, RUBBER = 0x1d1f24, CHROME = 0xd7dde4, LAMP = 0xfff6cf, CREAM = 0xfff4dd, SKIN = 0xf2c096;

/** Boîte aux bords arrondis. */
export const soft = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, r = 0.08, rx = 0, rz = 0) =>
  part(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), color, x, y, z, rx, 0, rz);

/** Profil vu de côté (z, y), aux coins arrondis, épaissi en largeur avec des bords adoucis. */
function side(pts: [number, number][], width: number, color: number, x = 0, round = 0.12, bevel = 0.05): Part {
  const s = new THREE.Shape(), n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(round, la / 2.1, lb / 2.1);
    const p1 = [p[0] + ((a[0] - p[0]) / la) * r, p[1] + ((a[1] - p[1]) / la) * r], p2 = [p[0] + ((b[0] - p[0]) / lb) * r, p[1] + ((b[1] - p[1]) / lb) * r];
    s[i ? "lineTo" : "moveTo"](p1[0], p1[1]); s.quadraticCurveTo(p[0], p[1], p2[0], p2[1]);
  });
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  return part(g, color, x, 0, 0, 0, -HALF);
}
/** Garde-boue : arc au-dessus d'une roue (angles depuis l'avant, en degrés). */
function arch(cz: number, cy: number, r: number, from: number, to: number, width: number, color: number, x: number, thick = 0.1): Part {
  const s = new THREE.Shape(), a = (from * Math.PI) / 180, b = (to * Math.PI) / 180;
  s.absarc(cz, cy, r + thick, a, b, false); s.absarc(cz, cy, r, b, a, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -(width - 0.06) / 2);
  return part(g, color, x, 0, 0, 0, -HALF);
}
const ring = (r: number, w: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0) => part(new THREE.TorusGeometry(r, w, 6, 18), color, x, y, z, rx, ry);
export const rod = (a: [number, number, number], b: [number, number, number], r: number, color: number): Part => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CapsuleGeometry(r, d.length(), 2, 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return part(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};
const lamp = (x: number, y: number, z: number, r: number) => [tube(r * 1.25, r * 1.1, 0.12, CHROME, x, y, z - 0.03, HALF, 0, 14), tube(r, r, 0.06, LAMP, x, y, z + 0.05, HALF, 0, 14)];
const plate = (y: number, z: number) => [soft(0.56, 0.2, 0.05, CREAM, 0, y, z, 0.03), soft(0.34, 0.08, 0.06, DARK, 0, y, z - 0.005, 0.02)];

/** Le conducteur, assis en (y, z) ; `grip` : où sont ses mains. */
function driver(y: number, z: number, cap: number, grip: [number, number], wide = 0.24): Part[] {
  const eyes = [-0.13, 0.13].map((x) => ball(0.05, 0x20242c, x, y + 0.86, z + 0.33, 8));
  return [
    soft(0.62, 0.68, 0.42, cap, 0, y + 0.22, z, 0.18), soft(0.4, 0.4, 0.06, 0x35548c, 0, y + 0.14, z + 0.2, 0.03), ball(0.36, SKIN, 0, y + 0.82, z, 16), ball(0.07, 0xe5a87c, 0, y + 0.78, z + 0.36, 8), ...eyes,
    part(new THREE.SphereGeometry(0.385, 16, 8, 0, Math.PI * 2, 0, HALF), cap, 0, y + 0.9, z), part(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16, 1, false, -HALF, Math.PI), cap, 0, y + 0.93, z + 0.26), ball(0.05, CREAM, 0, y + 1.29, z, 8),
    ...[-1, 1].flatMap((s) => [rod([s * 0.32, y + 0.4, z + 0.02], [s * (wide + 0.12), y + 0.16, (z + grip[1]) / 2 + 0.05], 0.1, cap), rod([s * (wide + 0.12), y + 0.16, (z + grip[1]) / 2 + 0.05], [s * wide, grip[0], grip[1]], 0.085, cap), ball(0.12, CREAM, s * wide, grip[0], grip[1], 10)]),
    ...[-1, 1].map((s) => rod([s * 0.17, y - 0.08, z + 0.1], [s * 0.2, y - 0.16, z + 0.6], 0.13, 0x35548c)),
  ];
}
const steering = (y: number, z: number): Part[] => [ring(0.27, 0.04, DARK, 0, y, z, -0.9), rod([0, y - 0.02, z + 0.02], [0, y - 0.35, z + 0.3], 0.035, DARK)];

/** Roue : pneu bombé, crampons en chevrons, jante creuse et boulons. */
function wheelParts(r: number, w: number, hub: number, lugs: number): { matte: Part[]; gloss: Part[] } {
  const h = w / 2, tyre = new THREE.LatheGeometry([[r * 0.6, -h * 0.86], [r * 0.82, -h], [r * 0.95, -h * 0.86], [r, -h * 0.5], [r, h * 0.5], [r * 0.95, h * 0.86], [r * 0.82, h], [r * 0.6, h * 0.86]].map(([a, b]) => new THREE.Vector2(a, b)), 22);
  const matte = [part(tyre, RUBBER, 0, 0, 0, 0, 0, HALF)];
  for (let i = 0; i < lugs; i++) for (const s of [-1, 1]) {
    const a = ((i + (s > 0 ? 0.5 : 0)) / lugs) * Math.PI * 2, g = new THREE.BoxGeometry(h * 1.02, r * 0.11, r * 0.13);
    g.rotateY(s * 0.5); g.translate(s * h * 0.47, r * 1.01, 0);
    matte.push(part(g, 0x2b2e35, 0, 0, 0, a));
  }
  const gloss = [-1, 1].flatMap((s) => {
    const dish = new THREE.LatheGeometry([[0, h * 0.5], [r * 0.2, h * 0.62], [r * 0.3, h * 0.5], [r * 0.5, h * 0.45], [r * 0.6, h * 0.92], [r * 0.64, h * 0.9]].map(([a, b]) => new THREE.Vector2(a, b)), 18);
    if (s < 0) dish.rotateX(Math.PI);
    return [part(dish, hub, 0, 0, 0, 0, 0, -HALF), ...Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2; return ball(r * 0.05, CHROME, s * h * 0.52, Math.cos(a) * r * 0.39, Math.sin(a) * r * 0.39, 6); })];
  });
  return { matte, gloss };
}

const egg = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0) => part(new THREE.SphereGeometry(1, 14, 10).scale(w, h, d), color, x, y, z, rx);
/** Chien de traîneau (sans ses pattes) : masque blanc, oreilles droites, queue en boucle, harnais de la couleur du joueur. */
function husky(x: number, z: number, fur: number, harness: number): Part[] {
  const W = 0xf7f8fa;
  return [
    egg(0.24, 0.24, 0.5, fur, x, 0.74, z), egg(0.2, 0.2, 0.42, W, x, 0.67, z + 0.06), egg(0.2, 0.25, 0.2, W, x, 0.82, z + 0.36), egg(0.18, 0.24, 0.17, fur, x, 0.93, z + 0.33),
    egg(0.22, 0.2, 0.21, fur, x, 1.14, z + 0.5), egg(0.18, 0.15, 0.15, W, x, 1.09, z + 0.59), egg(0.095, 0.08, 0.16, W, x, 1.06, z + 0.73), ball(0.045, 0x1b1d22, x, 1.09, z + 0.88, 8), egg(0.045, 0.015, 0.07, 0xf0617c, x, 0.99, z + 0.79, 0.4),
    ...[-1, 1].flatMap((s) => [part(new THREE.ConeGeometry(0.085, 0.22, 8), fur, x + s * 0.12, 1.38, z + 0.45, 0, 0, -s * 0.12), part(new THREE.ConeGeometry(0.045, 0.14, 6), 0xf3b7b0, x + s * 0.12, 1.36, z + 0.495, 0, 0, -s * 0.12), ball(0.037, 0x2f86d6, x + s * 0.085, 1.16, z + 0.705, 8), ball(0.018, 0x111318, x + s * 0.087, 1.16, z + 0.737, 6)]),
    part(new THREE.TorusGeometry(0.15, 0.075, 7, 12, 4.2), fur, x, 1.05, z - 0.46, 0, HALF, 0), ball(0.09, W, x, 1.13, z - 0.33, 8),
    part(new THREE.TorusGeometry(0.235, 0.035, 6, 16), harness, x, 0.8, z + 0.24, 0.25), part(new THREE.TorusGeometry(0.25, 0.03, 6, 16), harness, x, 0.74, z - 0.12),
  ];
}

type Mats = { gloss: THREE.Material; matte: THREE.Material; glass: THREE.Material };
/** Matières, avec les reflets d'une pièce éclairée (calculés une fois par écran). */
export function materials(gl: THREE.WebGLRenderer): Mats {
  const pm = new THREE.PMREMGenerator(gl), envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return {
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.12, envMap, envMapIntensity: 0.55, side: THREE.DoubleSide }),
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMap, envMapIntensity: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: 0.08, metalness: 0.2, envMap, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
  };
}

export type Rig = { group: THREE.Group; body: THREE.Group; front: THREE.Object3D[]; wheels: { mesh: THREE.Object3D; r: number }[]; reel?: THREE.Object3D; /** traîneau : pattes des chiens (sens et décalage de la foulée) */ legs: { mesh: THREE.Object3D; swing: number; phase: number }[]; pack: THREE.Object3D[]; flames: THREE.Mesh[]; sparks: THREE.Mesh[]; shadow: THREE.Mesh };

/** taille de l'ombre au sol */
const WIDE: [number, number] = [1.45, 2.3];
export const SHADE: Record<VehicleId, [number, number]> = { tractor: WIDE, quad: WIDE, pickup: WIDE, harvester: WIDE, sled: [1.05, 2.7] };
/** Foulée des chiens : `run` avance avec la distance, `speed` de 0 (arrêt) à 1 ; `turn` : l'attelage tourne vers la droite (> 0). */
export function gallop(r: Rig, run: number, speed: number, turn: number) {
  if (!r.pack.length) return;
  const [team, ...rows] = r.pack;
  team.rotation.y = -turn * 0.24;
  rows.forEach((l, i) => { l.rotation.y = -turn * 0.14; l.position.y = Math.abs(Math.sin(run + i * 1.6)) * 0.13 * speed; l.rotation.x = Math.sin(run * 2 + i * 3.2) * 0.06 * speed; });
  for (const l of r.legs) l.mesh.rotation.x = Math.sin(run + l.phase) * l.swing * 0.85 * speed;
}

/** `color` : peinture ; `cap` : casquette et liseré, pour reconnaître chacun. */
export function vehicle(id: VehicleId, color: number, cap: number, mats: Mats): Rig {
  const gloss: Part[] = [], matte: Part[] = [], glass: Part[] = [], both = [-1, 1];
  // roues : x, z, rayon, largeur, jante, directrice
  let w: [number, number, number, number, number, boolean][], tail: [number, number], reel: Part[] | undefined, dogs = false;
  if (id === "tractor") {
    gloss.push(side([[0.1, 0.95], [0.1, 1.72], [1.5, 1.62], [1.86, 1.4], [1.9, 0.92]], 0.9, color, 0, 0.16, 0.07), soft(0.96, 0.09, 1.5, cap, 0, 1.36, 0.95, 0.04), side([[-1.15, 0.8], [-1.2, 1.25], [0.15, 1.3], [0.2, 0.8]], 0.9, color, 0, 0.1));
    both.forEach((s) => { gloss.push(arch(-0.68, 0.92, 1.02, 22, 172, 0.58, color, s * 0.98), ...lamp(s * 0.27, 1.33, 1.93, 0.12), tube(0.09, 0.09, 0.05, 0xff3b30, s * 1.02, 1.66, -1.46, HALF, 0, 10)); matte.push(rod([s * 0.1, 0.62, 1.28], [s * 0.72, 0.6, 1.28], 0.09, DARK)); });
    gloss.push(tube(0.055, 0.055, 0.85, CHROME, 0.3, 2.05, 1.25, 0, 0, 12), tube(0.085, 0.085, 0.4, DARK, 0.3, 2, 1.25, 0, 0, 12), ...plate(1.02, -1.25));
    matte.push(soft(0.62, 0.42, 0.08, DARK, 0, 1.12, 1.9, 0.05), ...[0, 1, 2].map((i) => soft(0.56, 0.035, 0.1, 0x596070, 0, 1.02 + i * 0.1, 1.92, 0.015)), soft(0.7, 0.4, 2.6, DARK, 0, 0.75, 0.3, 0.1), soft(0.62, 0.62, 0.16, DARK, 0, 1.68, -0.98, 0.08, 0.12), soft(0.62, 0.16, 0.6, DARK, 0, 1.4, -0.68, 0.07), soft(0.3, 0.14, 0.4, DARK, 0, 0.72, -1.4, 0.05));
    both.forEach((s) => matte.push(rod([s * 0.62, 1.5, -1.12], [s * 0.6, 2.98, -1], 0.05, DARK), rod([s * 0.58, 1.6, 0.1], [s * 0.56, 2.98, 0], 0.045, DARK)));
    gloss.push(soft(1.5, 0.14, 1.5, color, 0, 3.06, -0.5, 0.07), soft(1.2, 0.05, 1.2, cap, 0, 3.14, -0.5, 0.02), ball(0.12, 0xff9d1f, 0.5, 3.2, -0.95, 10));
    glass.push(part(new THREE.PlaneGeometry(1.08, 1.25), 0xffffff, 0, 2.32, 0.06));
    matte.push(...driver(1.55, -0.62, cap, [1.92, -0.12]), ...steering(1.9, -0.1));
    w = [[-0.98, -0.68, 0.92, 0.52, 0xffcf33, false], [0.98, -0.68, 0.92, 0.52, 0xffcf33, false], [-0.78, 1.28, 0.54, 0.34, 0xffcf33, true], [0.78, 1.28, 0.54, 0.34, 0xffcf33, true]];
    tail = [0.8, -1.5];
  } else if (id === "quad") {
    gloss.push(side([[0.35, 0.85], [0.35, 1.3], [0.85, 1.36], [1.42, 1.1], [1.5, 0.82]], 0.6, color, 0, 0.14, 0.06), side([[-1.35, 0.95], [-1.4, 1.16], [-0.7, 1.12], [0.4, 1.12], [0.4, 0.8], [-0.8, 0.8]], 0.5, color, 0, 0.1), soft(0.18, 0.05, 0.8, cap, 0, 1.33, 0.75, 0.02, 0.16));
    both.forEach((s) => { gloss.push(arch(0.86, 0.5, 0.62, 5, 150, 0.52, color, s * 0.7, 0.07), arch(-0.88, 0.54, 0.66, 30, 178, 0.54, color, s * 0.7, 0.07), ...lamp(s * 0.17, 1.12, 1.5, 0.1), tube(0.07, 0.07, 0.05, 0xff3b30, s * 0.3, 1.06, -1.42, HALF, 0, 10));
      matte.push(rod([s * 0.35, 0.62, -0.45], [s * 0.35, 0.62, 0.5], 0.07, DARK), rod([s * 0.08, 1.42, 0.52], [s * 0.52, 1.62, 0.34], 0.045, DARK), rod([s * 0.42, 1.58, 0.36], [s * 0.58, 1.64, 0.32], 0.065, 0x0f1013), rod([s * 0.3, 0.72, 1.45], [s * 0.3, 1.02, 1.72], 0.04, CHROME), rod([s * 0.4, 1.27, -0.75], [s * 0.4, 1.27, -1.4], 0.03, CHROME)); });
    gloss.push(tube(0.09, 0.11, 0.7, CHROME, 0.4, 0.82, -1.2, HALF - 0.15, 0, 12), rod([-0.3, 1.02, 1.72], [0.3, 1.02, 1.72], 0.04, CHROME), ...plate(0.92, -1.45));
    matte.push(soft(0.5, 0.2, 1, 0x1a1c21, 0, 1.24, -0.35, 0.09), soft(0.5, 0.4, 0.8, 0x4a4f5a, 0, 0.66, 0, 0.1), ...[0, 1, 2].map((i) => rod([-0.4, 1.27, -0.8 - i * 0.28], [0.4, 1.27, -0.8 - i * 0.28], 0.025, CHROME)), ...driver(1.42, -0.35, cap, [1.62, 0.33], 0.46));
    w = [[-0.74, -0.88, 0.54, 0.46, color, false], [0.74, -0.88, 0.54, 0.46, color, false], [-0.72, 0.88, 0.5, 0.36, color, true], [0.72, 0.88, 0.5, 0.36, color, true]];
    tail = [0.8, -1.55];
  } else if (id === "sled") {
    // traîneau en bois : patins recourbés, chargement bâché, conducteur debout à l'arrière ; les chiens sont ajoutés plus bas
    const WOOD = 0xc98d4f, PALE = 0xe6b878;
    both.forEach((s) => {
      gloss.push(soft(0.12, 0.07, 2.5, color, s * 0.56, 0.05, -0.85, 0.03), rod([s * 0.56, 0.07, 0.35], [s * 0.53, 0.28, 0.72], 0.05, color), rod([s * 0.53, 0.28, 0.72], [s * 0.42, 0.62, 0.78], 0.05, color), rod([s * 0.42, 0.62, 0.78], [s * 0.5, 0.86, 0.3], 0.05, color));
      matte.push(rod([s * 0.5, 0.88, 0.3], [s * 0.5, 0.98, -0.9], 0.045, WOOD), rod([s * 0.5, 0.98, -0.9], [s * 0.42, 1.5, -1.2], 0.045, WOOD), ...[0.2, -0.35, -0.9].map((z) => rod([s * 0.56, 0.08, z], [s * 0.5, 0.92, z - 0.04], 0.04, WOOD)), soft(0.2, 0.05, 0.7, DARK, s * 0.4, 0.13, -1.6, 0.02));
    });
    matte.push(...[0, 1, 2, 3, 4].map((i) => soft(0.2, 0.05, 1.5, PALE, -0.42 + i * 0.21, 0.42, -0.25, 0.02)), rod([-0.42, 1.5, -1.2], [0.42, 1.5, -1.2], 0.05, WOOD), rod([-0.4, 0.62, 0.78], [0.4, 0.62, 0.78], 0.05, WOOD), ...[0.2, -0.9].map((z) => rod([-0.54, 0.38, z], [0.54, 0.38, z], 0.045, WOOD)));
    gloss.push(soft(0.86, 0.5, 1.12, color, 0, 0.7, -0.3, 0.2), soft(0.9, 0.07, 1.14, cap, 0, 0.72, -0.3, 0.03), ...[-0.62, 0.02].map((z) => soft(0.89, 0.53, 0.07, cap, 0, 0.7, z, 0.03)), ...lamp(0, 0.7, 0.86, 0.1));
    matte.push(tube(0.17, 0.17, 0.86, CREAM, 0, 1.08, -0.62, 0, HALF, 14), ...[-0.25, 0.25].map((x) => tube(0.18, 0.18, 0.06, 0x8a5a33, x, 1.08, -0.62, 0, HALF, 14)));
    matte.push(...driver(1.08, -1.6, cap, [1.52, -1.2], 0.3).slice(0, -2), ...both.flatMap((s) => [rod([s * 0.16, 1.05, -1.6], [s * 0.3, 0.62, -1.5], 0.14, 0x35548c), rod([s * 0.3, 0.62, -1.5], [s * 0.38, 0.3, -1.62], 0.12, 0x35548c), soft(0.2, 0.2, 0.36, 0x4a2f1e, s * 0.39, 0.23, -1.56, 0.07)]));
    w = []; tail = [0.55, -2]; dogs = true;
  } else if (id === "pickup") {
    // vieille camionnette décapotable : pare-brise, arceau, foin dans la benne
    gloss.push(side([[0.45, 0.55], [0.5, 1.22], [1.55, 1.16], [1.9, 0.98], [1.92, 0.55]], 1.5, color, 0, 0.2, 0.09), side([[-0.55, 0.55], [-0.55, 1.15], [0.55, 1.15], [0.55, 0.55]], 1.62, color, 0, 0.08), soft(1.6, 0.16, 1.5, color, 0, 0.72, -1.2, 0.05), soft(1.62, 0.5, 0.12, color, 0, 1.02, -1.92, 0.05), soft(0.16, 0.04, 1.2, cap, -0.2, 1.24, 1.05, 0.02, 0.05), soft(0.16, 0.04, 1.2, cap, 0.2, 1.24, 1.05, 0.02, 0.05));
    both.forEach((s) => { gloss.push(soft(0.12, 0.5, 1.42, color, s * 0.77, 1.02, -1.22, 0.05), soft(0.04, 0.08, 3.3, cap, s * 0.825, 0.93, -0.2, 0.02), arch(1.2, 0.48, 0.55, 5, 175, 0.3, color, s * 0.8, 0.08), arch(-1.2, 0.48, 0.55, 5, 175, 0.3, color, s * 0.84, 0.08), ...lamp(s * 0.55, 0.98, 1.96, 0.15), tube(0.08, 0.08, 0.05, 0xff3b30, s * 0.66, 1.1, -2, HALF, 0, 10));
      matte.push(rod([s * 0.7, 1.2, -0.48], [s * 0.6, 2.05, -0.5], 0.055, CHROME), rod([s * 0.66, 1.2, 0.62], [s * 0.6, 1.78, 0.38], 0.04, CHROME)); });
    matte.push(rod([-0.6, 2.05, -0.5], [0.6, 2.05, -0.5], 0.055, CHROME), rod([-0.6, 1.78, 0.38], [0.6, 1.78, 0.38], 0.04, CHROME), ...[-0.3, 0.3].map((x) => tube(0.12, 0.12, 0.1, LAMP, x, 2.16, -0.46, HALF, 0, 12)), soft(0.86, 0.3, 0.08, DARK, 0, 0.82, 1.97, 0.04), ...[-2, -1, 0, 1, 2].map((i) => soft(0.05, 0.26, 0.1, CHROME, i * 0.16, 0.82, 1.98, 0.02)), soft(1.3, 0.55, 0.14, 0x7a4a2b, 0, 1.3, -0.42, 0.06));
    gloss.push(soft(1.75, 0.18, 0.2, CHROME, 0, 0.55, 2, 0.08), soft(1.7, 0.16, 0.18, CHROME, 0, 0.6, -2, 0.07), ...plate(0.86, -2));
    matte.push(tube(0.52, 0.52, 1.25, 0xe9bf55, 0, 1.32, -1.25, 0, HALF, 18), ...[-0.35, 0.35].map((x) => tube(0.535, 0.535, 0.08, 0xc49431, x, 1.32, -1.25, 0, HALF, 18)), ...driver(1.05, -0.08, cap, [1.42, 0.36]), ...steering(1.42, 0.38));
    glass.push(part(new THREE.PlaneGeometry(1.2, 0.62), 0xffffff, 0, 1.49, 0.5, -0.39));
    w = [[-0.84, -1.2, 0.48, 0.32, CREAM, false], [0.84, -1.2, 0.48, 0.32, CREAM, false], [-0.8, 1.2, 0.48, 0.32, CREAM, true], [0.8, 1.2, 0.48, 0.32, CREAM, true]];
    tail = [0.55, -2.1];
  } else {
    gloss.push(side([[-1.75, 0.95], [-1.8, 1.9], [-1.45, 2.2], [0.3, 2.2], [0.35, 1], [-0.4, 0.85]], 1.45, color, 0, 0.18, 0.09), soft(1.49, 0.13, 1.9, cap, 0, 1.55, -0.72, 0.05), side([[-1.25, 2.1], [-1.4, 2.5], [0.05, 2.5], [-0.1, 2.1]], 1.2, DARK, 0, 0.06), side([[0.25, 1.15], [0.25, 1.6], [1.3, 1.6], [1.25, 1.15]], 1.15, color, 0, 0.1));
    matte.push(...Array.from({ length: 7 }, (_, i) => ball(0.2, 0xf0c558, -0.42 + (i % 4) * 0.28, 2.5, -0.95 + Math.floor(i / 4) * 0.4, 8)));
    both.forEach((s) => { matte.push(rod([s * 0.52, 1.6, 1.24], [s * 0.5, 3.05, 1.12], 0.04, DARK), rod([s * 0.52, 2.1, 0.22], [s * 0.5, 3.05, 0.3], 0.04, DARK)); gloss.push(...lamp(s * 0.36, 1.4, 1.35, 0.1), soft(0.08, 0.62, 1.05, color, s * 1.42, 0.62, 2.1, 0.04), tube(0.09, 0.09, 0.05, 0xff3b30, s * 0.55, 1.75, -1.86, HALF, 0, 10));
      matte.push(...[0, 1, 2].map((i) => soft(0.04, 0.05, 0.6, DARK, s * 0.745, 1.8 + i * 0.1, -1.2, 0.02))); });
    gloss.push(soft(1.3, 0.13, 1.25, color, 0, 3.1, 0.7, 0.06), ball(0.12, 0xff9d1f, 0.42, 3.22, 0.35, 10), ...plate(1.25, -1.86), side([[1.55, 0.35], [1.6, 0.95], [1.78, 0.95], [1.95, 0.3]], 2.8, color, 0, 0.05, 0.03));
    glass.push(part(new THREE.PlaneGeometry(0.98, 1.35), 0xffffff, 0, 2.32, 1.19, -0.08));
    matte.push(side([[1.1, 0.75], [1.1, 1.15], [1.65, 0.85], [1.65, 0.45]], 0.7, 0x596070, 0, 0.05), rod([-0.85, 2.15, 0], [-1, 2.75, -1.75], 0.13, 0xffcf33), ...driver(1.78, 0.62, cap, [2.12, 1.05]), ...steering(2.1, 1.06), soft(0.55, 0.6, 0.14, DARK, 0, 2, 0.3, 0.06));
    w = [[-0.95, 0.55, 0.8, 0.46, 0xffcf33, false], [0.95, 0.55, 0.8, 0.46, 0xffcf33, false], [-0.78, -1.3, 0.48, 0.32, 0xffcf33, true], [0.78, -1.3, 0.48, 0.32, 0xffcf33, true]];
    reel = [tube(0.06, 0.06, 2.72, CHROME, 0, 0, 0, 0, HALF), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2, y = Math.cos(a) * 0.46, z = Math.sin(a) * 0.46; return [rod([-1.3, y, z], [1.3, y, z], 0.045, 0xffcf33), ...[-1.25, 0, 1.25].map((x) => rod([x, 0, 0], [x, y, z], 0.025, CHROME))]; }).flat()];
    tail = [1.05, -1.95];
  }
  const group = new THREE.Group(), body = new THREE.Group();
  body.add(new THREE.Mesh(mergeGeometries(gloss), mats.gloss), new THREE.Mesh(mergeGeometries(matte), mats.matte));
  if (glass.length) body.add(new THREE.Mesh(mergeGeometries(glass), mats.glass));
  group.add(body);
  const drum = reel && new THREE.Mesh(mergeGeometries(reel), mats.matte);
  if (drum) { drum.position.set(0, 0.8, 2.2); body.add(drum); }
  const legs: Rig["legs"] = [], pack: THREE.Object3D[] = [];
  if (dogs) {
    // deux rangées de deux chiens, attelées au nez du traîneau : tout l'attelage pivote dans les virages
    const team = new THREE.Group(); team.position.z = 0.7; body.add(team); pack.push(team);
    const rope = 0x3a3f4a, FUR = [0x6d7684, 0x3b3f49, 0xb0713c, 0x8d96a5];
    team.add(new THREE.Mesh(mergeGeometries([rod([0, 0.6, 0.05], [0, 0.72, 1.95], 0.025, rope), ...[0.42, 1.68].flatMap((z) => both.map((s) => rod([0, 0.64 + z * 0.04, z - 0.35], [s * 0.4, 0.78, z - 0.12], 0.02, rope)))]), mats.matte));
    [0.42, 1.68].forEach((z, row) => {
      const line = new THREE.Group(); line.position.z = z; team.add(line); pack.push(line);
      line.add(new THREE.Mesh(mergeGeometries(both.flatMap((s, i) => husky(s * 0.42, 0, FUR[row * 2 + i], cap))), mats.matte));
      [[0.28, 1], [-0.32, -1]].forEach(([at, swing]) => {
        const mesh = new THREE.Mesh(mergeGeometries(both.flatMap((s, i) => [-0.12, 0.12].flatMap((x) => [rod([s * 0.42 + x, 0, 0], [s * 0.42 + x, -0.34, -0.04], 0.07, FUR[row * 2 + i]), rod([s * 0.42 + x, -0.32, -0.04], [s * 0.42 + x, -0.54, 0.02], 0.055, 0xf7f8fa), egg(0.075, 0.05, 0.1, 0xf7f8fa, s * 0.42 + x, -0.57, 0.05)]))), mats.matte);
        mesh.position.set(0, 0.63, at); line.add(mesh); legs.push({ mesh, swing, phase: row * 1.6 });
      });
    });
  }
  const front: THREE.Object3D[] = [], done = new Map<string, THREE.BufferGeometry>();
  const wheels = w.map(([x, z, r, width, hub, steers]) => {
    const key = `${r}/${width}`, pivot = new THREE.Group();
    if (!done.has(key)) { const p = wheelParts(r, width, hub, r > 0.7 ? 13 : 11); done.set(key, mergeGeometries([...p.matte, ...p.gloss])); }
    const mesh = new THREE.Mesh(done.get(key)!, mats.matte);
    pivot.position.set(x, r, z); pivot.add(mesh); group.add(pivot);
    if (steers) front.push(pivot);
    return { mesh, r };
  });
  const flames = [-0.28, 0.28].flatMap((x) => [[0xff7a1a, 0.24, 1.5], [0xffe56b, 0.13, 0.9]].map(([c, r, h]) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), new THREE.MeshBasicMaterial({ color: c }));
    f.rotation.x = -HALF; f.position.set(x, tail[0], tail[1] - h / 2); f.visible = false; body.add(f); return f;
  }));
  const sparks = both.map((x) => { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0x5bc8ff })); s.position.set(x, 0.25, (w.length ? Math.min(w[0][1], w[2][1]) : -1.2) - 0.7); s.visible = false; group.add(s); return s; });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.rotation.x = -HALF; shadow.scale.set(...SHADE[id], 1); shadow.position.y = 0.06; group.add(shadow);
  return { group, body, front, wheels, reel: drum, legs, pack, flames, sparks, shadow };
}

/** Photos des engins pour le menu, faites avec les vrais modèles 3D. */
export function portraits(ids: VehicleId[], color: Record<VehicleId, [number, number]>): Record<VehicleId, string> {
  const canvas = document.createElement("canvas"), gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(480, 360, false);
  const mats = materials(gl), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(21.5, 4 / 3, 0.1, 50), sun = new THREE.DirectionalLight(0xfff4dc, 2.6), out = {} as Record<VehicleId, string>;
  sun.position.set(3, 7, 6); scene.add(sun, new THREE.HemisphereLight(0xeaf4ff, 0x8a97b0, 1.5));
  for (const id of ids) {
    const rig = vehicle(id, ...color[id], mats), tall = id === "tractor" || id === "harvester";
    rig.front.forEach((f) => (f.rotation.y = id === "harvester" ? -0.3 : 0.35));
    gallop(rig, 0.9, 0.8, -0.6);
    scene.add(rig.group);
    camera.position.set(6.2, 4.1, 7.6).multiplyScalar(id === "harvester" ? 1.12 : tall ? 1.02 : id === "sled" ? 0.92 : 0.88); camera.lookAt(0, tall ? 1.45 : id === "sled" ? 1 : 1.15, id === "sled" ? 0.45 : 0.1);
    gl.render(scene, camera);
    out[id] = canvas.toDataURL("image/webp", 0.9);
    scene.remove(rig.group);
  }
  gl.dispose(); gl.forceContextLoss();
  return out;
}
