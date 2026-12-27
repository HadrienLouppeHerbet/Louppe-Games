/**
 * Course des engins : le décor de l'école, d'après la visite filmée du bâtiment.
 * Dehors : l'allée au mur de pierre, le parking, le parc, la cour au grand logo. Dedans, 8 pièces à la suite : foyer, hall, couloir 3,
 * couloir lilas, classe, couloir vert (5 et 6), salle informatique, salon rouge au plafond de lierre.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Track } from "@/lib/kart/track";
import { ball, box, part, ribbon, texture, tube, type Part } from "./models";

const TEAL = 0x16a3ad, WHITE = 0xf4f4f0, DARK = 0x1d232b, RED = 0xc4202f, LILAC = 0xa795ab, GREEN = 0x5fae86, WOOD = 0xc98f4e, STONE = 0xd9b26c, CORTEN = 0x5e3429, SLATE = 0x4b5563, TILE = 0xb8694a;
const H = 8; // hauteur des plafonds
/** Contour du bâtiment (mètres). */
const HOUSE = { x0: -205, x1: -20, z0: -58, z1: 52 };

type Room = { from: number; to: number; low: number; high: number; floor: "wood" | "grey" | "pale"; depth: number; door: number };

// --- les objets : posés au sol, face vers +z

const chair = (seat: number, legs: number, x: number, z = 0): Part[] => [box(1, 0.12, 0.95, seat, x, 1, z), box(1, 0.9, 0.12, seat, x, 1.65, z - 0.45), ...[-0.4, 0.4].flatMap((a) => [-0.38, 0.38].map((b) => box(0.09, 1, 0.09, legs, x + a, 0.5, z + b)))];
const foosball = (): Part[] => [box(4, 0.8, 2.2, 0xdfe3e8, 0, 1.45, 0), box(3.6, 0.06, 1.8, 0x3f8f3a, 0, 1.87, 0), ...[-1.8, 1.8].flatMap((x) => [-0.9, 0.9].map((z) => box(0.28, 1.1, 0.28, DARK, x, 0.55, z))),
  ...[-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].flatMap((x, i) => [box(0.07, 0.07, 3.4, 0xb9c0c8, x, 2.1, 0), box(0.16, 0.16, 0.4, DARK, x, 2.1, i % 2 ? 1.8 : -1.8), ...[-0.5, 0, 0.5].map((z) => box(0.16, 0.42, 0.16, i % 2 ? 0x2458c9 : 0xe0332c, x, 2.02, z))])];
