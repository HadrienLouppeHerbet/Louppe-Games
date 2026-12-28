/** La rue des animaux : matières dessinées (sols, murs, herbe), ombres de contact et décor de la ville. Rien ici ne gêne le passage : tout est hors des zones où l'on marche. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ball, box, part, texture, tube, type Part } from "@/components/kart/models";
import { rod, soft } from "@/components/kart/vehicles";
import { SITES, STREET } from "@/lib/animalerie/world";
import { note } from "./light";
import { egg, kitMesh, treeKit, weld, type Kit, type Mats } from "./models";

type Ctx = CanvasRenderingContext2D;
const hex = (c: number) => "#" + new THREE.Color(c).getHexString();
/** Couleur éclaircie (k > 0) ou assombrie (k < 0). */
export const tone = (c: string | number, k: number) => { const a = new THREE.Color(c); return "#" + a.lerp(new THREE.Color(k > 0 ? 0xffffff : 0x2a1c30), Math.abs(k)).getHexString(); };
const lambert = (map: THREE.Texture | null, color = 0xffffff) => new THREE.MeshLambertMaterial({ color, map });

/* --- matières (motifs qui se répètent) --- */
const blades = (c: Ctx, q: () => number, S: number, n: number, colors: string[]) => { c.lineCap = "round"; for (let i = 0; i < n; i++) { const x = q() * S, y = q() * S, h = 4 + q() * 7; c.strokeStyle = colors[i % colors.length]; c.lineWidth = 1.5 + q() * 1.5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, y - h * 0.6, x + (q() - 0.5) * 7, y - h); c.stroke(); } };
const GREEN = ["#6cb04a", "#7cc058", "#a5dc78", "#8fcf66"];
export const grass = () => texture(512, (c, q) => { c.fillStyle = "#88c962"; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 46; i++) { const x = q() * 512, y = q() * 512, r = 40 + q() * 70; for (const a of [0, 512]) for (const b of [0, 512]) { const g = c.createRadialGradient(x - a, y - b, 0, x - a, y - b, r), k = i % 2 ? "160,220,110" : "95,165,70"; g.addColorStop(0, `rgba(${k},.28)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(0, 0, 512, 512); } } blades(c, q, 512, 900, GREEN); });
const pavers = () => texture(512, (c, q) => { c.fillStyle = "#d8c9ac"; c.fillRect(0, 0, 512, 512); const T = ["#efe4cd", "#ece0c7", "#f2e8d4", "#eadcc2"]; for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const x = i * 256 - (j % 2) * 128, y = j * 128; if (x >= 512) continue; const t = T[Math.floor(q() * 4)]; c.fillStyle = tone(t, -0.07); c.beginPath(); c.roundRect(x + 3, y + 3, 250, 122, 12); c.fill(); c.fillStyle = t; c.beginPath(); c.roundRect(x + 3, y + 3, 250, 118, 12); c.fill(); if (x < 0) { c.fillStyle = t; c.beginPath(); c.roundRect(x + 515, y + 3, 250, 118, 12); c.fill(); } } for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? "#ffffff38" : "#8a704818"; c.fillRect(q() * 512, q() * 512, 3, 3); } });
const asphalt = () => texture(256, (c, q) => { c.fillStyle = "#5d6373"; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { c.fillStyle = ["#6d7484", "#525868", "#787f8f"][i % 3]; c.fillRect(q() * 256, q() * 256, 2, 2); } });
/** Parquet : lames décalées, veinées, avec un filet clair en haut de chaque lame. */
export const planks = (wood: string[]) => texture(512, (c, q) => { for (let j = 0; j < 8; j++) { let x = -q() * 200; while (x < 512) { const w = 150 + q() * 130, base = tone(wood[Math.floor(q() * wood.length)], (q() - 0.5) * 0.12); c.fillStyle = base; c.fillRect(x, j * 64, w, 64); c.strokeStyle = tone(base, -0.14); c.lineWidth = 1.5; for (let k = 0; k < 4; k++) { const y = j * 64 + 10 + q() * 46; c.beginPath(); c.moveTo(x + 6, y); c.bezierCurveTo(x + w * 0.3, y + 6 * (q() - 0.5), x + w * 0.6, y + 8 * (q() - 0.5), x + w - 6, y); c.stroke(); } c.fillStyle = "#4a2c1455"; c.fillRect(x, j * 64, 3, 64); x += w; } c.fillStyle = "#4a2c1455"; c.fillRect(0, j * 64, 512, 3); c.fillStyle = "#ffffff30"; c.fillRect(0, j * 64 + 3, 512, 3); } });
/** Carrelage : damier aux bords biseautés, avec un reflet. */
export const tiles = (t: [string, string]) => texture(256, (c) => { for (let i = 0; i < 4; i++) { const x = (i % 2) * 128, y = (i >> 1) * 128, k = t[(i % 2 ^ (i >> 1)) ? 0 : 1]; c.fillStyle = tone(k, -0.13); c.fillRect(x, y, 128, 128); c.fillStyle = tone(k, 0.6); c.beginPath(); c.roundRect(x + 2, y + 2, 124, 124, 8); c.fill(); const g = c.createLinearGradient(x, y, x + 128, y + 128); g.addColorStop(0, tone(k, 0.25)); g.addColorStop(0.5, k); g.addColorStop(1, tone(k, -0.05)); c.fillStyle = g; c.beginPath(); c.roundRect(x + 5, y + 5, 121, 121, 7); c.fill(); } });
/** Papier peint de 2 m sur 3 : rayures et pattes en haut, lambris en bas, assombri près du sol et du plafond. */
export const paper = (wall: number, band: number) => texture(512, (c) => {
  const w = hex(wall); c.fillStyle = w; c.fillRect(0, 0, 512, 512); c.fillStyle = tone(wall, 0.22); for (let i = 0; i < 4; i++) c.fillRect(i * 128, 0, 64, 340);
  const paw = (x: number, y: number) => { c.fillStyle = tone(wall, -0.13); c.beginPath(); c.ellipse(x, y + 5, 11, 9, 0, 0, 7); c.fill(); for (const [a, b] of [[-13, -6], [-5, -13], [5, -13], [13, -6]]) { c.beginPath(); c.arc(x + a, y + b, 4.4, 0, 7); c.fill(); } };
  for (let i = 0; i < 4; i++) { paw(i * 128 + 96, 90 + (i % 2) * 95); paw(i * 128 + 96, 280 - (i % 2) * 95 + (i % 2 ? 95 : 0)); }
  c.fillStyle = "#fffaf0"; c.fillRect(0, 330, 512, 182); c.fillStyle = hex(band); c.fillRect(0, 322, 512, 13); c.fillStyle = "#0000001c"; c.fillRect(0, 335, 512, 6);
  for (let i = 0; i < 4; i++) { c.fillStyle = "#d9cbb4"; c.beginPath(); c.roundRect(i * 128 + 14, 360, 100, 108, 8); c.fill(); c.fillStyle = "#fff6e6"; c.beginPath(); c.roundRect(i * 128 + 17, 364, 97, 104, 7); c.fill(); }
  c.fillStyle = hex(band); c.fillRect(0, 484, 512, 28); const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, "#3a204022"); g.addColorStop(0.2, "#3a204000"); g.addColorStop(0.75, "#3a204000"); g.addColorStop(1, "#3a204040"); c.fillStyle = g; c.fillRect(0, 0, 512, 512);
});
/** Bardage de bois de la maison de l'élevage. */
export const siding = (wall: number) => texture(256, (c, q) => { for (let i = 0; i < 6; i++) { const b = tone(wall, (q() - 0.5) * 0.14), y = i * 42.7; c.fillStyle = b; c.fillRect(0, y, 256, 43); c.fillStyle = "#ffffff2e"; c.fillRect(0, y, 256, 4); c.fillStyle = "#3a142033"; c.fillRect(0, y + 37, 256, 6); } });

/* --- ombres de contact : une tache douce sous chaque chose --- */
let soot: THREE.MeshBasicMaterial | null = null, disc: THREE.MeshBasicMaterial | null = null;
const smudge = (draw: (c: Ctx) => void) => { const t = texture(128, draw); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }); };
export function smudges() {
  soot = smudge((c) => { c.shadowColor = "#2b1630"; c.shadowBlur = 24; c.shadowOffsetX = 300; c.fillStyle = "#000"; c.globalAlpha = 0.62; c.fillRect(-276, 24, 80, 80); });
  disc = smudge((c) => { const g = c.createRadialGradient(64, 64, 6, 64, 64, 62); g.addColorStop(0, "#2b1630a0"); g.addColorStop(0.45, "#2b163060"); g.addColorStop(1, "#2b163000"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  return disc;
}
/** Pose l'ombre de contact d'un meuble, à la taille de ce qui touche le sol. */
export function ground(o: THREE.Object3D, y = 0.008) {
  const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return o;
  const w = b.max.x - b.min.x, d = b.max.z - b.min.z, k = 1.42, m = new THREE.Mesh(new THREE.PlaneGeometry(w * k + 0.25, d * k + 0.25), soot!);
  m.rotation.x = -Math.PI / 2; m.position.set((b.min.x + b.max.x) / 2 - o.position.x, y, (b.min.z + b.max.z) / 2 - o.position.z); m.renderOrder = -1; o.add(m); return o;
}

/** Réunit les objets fixes d'un groupe, matière par matière (et par carré de `cell` mètres) : bien moins de dessins à faire. */
export function fuse(o: THREE.Object3D, cell = 1e4, cast = true): THREE.Group {
  const out = new THREE.Group(), sets = new Map<string, { m: THREE.Mesh; list: THREE.BufferGeometry[] }>(), at = new THREE.Vector3(); o.updateMatrixWorld(true);
  o.traverse((x) => { const m = x as THREE.Mesh; if (!m.isMesh) return; at.setFromMatrixPosition(m.matrixWorld); const k = [(m.material as THREE.Material).uuid, m.castShadow, Math.floor(at.x / cell), Math.floor(at.z / cell)].join(), g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrixWorld); if (!sets.has(k)) sets.set(k, { m, list: [] }); sets.get(k)!.list.push(g); m.geometry.dispose(); });
  for (const { m, list } of sets.values()) { const x = new THREE.Mesh(weld(mergeGeometries(list)!), m.material); x.userData.own = m.userData.own; x.castShadow = cast && m.castShadow; x.receiveShadow = m.receiveShadow; x.renderOrder = m.renderOrder; out.add(x); for (const g of list) g.dispose(); }
  return out;
}

/* --- petites choses accrochées aux murs, à l'avant des vitrines --- */
/** Fenêtre de 1,7 × 1,3 m, posée contre un mur (face vers +z). */
export const windowKit = (frame: number): Kit => ({ glass: [], gloss: [box(1.5, 1.1, 0.04, 0x9fdcf7, 0, 0, 0.02), box(1.5, 0.36, 0.05, 0xcdf0ff, 0, 0.32, 0.02), part2(0.5, 0.18), part2(-0.35, -0.12)], matte: [...[-0.8, 0.8].map((x) => soft(0.14, 1.36, 0.14, frame, x, 0, 0.05, 0.03)), ...[-0.62, 0.62].map((y) => soft(1.74, 0.14, 0.14, frame, 0, y, 0.05, 0.03)), box(0.07, 1.2, 0.08, frame, 0, 0, 0.05), soft(1.96, 0.1, 0.3, 0xfffaf0, 0, -0.72, 0.1, 0.03), ...[-0.55, 0, 0.55].flatMap((x, i) => [egg(0.17, 0.13, 0.11, 0x5fae4b, x, -0.6, 0.17), ball(0.07, [0xff6f91, 0xffd23b, 0xffffff][i], x - 0.06, -0.52, 0.24, 7), ball(0.06, [0xffd23b, 0xffffff, 0xff6f91][i], x + 0.09, -0.55, 0.24, 7)])] });
const part2 = (x: number, y: number) => egg(0.26, 0.09, 0.02, 0xffffff, x, y + 0.1, 0.05);
/** Étagère murale avec pots, livres et cadre. */
export const ledgeKit = (c: number): Kit => ({ glass: [], gloss: [tube(0.13, 0.1, 0.22, c, -0.55, 0.16, 0.2, 0, 0, 12), ball(0.1, 0xffd23b, 0.62, 0.15, 0.2, 10)], matte: [soft(1.7, 0.09, 0.36, 0xc98d52, 0, 0, 0.18, 0.03), ...[-0.6, 0.6].map((x) => soft(0.08, 0.2, 0.24, 0xa86f3c, x, -0.12, 0.14, 0.02)), egg(0.16, 0.18, 0.13, 0x5fae4b, -0.55, 0.38, 0.2), egg(0.1, 0.13, 0.1, 0x86cf68, -0.46, 0.46, 0.22), ...[0x42a5f5, 0xffa726, 0xef5350, 0x66bb6a].map((k, i) => box(0.09, 0.32 - (i % 2) * 0.06, 0.22, k, -0.16 + i * 0.1, 0.2 - (i % 2) * 0.03, 0.18))] });
/** Jardinière fleurie de longueur `w`. */
export function planterKit(w: number, c: number): Kit {
  const n = Math.max(2, Math.round(w / 0.42)), at = (i: number) => -w / 2 + (w * (i + 0.5)) / n;
  return { glass: [], gloss: [soft(w, 0.36, 0.42, c, 0, 0.2, 0, 0.06), soft(w + 0.08, 0.08, 0.5, 0xfff7ea, 0, 0.38, 0, 0.03)], matte: Array.from({ length: n }, (_, i) => [egg(0.25, 0.19, 0.2, i % 2 ? 0x5fae4b : 0x74c05c, at(i), 0.5, 0), ball(0.085, [0xff6f91, 0xffd23b, 0xffffff, 0xb18bea][i % 4], at(i) - 0.08, 0.65, 0.08, 5), ball(0.075, [0xffffff, 0xff6f91, 0xffb03b][i % 3], at(i) + 0.1, 0.62, 0.12, 5)]).flat() };
}
/** Buis en boule dans un pot, de chaque côté des portes. */
export const topiaryKit = (c: number): Kit => ({ glass: [], gloss: [tube(0.32, 0.24, 0.46, c, 0, 0.23, 0, 0, 0, 16), tube(0.36, 0.36, 0.09, 0xfff7ea, 0, 0.46, 0, 0, 0, 16)], matte: [rod([0, 0.4, 0], [0, 1, 0], 0.05, 0x8a5a34), egg(0.36, 0.34, 0.36, 0x4f9f43, 0, 0.72, 0), egg(0.27, 0.26, 0.27, 0x67b855, 0, 1.2, 0), ball(0.06, 0xffffff, 0.2, 0.86, 0.25, 6), ball(0.06, 0xff8fb3, -0.16, 1.28, 0.2, 6), ball(0.06, 0xff8fb3, -0.24, 0.7, 0.26, 6)] });

/* --- la ville --- */
const lampKit = (): Kit => ({ glass: [], matte: [], glow: [tube(0.2, 0.13, 0.36, 0xfff0b0, 0, 2.96, 0, 0, 0, 8)], gloss: [tube(0.17, 0.22, 0.24, 0x2f4858, 0, 0.12, 0, 0, 0, 12), tube(0.05, 0.07, 2.7, 0x2f4858, 0, 1.45, 0, 0, 0, 10), tube(0.05, 0.27, 0.18, 0x2f4858, 0, 3.22, 0, 0, 0, 8), ball(0.06, 0xffd23b, 0, 3.34, 0, 8), tube(0.17, 0.12, 0.06, 0x2f4858, 0, 2.76, 0, 0, 0, 8)] });
const benchKit = (): Kit => ({ glass: [], gloss: [...[-0.7, 0.7].flatMap((x) => [rod([x, 0, 0.18], [x, 0.44, 0.14], 0.04, 0x2f4858), rod([x, 0, -0.2], [x, 0.9, -0.28], 0.04, 0x2f4858)])], matte: [...[-0.12, 0.06, 0.24].map((z) => soft(1.8, 0.07, 0.15, 0xd6985a, 0, 0.47, z, 0.03)), ...[0.66, 0.86].map((y) => soft(1.8, 0.15, 0.07, 0xd6985a, 0, y, -0.25, 0.03))] });
const binKit = (): Kit => ({ glass: [], matte: [], gloss: [tube(0.25, 0.21, 0.66, 0x3d9a6b, 0, 0.35, 0, 0, 0, 14), tube(0.28, 0.28, 0.08, 0x2f7a55, 0, 0.7, 0, 0, 0, 14), egg(0.25, 0.1, 0.25, 0x2f7a55, 0, 0.74, 0)] });
const hydrantKit = (): Kit => ({ glass: [], matte: [], gloss: [tube(0.2, 0.23, 0.1, 0xc62828, 0, 0.05, 0, 0, 0, 12), tube(0.14, 0.15, 0.5, 0xe53935, 0, 0.32, 0, 0, 0, 12), egg(0.17, 0.12, 0.17, 0xe53935, 0, 0.6, 0), ball(0.05, 0xffd23b, 0, 0.73, 0, 7), tube(0.07, 0.07, 0.42, 0xffd23b, 0, 0.4, 0, 0, Math.PI / 2, 10)] });
/** Maison de ville, façade vers +z. */
function houseKit(w: number, h: number, wall: number, roof: number, trim: number, n: number): Kit {
  const k: Kit = { matte: [box(w, h, 5, wall, 0, h / 2, -2.5), box(w + 0.1, 0.5, 5.1, 0xcdbfa8, 0, 0.25, -2.5), box(w + 0.16, 0.16, 5.16, 0xfffaf0, 0, h, -2.5)], gloss: [], glass: [] }, cols = Math.max(2, Math.round(w / 2.1));
  const rise = 1.5; for (const s of [-1, 1]) k.matte.push(box(w + 0.7, 0.2, 3.3, roof, 0, h + rise / 2 + 0.05, -2.5 + s * 1.42, s * 0.5)); k.matte.push(box(0.5, 1.2, 0.5, 0xb5654a, w * 0.28, h + 1.5, -3), box(0.62, 0.14, 0.62, 0xfffaf0, w * 0.28, h + 2.1, -3));
  for (let f = 0; f < Math.floor(h / 2.5); f++) for (let i = 0; i < cols; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / cols, y = 1.55 + f * 2.5;
    if (!f && i === n % cols) { k.gloss.push(box(1, 2, 0.1, trim, x, 1.2, 0.04), ball(0.06, 0xffd23b, x + 0.34, 1.15, 0.13, 7)); k.matte.push(box(1.24, 0.14, 0.2, 0xfffaf0, x, 2.26, 0.08), box(1.4, 0.16, 0.7, 0xd9ccb6, x, 0.08, 0.35)); continue; }
    k.gloss.push(box(0.86, 1.1, 0.06, 0xa9dff5, x, y, 0.03)); k.matte.push(box(1.06, 0.12, 0.14, 0xfffaf0, x, y + 0.6, 0.06), box(1.16, 0.12, 0.26, 0xfffaf0, x, y - 0.6, 0.1), box(0.06, 1.1, 0.09, 0xfffaf0, x, y, 0.05), ...[-0.62, 0.62].map((d) => box(0.3, 1.14, 0.08, trim, x + d, y, 0.05)), egg(0.42, 0.12, 0.12, 0x5fae4b, x, y - 0.47, 0.2), ...[-0.25, 0, 0.25].map((d, j) => ball(0.075, [0xff6f91, 0xffd23b, 0xffffff][(i + j + n) % 3], x + d, y - 0.38, 0.27, 6)));
  }
  return k;
}
const lawnAt = (x: number, z: number) => { // l'herbe libre : ni lieu, ni trottoir, ni route
  for (const s of Object.values(SITES)) if (x > s.x0 - 1 && x < s.edge[1] + 1 && z > s.n - 1 && z < s.s + 1) return false;
  return !(x > 28.2 && x < 43.6) && !(z > 8.6 && z < 31.6 && x < 32);
};

/** La rue, l'autre route en T, les maisons, les arbres et les fleurs. */
export function town(mats: Mats, flat: (w: number, d: number, x: number, z: number, y: number, m: THREE.Material) => THREE.Mesh) {
  const o = new THREE.Group(), still = new THREE.Group(), homes = new THREE.Group(), rep = (t: THREE.Texture, x: number, y: number) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
  const turf = grass(), stone = pavers(), road = asphalt(), white = note(lambert(null, 0xf6f3ea), { under: 2 });
  const walk = (w: number, d: number, x: number, z: number, y: number) => o.add(flat(w, d, x, z, y, note(lambert(rep(stone, w / 5.2, d / 5.2)), { relief: [7, 0.72, 0.95], key: "paves", soil: true, under: 4 }))), tar = (w: number, d: number, x: number, z: number, y: number) => o.add(flat(w, d, x, z, y, note(lambert(rep(road, w / 4, d / 4)), { relief: [5, 0.62, 0.92], key: "bitume", soil: true, under: 4 })));
  o.add(flat(260, 200, 30, 18, -0.06, note(lambert(rep(turf, 34, 26)), { relief: [6, 0.7, 0.95], key: "herbe", soil: true, under: 5 }))); walk(66, 9.4, -2, 13.7, -0.02); tar(66, 8.2, -2, 22.4, -0.03); walk(66, 4.6, -2, 28.8, -0.02);
  tar(8, 150, 35, 18, -0.028); walk(4, 150, 41, 18, -0.02); walk(2.2, 48.6, 29.9, -15.3, -0.021); walk(2.2, 62, 29.9, 57.4, -0.021);
  for (let i = 0; i < 11; i++) if (Math.abs(-34 + i * 6 - STREET.crossing) > 3.4) o.add(flat(2.6, 0.2, -34 + i * 6, 22.4, -0.01, white));
  for (let i = 0; i < 24; i++) if (Math.abs(-53 + i * 6 - STREET.gate) > 3.4) o.add(flat(0.2, 2.6, 35, -53 + i * 6, -0.01, white));
  for (let i = 0; i < 9; i++) o.add(flat(3.8, 0.52, STREET.crossing, 18.7 + i * 0.92, -0.008, white), flat(0.52, 3.8, 31.4 + i * 0.9, STREET.gate, -0.008, white));
  // bordures de trottoir, ouvertes aux passages piétons
  const kerb: Part[] = [], line = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2)), along = x0 !== x1; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, L = Math.hypot(x1 - x0, z1 - z0) / n - 0.04; kerb.push(box(along ? L : 0.26, 0.12, along ? 0.26 : L, i % 2 ? 0xd9d3c6 : 0xe6e0d3, x0 + (x1 - x0) * k, 0.03, z0 + (z1 - z0) * k)); } };
  const X = STREET.crossing, Z = STREET.gate; line(-35, 18.35, X - 2, 18.35); line(X + 2, 18.35, 31, 18.35); line(-35, 26.45, X - 2, 26.45); line(X + 2, 26.45, 31, 26.45);
  line(31, -39, 31, Z - 2); line(31, 26.6, 31, 80); line(39, -50, 39, Z - 2); line(39, Z + 2, 39, 80);
  const edge = kitMesh({ matte: kerb, gloss: [], glass: [] }, mats); edge.children[0].castShadow = false; o.add(edge);
  const put = (k: Kit, x: number, z: number, turn = 0, size = 1, into = still) => { const m = ground(kitMesh(k, mats), 0.012); m.position.set(x, 0, z); m.rotation.y = turn; m.scale.setScalar(size); into.add(m); };
  for (const [x, z] of [[-9, 17.95], [12.5, 17.95], [25, 17.95], [-9, 26.8], [21, 26.8], [30.6, 4], [30.6, -7], [30.6, 36], [39.45, 7], [39.45, 22], [39.45, 33], [39.45, -6]]) put(lampKit(), x, z);
  for (const [x, z, t] of [[-5.5, 17.95, Math.PI], [19, 17.95, Math.PI], [39.5, 27.5, -Math.PI / 2 + Math.PI]]) put(benchKit(), x, z, t);
  put(binKit(), -3.9, 17.95); put(binKit(), 20.7, 17.95); put(hydrantKit(), 28.4, 17.95); put(hydrantKit(), -7, 26.85);
  for (const [x, z] of [[10.4, 18], [3.4, 18], [22.8, 18]]) put(planterKit(1.5, 0x4f7f94), x, z);
  // arbres : trois sortes, avec un rond de terre au pied
  const trees = [[-14, -4], [-15, 3], [-13, 17.6], [0, 17.9], [15.6, 17.9], [-4, -11.7], [9, -12], [20, -11.6], [-6, 34], [-7, 42], [22, 34], [26, 39], [21, 46], [47, -3], [56, -4], [65, -3], [74, -4], [80, 6], [81, 18], [80, 30], [47, 41], [57, 42], [67, 41], [76, 40], [27, 54], [44, 50], [-13, 50], [2, 53], [12, 52]];
  const soil = lambert(null, 0x9a7148); trees.forEach(([x, z], i) => { put(treeKit(i % 3), x, z, x, 0.92 + ((Math.abs(x) * 7) & 3) * 0.12); const r = flat(1, 1, x, z, -0.004, soil); r.geometry.dispose(); r.geometry = new THREE.CircleGeometry(0.72, 20); o.add(r); });
  // maisons : au nord des boutiques, à l'ouest de la rue et derrière l'élevage
  const W = [0xf7c98b, 0xf3a6a0, 0xa9d3e8, 0xf6e2a6, 0xc9b6e4, 0xb5dcb0, 0xf5b98f], R = [0xb5523b, 0x5b6f8f, 0x8a4a5e, 0x3f7f74], C = [0x2f8f83, 0xc2553f, 0x3f6fb0, 0x8a5bb0]; let n = 0;
  const home = (x: number, z: number, turn: number, w = 6) => { put(houseKit(w, n % 3 === 1 ? 7.6 : 5.2, W[n % 7], R[n % 4], C[(n * 3 + 1) % 4], n), x, z, turn, 1, homes); n++; };
  for (let x = -26; x < 28; x += 7.4) home(x, -14.2, 0); for (let x = 46; x < 84; x += 7.4) home(x, -8, 0);
  for (const z of [-7, 1, 35, 43, 51]) home(-19.5, z, Math.PI / 2); for (let z = 6; z < 40; z += 8) home(85, z, -Math.PI / 2);
  o.add(fuse(still, 18), fuse(homes, 22, false));
  // herbes et fleurs éparpillées
  const tuft = new THREE.InstancedMesh(kitGeo([[0, 0.34, 0.02], [0.09, 0.27, -0.35], [-0.08, 0.25, 0.4]].map(([x, h, k], i) => part(new THREE.ConeGeometry(0.05, h, 3, 1, true), [0x6cb84c, 0x86cf60, 0x5aa540][i], x, h / 2, i * 0.02, 0, 0, k))), mats.matte, 420), bloom = new THREE.InstancedMesh(kitGeo([0, 1, 2, 3, 4].map((i) => ball(0.06, 0xffffff, Math.cos(i * 1.257) * 0.075, 0.2, Math.sin(i * 1.257) * 0.075, 4))), mats.matte, 260);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let a = 0, b = 0;
  while (a < 420 || b < 260) { const x = -17 + rnd() * 100, z = -13 + rnd() * 64; if (!lawnAt(x, z)) continue; M.compose(new THREE.Vector3(x, -0.05, z), Q.setFromAxisAngle(up, rnd() * 6), new THREE.Vector3().setScalar(0.8 + rnd() * 0.7)); if (a < 420) tuft.setMatrixAt(a++, M); if (b < 260 && rnd() < 0.6) { bloom.setColorAt(b, col.setHex([0xffffff, 0xffe066, 0xff9ec0, 0xc7a6ff][Math.floor(rnd() * 4)])); bloom.setMatrixAt(b++, M); } }
  tuft.frustumCulled = bloom.frustumCulled = false; o.add(tuft, bloom);
  o.traverse((x) => { x.matrixAutoUpdate = false; x.updateMatrix(); });
  return o;
}
function kitGeo(p: Part[]) { const g = kitMesh({ matte: p, gloss: [], glass: [] }, { matte: soot!, gloss: soot!, glass: soot! } as unknown as Mats); return (g.children[0] as THREE.Mesh).geometry; }

/** Sol du jardin de l'élevage, peint d'un seul tenant : bandes de tonte, allées sablées aux bords doux, fleurs. */
export function gardenFloor(x0: number, n: number, w: number, d: number, paths: [number, number, number, number][]) {
  const k = Math.min(56, 2048 / Math.max(w, d)), cv = document.createElement("canvas"), c = cv.getContext("2d")!; cv.width = Math.round(w * k); cv.height = Math.round(d * k);
  let seed = 11; const q = () => (seed = (seed * 16807) % 2147483647) / 2147483647, S = Math.max(cv.width, cv.height);
  for (let x = 0; x * 2.5 < w; x++) { c.fillStyle = x % 2 ? "#8fd068" : "#9bd973"; c.fillRect(x * 2.5 * k, 0, 2.5 * k + 1, cv.height); }
  blades(c, q, S, Math.round(w * d * 5), GREEN);
  const lay = (grow: number, color: string) => { c.fillStyle = color; c.beginPath(); for (const [x, z, pw, pd] of paths) c.roundRect((x - pw / 2 - grow - x0) * k, (z - pd / 2 - grow - n) * k, (pw + grow * 2) * k, (pd + grow * 2) * k, 0.7 * k); c.fill("nonzero"); };
  lay(0.14, "#5f9e4055"); lay(0.07, "#c9a56b"); lay(0, "#ecd3a0");
  c.save(); c.beginPath(); for (const [x, z, pw, pd] of paths) c.roundRect((x - pw / 2 - x0) * k, (z - pd / 2 - n) * k, pw * k, pd * k, 0.7 * k); c.clip(); for (let i = 0; i < w * d * 9; i++) { c.fillStyle = ["#d9b87c", "#f7e6bf", "#c7a267"][i % 3]; c.beginPath(); c.ellipse(q() * cv.width, q() * cv.height, 1.5 + q() * 2.5, 1.2 + q() * 1.6, q() * 3, 0, 7); c.fill(); } c.restore();
  const free = (x: number, z: number) => !paths.some(([a, b, pw, pd]) => Math.abs(x - a) < pw / 2 + 0.3 && Math.abs(z - b) < pd / 2 + 0.3);
  for (let i = 0; i < w * d * 0.3; i++) { const x = x0 + q() * w, z = n + q() * d; if (!free(x, z)) continue; const px = (x - x0) * k, pz = (z - n) * k; c.fillStyle = ["#ffffff", "#ffe066", "#ffa9c8"][i % 3]; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(px + Math.cos(j * 1.257) * 3.4, pz + Math.sin(j * 1.257) * 3, 2.3, 0, 7); c.fill(); } c.fillStyle = "#f2a52b"; c.beginPath(); c.arc(px, pz, 1.8, 0, 7); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return note(lambert(t), { under: 3 });
}