const vending = (): Part[] => [box(2.3, 4.6, 1.7, DARK, 0, 2.3, 0), box(1.5, 3, 0.06, 0x3a2a4a, -0.25, 2.9, 0.88), ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => box(0.24, 0.42, 0.06, [0xe0332c, 0xffc928, 0x34a853, 0xf4f4f0][(r + c) % 4], -0.8 + c * 0.36, 1.8 + r * 0.7, 0.92))), box(0.4, 0.8, 0.06, 0x9fdcff, 0.82, 2.9, 0.88), box(1.4, 0.35, 0.06, 0x6b7280, -0.25, 0.8, 0.88)];
const highTable = (): Part[] => [tube(1.2, 1.2, 0.12, 0xe2bd8a, 0, 2.3, 0, 0, 0, 14), tube(0.1, 0.1, 2.3, 0x9aa2ab, 0, 1.15, 0), tube(0.6, 0.6, 0.08, 0x9aa2ab, 0, 0.05, 0), ...[-1.7, 1.7].flatMap((x, i) => [box(0.85, 0.12, 0.8, i ? 0x8d8a92 : TEAL, x, 1.6, 0), box(0.12, 0.8, 0.8, i ? 0x8d8a92 : TEAL, x + Math.sign(x) * 0.4, 2, 0), ...[-0.32, 0.32].flatMap((a) => [-0.3, 0.3].map((b) => box(0.08, 1.6, 0.08, 0x5b626b, x + a, 0.8, b)))])];
/** Rangée de sièges en bois du hall. */
const seats = (): Part[] => [box(7.4, 0.14, 0.2, DARK, 0, 0.85, 0), ...[-2.6, 2.6].map((x) => box(0.2, 0.85, 0.9, DARK, x, 0.42, 0)), ...[-3, -1.5, 0, 1.5, 3].flatMap((x) => [box(1.2, 0.14, 1.1, WOOD, x, 1.05, 0.1), box(1.2, 1.2, 0.14, WOOD, x, 1.8, -0.5, -0.12)])];
const door = (color: number, porthole = false): Part[] => [box(3.6, 5.9, 0.12, 0xffffff, 0, 2.95, 0), box(3.1, 5.6, 0.2, color, 0, 2.8, 0.02), box(0.16, 0.5, 0.2, 0xd6dade, 1.2, 2.6, 0.16), ...(porthole ? [tube(0.85, 0.85, 0.1, 0xe7c68f, 0, 4, 0.14, Math.PI / 2, 0, 20), tube(0.65, 0.65, 0.12, 0x9fc7d6, 0, 4, 0.16, Math.PI / 2, 0, 20)] : [])];
/** Baie vitrée à cadre de couleur (turquoise dehors, verte au salon). */
const glass = (w: number, h: number, frame: number, pane = 0xbfe9f5, lift = 0): Part[] => { const cols = Math.max(2, Math.round(w / 2)), rows = Math.max(2, Math.round(h / 1.7)); return [box(w, h, 0.1, pane, 0, h / 2 + lift, 0), ...Array.from({ length: cols + 1 }, (_, k) => box(0.2, h, 0.26, frame, -w / 2 + (k * w) / cols, h / 2 + lift, 0)), ...Array.from({ length: rows + 1 }, (_, k) => box(w + 0.2, 0.2, 0.26, frame, 0, (k * h) / rows + lift, 0))]; };
const pupilDesk = (): Part[] => [box(2.6, 0.14, 1.4, 0xefe3c8, 0, 1.55, 0.2), ...[-1.1, 1.1].flatMap((x) => [-0.35, 0.75].map((z) => box(0.12, 1.5, 0.12, 0xf2b61e, x, 0.75, z))), ...chair(0xb9793f, 0x1f63b5, 0, -1)];
const board = (): Part[] => [box(8.2, 3.6, 0.14, 0xd6dade, 0, 3.7, 0), box(7.8, 3.2, 0.2, 0x202a2c, 0, 3.7, 0.02), box(7.8, 0.12, 0.4, 0xd6dade, 0, 1.95, 0.2)];
const computers = (): Part[] => [box(7.6, 0.14, 1.8, 0xe6ddd0, 0, 1.6, 0), ...[-3.5, 0, 3.5].map((x) => box(0.16, 1.6, 1.5, 0xf4f4f0, x, 0.8, 0)), ...[-2.5, 0, 2.5].flatMap((x, i) => [box(1.7, 1.05, 0.12, i % 2 ? 0xf4f4f0 : 0x23272e, x, 2.6, 0.1), box(1.5, 0.85, 0.06, [0x2f7fd6, 0x15181d, 0x27a08a][i], x, 2.63, 0.18), box(0.2, 0.5, 0.2, 0xd6dade, x, 1.9, 0), box(0.8, 0.05, 0.5, 0xd6dade, x, 1.7, 0.2), box(1.1, 0.05, 0.35, 0xf4f4f0, x, 1.7, 0.7)])];
/** Banquettes rouges à hauts dossiers du salon. */
const booth = (): Part[] => [...[-2.3, 2.3].flatMap((x) => { const s = Math.sign(x); return [box(0.35, 3.5, 2.7, RED, x + s * 0.65, 1.75, 0), box(1.5, 3.5, 0.3, 0xa81a28, x, 1.75, -1.3), box(1.4, 1, 2.4, 0x6a2350, x - s * 0.1, 0.55, 0), box(0.3, 1.1, 2.3, 0x7d2b60, x + s * 0.35, 1.7, 0)]; }), box(2.1, 0.14, 1.9, 0xffffff, 0, 1.55, 0), tube(0.14, 0.14, 1.5, 0xd6dade, 0, 0.75, 0)];
const coffee = (): Part[] => [box(2.8, 3.4, 1.6, 0x24262b, 0, 1.7, 0), box(2.4, 1.6, 0.06, 0x0d0f12, 0, 2.3, 0.82), box(2.4, 0.18, 0.1, 0x25e07c, 0, 0.6, 0.83)];
const extinguisher = (): Part[] => [tube(0.28, 0.28, 1.1, 0xe0202a, 0, 1.4, 0.35), tube(0.1, 0.16, 0.3, DARK, 0, 2.1, 0.35), box(0.75, 0.75, 0.06, 0xe0202a, 0, 4.4, 0.05), box(0.3, 0.45, 0.08, 0xffffff, 0, 4.4, 0.06)];
const posters = (): Part[] => [[-1.6, 4, 0x2f8fd6], [-0.4, 4.3, 0xffffff], [0.8, 3.9, 0x34a37a], [1.9, 4.3, 0xffc928], [-1, 2.8, 0xf4f4f0], [0.4, 2.7, 0xe05a8a]].map(([x, y, c]) => box(1, 1.3, 0.06, c, x, y, 0.04));
const radiator = (): Part[] => Array.from({ length: 7 }, (_, k) => box(0.26, 3.8, 0.22, 0xe9e6de, -1 + k * 0.33, 2.8, 0.1));
const bench = (): Part[] => [...[0, 0.35, 0.7].map((z) => box(4, 0.12, 0.28, 0x6b5a4c, 0, 1, z)), ...[1.4, 1.8].map((y) => box(4, 0.28, 0.12, 0x6b5a4c, 0, y, -0.2)), ...[-1.5, 1.5].map((x) => box(0.16, 1, 0.9, SLATE, x, 0.5, 0.3))];
const bush = (r: number): Part[] => [ball(r, 0x2f6b35, 0, r * 0.8, 0, 8), ball(r * 0.7, 0x3b7c3f, r * 0.3, r * 1.15, r * 0.2, 7)];
const car = (color: number): Part[] => [box(2.6, 1, 5.6, color, 0, 1, 0), box(2.3, 0.9, 3, DARK, 0, 1.9, -0.3), box(2.32, 0.12, 2.6, color, 0, 2.4, -0.3), ...[-1.25, 1.25].flatMap((x) => [-1.8, 1.8].map((z) => tube(0.55, 0.55, 0.35, 0x17191d, x, 0.55, z, 0, Math.PI / 2, 12))), ...[-0.85, 0.85].map((x) => box(0.5, 0.28, 0.08, 0xfff3c0, x, 1.15, 2.82))];
const lamp = (): Part[] => [tube(0.1, 0.14, 7, SLATE, 0, 3.5, 0), box(0.6, 0.25, 1.4, SLATE, 0, 7, 0.4)];
/** Grand arbre nu, l'hiver. */
const bare = (): Part[] => [tube(0.45, 0.75, 8, 0x6f6258, 0, 4, 0, 0, 0, 7), ...Array.from({ length: 14 }, (_, k) => { const a = k * 2.4, tilt = 0.5 + (k % 3) * 0.2, y = 5.5 + (k % 7) * 0.8, l = 5 - (k % 4) * 0.6; return part(new THREE.CylinderGeometry(0.05, 0.2, l, 4).translate(0, l / 2, 0), 0x7b6d62, 0, y, 0, Math.sin(a) * tilt, 0, Math.cos(a) * tilt); })];
const fir = (): Part[] => [tube(0.45, 0.6, 4, 0x6d4a30, 0, 2, 0, 0, 0, 7), ...[[3.4, 5, 5.5], [2.8, 4.6, 8.4], [1.9, 4, 11]].map(([r, h, y]) => part(new THREE.ConeGeometry(r, h, 9), 0x2c5a3a, 0, y, 0))];
/** Escalier métallique extérieur. */
const stairs = (): Part[] => [...Array.from({ length: 14 }, (_, k) => box(0.75, 0.1, 2.6, 0x7b8794, -4.8 + k * 0.72, 0.5 + k * 0.5, 0)), ...[-1.3, 1.3].flatMap((z) => [box(12, 0.16, 0.14, 0xaab4be, 0, 5.2, z, 0, 0.607), box(12, 0.35, 0.14, 0x7b8794, 0, 3.7, z, 0, 0.607)]), box(3.4, 0.2, 2.8, 0x7b8794, 6.6, 7.3, 0), ...[5.2, 8].map((x) => tube(0.14, 0.14, 7.3, SLATE, x, 3.65, 1.2))];
/** Toit à quatre pentes, posé sur un rectangle. */
function hip(w: number, d: number, h: number, y: number): THREE.BufferGeometry {
  const a = w / 2 + 0.8, b = d / 2 + 0.8, r = Math.max(0, a - b), s = Math.max(0, b - a);
  const A = [-a, y, b], B = [a, y, b], C = [a, y, -b], D = [-a, y, -b], P = [-r, y + h, s], Q = [r, y + h, s], R = [r, y + h, -s], T = [-r, y + h, -s];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([A, B, Q, A, Q, P, B, C, R, B, R, Q, C, D, T, C, T, R, D, A, P, D, P, T].flat(), 3));
  g.computeVertexNormals();
  return g;
}
const house = (w: number, h: number, d: number, wall = WHITE, roof = TILE): Part[] => [box(w, h, d, wall, 0, h / 2, 0), part(hip(w, d, Math.min(w, d) * 0.32, h), roof)];

/** Panneau écrit (dessiné, aucun fichier). */
function sign(w: number, h: number, back: string | null, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const cv = document.createElement("canvas"), k = 512 / Math.max(w, h); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const c = cv.getContext("2d")!; if (back) { c.fillStyle = back; c.fillRect(0, 0, cv.width, cv.height); }
  c.textAlign = "center"; c.textBaseline = "middle"; draw(c, cv.width, cv.height);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: !back, alphaTest: back ? 0 : 0.3 }));
}
const words = (lines: [string, number, number, string][]) => (c: CanvasRenderingContext2D, w: number, h: number) => { for (const [text, y, size, color] of lines) { c.fillStyle = color; c.font = `900 ${size * h}px "Arial Black", Arial, sans-serif`; c.fillText(text, w / 2, y * h, w * 0.96); } };
const logo = () => sign(16, 7.4, null, words([["MFR", 0.33, 0.55, "#d3982c"], ["CULTIVONS LES RÉUSSITES", 0.7, 0.13, "#d3982c"], ["Mortagne-au-Perche", 0.88, 0.1, "#3b4048"]]));

export function schoolDecor(t: Track): THREE.Object3D[] {
  const out: THREE.Object3D[] = [], n = t.samples.length, at = (a: number) => t.samples[((Math.round(a * n) % n) + n) % n];
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true }), leafy = new THREE.MeshLambertMaterial({ vertexColors: true }); leafy.userData.kind = "leaf";
  /** le toit et les murs ne font pas d'ombre : le soleil éclaire les couloirs */
  const open = (m: THREE.Mesh) => { m.userData.flat = true; return m; };
  const groups = new Map<string, Part[]>(); // un seul dessin par zone : ce qui est loin n'est pas dessiné
  const add = (zone: string, parts: Part[], x: number, z: number, ry: number, s = 1, y = 0) => {
    const g = mergeGeometries(parts); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s)));
    groups.set(zone, [...(groups.get(zone) ?? []), g]);
  };
  /** Place à côté de la piste, tourné vers elle (`turn` : pour tourner encore). */
  const spot = (a: number, side: number, turn = 0) => { const s = at(a); return { x: s.x - Math.cos(s.heading) * side, z: s.z + Math.sin(s.heading) * side, ry: s.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + turn }; };
  const put = (zone: string, parts: Part[], a: number, side: number, turn = 0, s = 1, y = 0) => { const p = spot(a, side, turn); add(zone, parts, p.x, p.z, p.ry, s, y); };
  const hang = (m: THREE.Object3D, a: number, side: number, y: number, turn = 0) => { const p = spot(a, side, turn); m.position.set(p.x, y, p.z); m.rotation.y = p.ry; out.push(m); };
  const far = (x: number, z: number) => Math.min(...t.samples.map((s) => Math.hypot(s.x - x, s.z - z)));

  // --- le bâtiment : entrée et sortie là où la piste traverse les façades
  const cross = (from: number, inside: boolean) => { let i = Math.round(from * n); while ((t.samples[i].z < HOUSE.z1 && t.samples[i].z > HOUSE.z0) !== inside) i++; return i; };
  const enter = cross(0.32, true), leave = cross(0.6, false), IN = enter / n, OUT = leave / n, wide = HOUSE.x1 - HOUSE.x0, deep = HOUSE.z1 - HOUSE.z0, mx = (HOUSE.x0 + HOUSE.x1) / 2, mz = (HOUSE.z0 + HOUSE.z1) / 2;
  const shell: Part[] = [box(0.5, 9, deep, WHITE, HOUSE.x0, 4.5, mz), box(0.5, 9, deep, WHITE, HOUSE.x1, 4.5, mz)];
  for (const [z, i, dir] of [[HOUSE.z1, enter, 1], [HOUSE.z0, leave, -1]]) {
    const x = t.samples[i].x, a = x - 8.6, b = x + 8.6;
    shell.push(box(a - HOUSE.x0, 9, 0.5, WHITE, (a + HOUSE.x0) / 2, 4.5, z), box(HOUSE.x1 - b, 9, 0.5, WHITE, (b + HOUSE.x1) / 2, 4.5, z), box(17.2, 2.6, 0.5, SLATE, x, 7.7, z), box(17.6, 0.5, 1, TEAL, x, 6.4, z), box(0.7, 6.4, 1, TEAL, a, 3.2, z), box(0.7, 6.4, 1, TEAL, b, 3.2, z));
    // grandes portes vitrées ouvertes, de chaque côté
    for (const [px, ry] of [[a - 2.6, 0.25], [b + 2.6, -0.25]]) add("facade" + dir, glass(4.6, 6, TEAL), px, z + dir * 0.9, dir > 0 ? ry : Math.PI - ry);
    for (let px = HOUSE.x0 + 9; px < HOUSE.x1 - 6; px += 13) if (Math.abs(px - x) > 17) add("facade" + dir, glass(7, 4.4, TEAL, 0x86b9cc, 1), px, z + dir * 0.35, dir > 0 ? 0 : Math.PI);
  }
  for (let z = HOUSE.z0 + 12; z < HOUSE.z1 - 6; z += 16) for (const [x, ry] of [[HOUSE.x1 + 0.35, Math.PI / 2], [HOUSE.x0 - 0.35, -Math.PI / 2]]) add("facades", glass(6, 4, TEAL, 0x86b9cc, 1.4), x, z, ry);
  // étage bardé de gris, comme sur la cour
  shell.push(box(26, 9, 16, 0x5a6473, mx + 20, 12, HOUSE.z0 + 9), box(26, 9, 16, 0x5a6473, mx - 60, 12, HOUSE.z1 - 9));
  out.push(open(new THREE.Mesh(mergeGeometries(shell), new THREE.MeshLambertMaterial({ vertexColors: true }))));
  add("toit", [part(hip(wide, deep, 13, 9), TILE), part(hip(27, 17, 4, 16.5), SLATE, 20, 0, HOUSE.z0 + 9 - mz), part(hip(27, 17, 4, 16.5), SLATE, -60, 0, HOUSE.z1 - 9 - mz)], mx, mz, 0);
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xb5aea4 })); slab.position.set(mx, 0.01, mz); out.push(open(slab));

  // --- les pièces
  const ROOMS: Record<string, Room> = {
    foyer: { from: IN, to: 0.41, low: 0x6fa09a, high: 0x86b3ab, floor: "wood", depth: 4.2, door: TEAL },
    hall: { from: 0.41, to: 0.455, low: 0xd9d4cf, high: WHITE, floor: "wood", depth: 3, door: TEAL },
    trois: { from: 0.455, to: 0.505, low: 0xbdb2bd, high: 0xefedea, floor: "wood", depth: 0.5, door: LILAC },
    lilas: { from: 0.505, to: 0.555, low: LILAC, high: 0xefedea, floor: "wood", depth: 0.6, door: LILAC },
    classe: { from: 0.555, to: 0.597, low: 0xe4e0da, high: WHITE, floor: "pale", depth: 4.2, door: LILAC },
    vert: { from: 0.597, to: 0.645, low: GREEN, high: 0xdfeee6, floor: "wood", depth: 0.5, door: GREEN },
    info: { from: 0.645, to: 0.69, low: 0xb9bcc0, high: 0xe6e6e4, floor: "grey", depth: 4.2, door: RED },
    salon: { from: 0.69, to: OUT, low: 0xeadfd6, high: 0xf6efe9, floor: "wood", depth: 4.2, door: RED },
  };
  const wood = texture(256, (c, r) => { for (let y = 0; y < 256; y += 32) for (let x = -64; x < 256; x += 128) { c.fillStyle = ["#c88f52", "#bd8347", "#d29b5e", "#c4894c"][Math.floor(r() * 4)]; c.fillRect(((y / 32) % 2) * 64 + x, y, 127, 31); } });
  wood.rotation = Math.PI / 2; wood.repeat.set(1, 3);
  const plain = (base: string, line: string) => { const x = texture(128, (c) => { c.fillStyle = base; c.fillRect(0, 0, 128, 128); c.strokeStyle = line; c.lineWidth = 2; c.strokeRect(0, 0, 128, 128); }); x.repeat.set(4, 2); return x; };
  const floors = { wood, grey: plain("#74777c", "#696c71"), pale: plain("#c9c0b4", "#b9b0a4") };
  const tiles = texture(256, (c) => { c.fillStyle = "#e7e7e3"; c.fillRect(0, 0, 256, 256); c.strokeStyle = "#c4c4c0"; c.lineWidth = 2; for (let k = 0; k <= 256; k += 32) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 256); c.moveTo(0, k); c.lineTo(256, k); c.stroke(); } c.fillStyle = "#ffffff"; for (const x of [66, 162]) { c.fillRect(x, 66, 28, 60); } });
  const waxed = Object.fromEntries(Object.entries(floors).map(([k, map]) => { const m = new THREE.MeshLambertMaterial({ map }); m.userData.wax = true; return [k, m]; }));
  const roofMat = new THREE.MeshBasicMaterial({ map: tiles, side: THREE.DoubleSide });
  for (const [name, r] of Object.entries(ROOMS)) {
    const i0 = Math.round(r.from * n), count = Math.round(r.to * n) - i0, edge = 6.8 + r.depth;
    out.push(ribbon(t, -edge, edge, 0.03, 4, waxed[r.floor], i0, count));
    out.push(ribbon(t, (s) => -s.road, (s) => s.road, 0.07, 4, waxed[r.floor], i0, count));
    out.push(ribbon(t, -edge, edge, H, 1, roofMat, i0, count));
    // murs : plinthe, bas de couleur, haut clair
    const pos: number[] = [], col: number[] = [], bands: [number, number, number][] = [[0, 0.35, 0xffffff], [0.35, 3.4, r.low], [3.4, 3.6, 0xffffff], [3.6, H, r.high]];
    for (const side of [-edge, edge]) for (let k = 0; k < count; k++) {
      const [a, b] = [t.samples[(i0 + k) % n], t.samples[(i0 + k + 1) % n]].map((s) => [s.x - Math.cos(s.heading) * side, s.z + Math.sin(s.heading) * side]);
      for (const [y0, y1, color] of bands) { const c = new THREE.Color(color).multiplyScalar(side < 0 ? 1 : 0.93).toArray(); for (const [q, y] of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]] as [number[], number][]) { pos.push(q[0], y, q[1]); col.push(...c); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    out.push(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    // passage d'une pièce à l'autre : cadre blanc et portes ouvertes de couleur
    if (r.from !== IN) {
      const s = at(r.from), jamb = [-1, 1].flatMap((k) => [box(5.2, H, 0.5, WHITE, k * 9.7, H / 2, 0), box(0.3, 6.3, 0.8, 0xffffff, k * 7.1, 3.15, 0), box(0.2, 6, 3.4, r.door, k * 7.05, 3, 1.9), box(0.26, 0.9, 3.42, 0xc3c8cc, k * 7.05, 2.4, 1.9)]);
      add(name, [...jamb, box(14.4, 1.8, 0.5, WHITE, 0, H - 0.9, 0), box(14.4, 0.3, 0.8, r.door, 0, 6.2, 0)], s.x, s.z, s.heading);
    }
  }

  // foyer : baby-foot, distributeurs, tables hautes, lampes vertes
  const F = (k: number) => IN + (0.41 - IN) * k;
  put("foyer", foosball(), F(0.42), 9, 0, 1.15); put("foyer", foosball(), F(0.75), -9, 0, 1.15);
  put("foyer", vending(), F(0.56), 10); put("foyer", vending(), F(0.6), 10);
  for (const [k, side] of [[0.5, -9], [0.62, -9], [0.72, 9], [0.86, 9]]) put("foyer", highTable(), F(k), side, 0.4);
  put("foyer", posters(), F(0.8), 10.85, 0, 1.1); put("foyer", posters(), F(0.56), -10.85, 0, 1.1);
  for (const k of [0.45, 0.6, 0.75, 0.9]) for (const side of [-5.5, 5.5]) put("foyer", [tube(0.03, 0.03, 1.2, DARK, 0, 7.4, 0), tube(0.25, 0.75, 0.7, TEAL, 0, 6.6, 0, 0, 0, 12), ball(0.28, 0xfff6cf, 0, 6.3, 0)], F(k), side);
  // hall : sièges en bois, baies turquoise, écran, porte framboise
  for (const a of [0.42, 0.432, 0.445]) { put("hall", seats(), a, 8.6); put("hall", glass(6.5, 5.6, TEAL, 0xd8f4fb), a, -9.7); }
  put("hall", seats(), 0.4265, -8.6); put("hall", seats(), 0.4385, -8.6); put("hall", door(0xc2185b), 0.451, 9.7);
  { const s = at(0.455); add("hall", [box(5, 1.5, 0.2, DARK, 0, 7.05, -0.4), box(4.7, 1.25, 0.1, 0x1c4fae, 0, 7.05, -0.52), ...[-1.5, 0, 1.5].map((x) => box(1.2, 0.8, 0.05, 0x7db7ff, x, 7.05, -0.58))], s.x, s.z, s.heading); }
  // couloirs : portes numérotées, extincteurs, affiches, radiateurs
  const number = (text: string, a: number, side: number) => hang(sign(1.5, 1.8, null, words([[text, 0.5, 0.9, "#ffffff"]])), a, side - Math.sign(side) * 0.2, 4.6);
  for (const [a, side, label] of [[0.465, -7.2, "3"], [0.4985, -7.2, "4"], [0.5165, 7.3, "1"], [0.529, -7.3, "2"], [0.541, 7.3, "3"]] as [number, number, string][]) { put("trois", door(LILAC), a, side); number(label, a, side); }
  for (const [a, side, label] of [[0.602, -7.2, "5"], [0.614, 7.2, "5"], [0.632, 7.2, "6"], [0.641, -7.2, "6"]] as [number, number, string][]) { put("vert", door(0x3f8f68), a, side); number(label, a, side); }
  put("vert", door(0xe2b877, true), 0.6265, -7.2);
  put("trois", door(RED), 0.549, -7.3); hang(sign(1.8, 1.4, null, words([["WC", 0.5, 0.75, "#ffffff"]])), 0.549, -7.1, 4.4);
  for (const [z, a, side] of [["trois", 0.51, -7.3], ["trois", 0.547, 7.3], ["vert", 0.608, 7.2]] as [string, number, number][]) put(z, extinguisher(), a, side);
  for (const [z, a, side] of [["trois", 0.523, 7.3], ["trois", 0.536, -7.3], ["trois", 0.478, 7.2], ["vert", 0.619, -7.2]] as [string, number, number][]) put(z, posters(), a, side);
  put("trois", radiator(), 0.5225, -7.3); put("trois", radiator(), 0.535, 7.3);
  { const s = at(0.507); add("trois", [-6.95, 6.95].map((x) => tube(0.3, 0.3, H, TEAL, x, H / 2, 2.4, 0, 0, 12)), s.x, s.z, s.heading); }
  hang(sign(4.6, 1.1, "#ffffff", words([["← Salles 1 et 2", 0.52, 0.6, "#3b4048"]])), 0.512, 7.3, 4.9);
  // salle de classe : tableaux noirs, tables jaunes, chaises bleues, baies
  for (const a of [0.566, 0.584]) put("classe", board(), a, 10.85);
  for (const a of [0.561, 0.5665, 0.572, 0.5775, 0.583, 0.5885]) { put("classe", pupilDesk(), a, -8.8, Math.PI); put("classe", pupilDesk(), a, 8.8, Math.PI); }
  for (const a of [0.564, 0.575, 0.586]) put("classe", glass(6.6, 5.4, TEAL, 0xd8f4fb), a, -10.9);
  // salle informatique : rangées d'écrans, tableau blanc, fenêtres turquoise
  for (const a of [0.651, 0.6585, 0.666, 0.6735, 0.681]) for (const side of [-8.8, 8.8]) put("info", computers(), a, side);
  for (const a of [0.654, 0.668, 0.682]) put("info", glass(5.4, 3.6, TEAL, 0x35c9d2, 3), a, 10.9);
  put("info", [box(8, 3.4, 0.14, 0xffffff, 0, 5, 0), box(8.3, 0.16, 0.2, 0xaab2ba, 0, 3.3, 0.05), box(8.3, 0.16, 0.2, 0xaab2ba, 0, 6.7, 0.05)], 0.667, -10.9);
  // salon : banquettes rouges et lierre au plafond
  const S = (k: number) => 0.69 + (OUT - 0.69) * k;
  for (const k of [0.14, 0.32, 0.5, 0.68]) for (const side of [-9, 9]) if (k !== 0.5 || side > 0) put("salon", booth(), S(k), side);
  put("salon", coffee(), S(0.5), -9.8); put("salon", glass(7, 5.8, 0x3f8f68, 0xe8fbff), S(0.24), 10.9); put("salon", glass(7, 5.8, 0x3f8f68, 0xe8fbff), S(0.42), 10.9);
  const leaves: Part[] = [], greens = [0x2f7d3a, 0x3f9247, 0x256b31, 0x55a653];
  for (let k = 0; k < 150; k++) { const s = at(S(0.03 + ((k * 0.618) % 1) * 0.88)), sd = (k % 2 ? 1 : -1) * (4.6 + ((k * 0.37) % 1) * 5.8); leaves.push(part(new THREE.IcosahedronGeometry(0.7 + ((k * 0.73) % 1) * 0.6, 0), greens[k % 4], s.x - Math.cos(s.heading) * sd, H - 0.35 - ((k * 0.29) % 1) * 0.9, s.z + Math.sin(s.heading) * sd, k, k * 2)); if (k % 9 === 0) leaves.push(ball(0.2, 0xfff3b0, s.x - Math.cos(s.heading) * sd, H - 1.9, s.z + Math.sin(s.heading) * sd, 6)); }
  groups.set("lierre", leaves);

  // --- dehors : l'allée au mur de pierre
  const wallRun = (zone: string, from: number, to: number, side: number, h: number, color: number, thick: number) => { for (let i = Math.round(from * n); i < Math.round(to * n); i++) { const s = at(i / n); add(zone, [box(thick, h, t.step + 0.25, new THREE.Color(color).multiplyScalar(0.93 + ((i * 0.37) % 1) * 0.12).getHex(), 0, h / 2, 0)], s.x - Math.cos(s.heading) * side, s.z + Math.sin(s.heading) * side, s.heading); } };
  for (const [a, b] of [[-0.03, 0.05], [0.064, 0.112]]) { wallRun("allee", a, b, -11.6, 3.8, STONE, 0.9); wallRun("allee", a, b, -8.9, 0.95, CORTEN, 0.3); }
  for (let k = -0.026; k < 0.108; k += 0.0075) if (k < 0.047 || k > 0.066) { put("allee", bush(0.75), k, -10.2, 0, 1, 0.5); put("allee", [box(5, 0.5, 2.3, 0x3f4650, 0, 0.4, 0)], k + 0.003, -10.2); }
  put("allee", [...Array.from({ length: 15 }, (_, k) => box(0.16, 3, 0.16, 0x4f86d9, -7 + k, 1.7, 0)), ...[0.5, 3].map((y) => box(15, 0.22, 0.22, 0x4f86d9, 0, y, 0))], 0.057, -9.2);
  for (const k of [-0.018, 0.022, 0.09]) put("allee", [box(34, 9, 9, 0x1f4a52, 0, 4.5, 0), part(hip(34, 9, 3.4, 9), 0x55483f), ...Array.from({ length: 8 }, (_, j) => box(1.5, 2.4, 0.2, 0xe8f3f6, -14 + j * 4, 6, 4.55))], k, -21);
  // à droite de l'allée : les annexes blanches et le garage turquoise
  put("allee", [...house(12, 6, 7), box(6.4, 4.6, 0.3, TEAL, 0, 2.3, 3.55)], 0.018, 13.6); put("allee", [...house(12, 6, 7), box(6.4, 4.6, 0.3, TEAL, 0, 2.3, 3.55)], -0.022, 13.6);
  for (const a of [0.045, 0.085]) put("allee", bench(), a, 11); for (const a of [0.035, 0.055, 0.075, 0.095]) put("allee", bush(1.1), a, 10);
  put("allee", stairs(), 0.105, 14.4, Math.PI); for (const a of [0, 0.07, 0.13]) put("allee", lamp(), a, 9.6);
  // parking et parc
  const colors = [0x20242b, 0x2b4a7d, 0xc9302c, 0xd6dade, 0x20242b, 0x6b7280];
  for (let k = 0; k < 6; k++) put("parking", car(colors[k]), 0.135 + k * 0.008, -13.5, 0.15); for (let k = 0; k < 4; k++) put("parking", car(colors[(k + 2) % 6]), 0.8 + k * 0.009, 12.5, 0.1);
  for (const a of [0.15, 0.19, 0.23, 0.28]) put("parc", lamp(), a, 10.5); for (const a of [0.205, 0.255]) put("parc", bench(), a, -10.5);
  for (let i = Math.round(0.125 * n); i < Math.round(0.335 * n); i += 2) for (const side of [-8.8, 8.8]) if (side > 0 || i > 0.19 * n) { const s = at(i / n); add("parc", [box(0.14, 1.2, 0.14, 0x9aa9bd, 0, 0.6, 0), box(0.12, 0.14, t.step * 2 + 0.2, 0x9aa9bd, 0, 1.15, 0), box(0.12, 0.1, t.step * 2 + 0.2, 0x9aa9bd, 0, 0.65, 0)], s.x - Math.cos(s.heading) * side, s.z + Math.sin(s.heading) * side, s.heading); }
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0, trees = 0; k < 900 && trees < 95; k++) { const x = 90 - rnd() * 400, z = -250 + rnd() * 480; if ((x > HOUSE.x0 - 12 && x < HOUSE.x1 + 12 && z > HOUSE.z0 - 12 && z < HOUSE.z1 + 12) || (x > 0 && x < 45 && z > -140 && z < 85) || (x > -90 && x < -30 && z > -140 && z < -100) || far(x, z) < 15) continue; add("bois" + Math.floor((x + 400) / 160) + Math.floor((z + 300) / 160), trees++ % 3 ? bare() : fir(), x, z, rnd() * 6, 0.8 + rnd() * 0.5); }
  for (const [x, z] of [[45, 120], [70, 60], [60, -150], [-150, 190], [-230, 150], [-250, 0], [-260, -110], [-190, -200], [-90, -210], [-20, -205]]) add("village" + (x > -100 ? 1 : 2), [...house(16, 7, 11, x % 20 ? 0xf0e6d2 : WHITE, 0x8d5a48), ...[-4, 4].map((q) => box(2, 2.4, 0.2, 0x7f95a3, q, 3.6, 5.6))], x, z, x + z);
  // la cour : grand mur blanc au logo, massifs, local gris
  const m = { x: -60, z: -121 };
  add("cour", [box(34, 10, 11, WHITE, 0, 5, 0), box(34.6, 0.4, 11.6, SLATE, 0, 10, 0), ...[-15.5, 15.5].map((x) => box(0.35, 10, 0.35, DARK, x, 5, 5.7))], m.x, m.z, 0);
  const front = logo(); front.position.set(m.x, 5.4, m.z + 5.75); out.push(front);
  const second = logo(); second.position.set(m.x, 5.4, m.z - 5.75); second.rotation.y = Math.PI; out.push(second);
  add("cour", [box(8, 5, 7, 0x5b6b82, 0, 2.5, 0), part(hip(8, 7, 2, 5), TILE), box(0.1, 4.2, 0.12, DARK, 0, 2.1, 3.55), box(0.8, 1.1, 0.3, 0xe0202a, 2.7, 3, 3.6)], m.x - 26, m.z + 1, 0);
  for (const a of [0.765, 0.79, 0.815, 0.905, 0.925, 0.945]) for (const [d, side] of [[0, -9.8], [0.004, -11], [0.008, -9.8]]) put("cour", bush(1.2), a + d, side);
  for (const a of [0.78, 0.86, 0.93]) put("cour", lamp(), a, 10); for (const a of [0.84, 0.95]) put("cour", bench(), a, 10.5);
  for (let i = Math.round(0.83 * n); i < Math.round(0.965 * n); i += 2) { const s = at(i / n); add("cour", [box(0.14, 1.2, 0.14, 0x9aa9bd, 0, 0.6, 0), box(0.12, 0.14, t.step * 2 + 0.2, 0x9aa9bd, 0, 1.15, 0)], s.x + Math.cos(s.heading) * 8.8 * -1, s.z + Math.sin(s.heading) * 8.8, s.heading); }
  // petits panneaux jaunes « sol mouillé » à côté des flaques
  for (const w of t.mud) { const side = Math.sign(w.side) * 5.9, s = at(w.at - 0.004); add("sol", [box(0.9, 1.6, 0.1, 0xffd21f, 0, 0.8, 0.25, -0.22), box(0.9, 1.6, 0.1, 0xffd21f, 0, 0.8, -0.25, 0.22), box(0.14, 0.6, 0.12, DARK, 0, 1, -0.36, 0.22)], s.x - Math.cos(s.heading) * side, s.z + Math.sin(s.heading) * side, s.heading); }

  for (const [zone, parts] of groups) { const m = new THREE.Mesh(mergeGeometries(parts), /^(bois|lierre)/.test(zone) ? leafy : paint); out.push(zone === "toit" || zone === "lierre" ? open(m) : m); }
  return out;
}
