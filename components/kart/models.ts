/** Course des engins de ferme : le décor en 3D, construit avec des formes simples (aucun fichier à charger). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { schoolDecor } from "./school";
import { ground as hill, type Sample, type Track, type TrackDef } from "@/lib/kart/track";
import type { Grade, Pool } from "./post";
import { makeSky, type SkyLook } from "./sky";
import { grain, meadow, mirror, painted, road, shared, soil, type Kind, type Surface } from "./surface";

export type Part = THREE.BufferGeometry;
/** Une forme peinte et placée ; les formes d'un même objet sont ensuite soudées (un seul dessin par objet : rapide). */
export function part(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Part {
  const geo = (g.index ? g.toNonIndexed() : g).clone();
  geo.deleteAttribute("uv");
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return geo;
}
export const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0, rz = 0) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, 0, rz);
export const tube = (r1: number, r2: number, h: number, color: number, x: number, y: number, z: number, rx = 0, rz = 0, seg = 10) => part(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y, z, rx, 0, rz);
export const ball = (r: number, color: number, x: number, y: number, z: number, seg = 7) => part(new THREE.SphereGeometry(r, seg, seg - 2), color, x, y, z);

// --- décor

/** Table d'élève avec sa chaise retournée dessus, comme en fin de journée. */
const DESK = [box(2.4, 0.14, 1.6, 0xe9d3a6, 0, 1.35, 0), ...[-1, 1].flatMap((x) => [-0.65, 0.65].map((z) => box(0.12, 1.3, 0.12, 0xf2b61e, x, 0.65, z))), box(1.1, 0.12, 1, 0xb9793f, 0, 1.5, 0), box(1.1, 0.8, 0.12, 0xb9793f, 0, 1.9, -0.55), ...[-0.45, 0.45].flatMap((x) => [-0.42, 0.42].map((z) => box(0.1, 1.2, 0.1, 0x1f63b5, x, 2.1, z)))];

/** Hasard toujours identique : le même décor pour tout le monde. */
function seeded(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function texture(size: number, draw: (c: CanvasRenderingContext2D, rnd: () => number) => void) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d")!, seeded(size));
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Bande posée le long du circuit, entre deux écarts au milieu de la route. */
type Edge = number | ((s: Sample) => number);
const off = (e: Edge, s: Sample) => (typeof e === "number" ? e : e(s));
export function ribbon(t: Track, from: Edge, to: Edge, lift: number, cols: number, mat: THREE.Material, start = 0, count = t.samples.length) {
  const n = t.samples.length, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let k = 0; k <= count; k++) {
    const s = t.samples[(start + k) % n];
    for (let c = 0; c <= cols; c++) {
      const a0 = off(from, s), side = a0 + ((off(to, s) - a0) * c) / cols, x = s.x - Math.cos(s.heading) * side, z = s.z + Math.sin(s.heading) * side;
      pos.push(x, hill(x, z) * t.relief + lift, z); uv.push(c / cols, (k * t.step) / 8);
      if (k < count && c < cols) { const a = k * (cols + 1) + c, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat); mesh.userData.flat = true;
  return mesh;
}

/** Ciel, soleil et étalonnage de chaque décor. */
const MOOD: Record<TrackDef["theme"], { sky: SkyLook; power: number; warm: number; grade: Grade }> = {
  farm: { sky: { top: 0x2f7fd0, low: 0xcfe6f2, sun: [0.72, 0.6, 0.42], glow: 0xffd9a0, clouds: 0.42, shade: 0x9db4cc }, power: 4.6, warm: 0xffe6bd, grade: { dark: [0.0, 0.006, 0.022], light: [0.03, 0.014, -0.02], contrast: 0.2, vivid: 0.16, mist: 0.6 } },
  forest: { sky: { top: 0x5aa0b0, low: 0xcfe3d2, sun: [-0.58, 0.55, 0.5], glow: 0xffe7a8, clouds: 0.5, shade: 0x93aaa8 }, power: 4.9, warm: 0xffe8b0, grade: { dark: [0.0, 0.016, 0.018], light: [0.028, 0.02, -0.03], contrast: 0.2, vivid: 0.12, mist: 1.15 } },
  school: { sky: { top: 0x4a8fd4, low: 0xd8e6f0, sun: [0.5, 0.8, 0.4], glow: 0xffedcf, clouds: 0.55, shade: 0xa4b4c6 }, power: 3.6, warm: 0xfff0d2, grade: { dark: [0.0, 0.004, 0.016], light: [0.016, 0.01, -0.006], contrast: 0.22, vivid: 0.14, mist: 0.5 } },
  snow: { sky: { top: 0x2a6fc0, low: 0xdce9f5, sun: [0.62, 0.45, -0.42], glow: 0xffd2a6, clouds: 0.36, shade: 0xa3b7d2 }, power: 3.3, warm: 0xffe3c2, grade: { dark: [-0.008, 0.008, 0.045], light: [0.018, 0.006, -0.008], contrast: 0.25, vivid: 0.16, mist: 0.45 } },
};

/** Couleurs de chaque décor : ciel, brume, lumière du sol, herbe (ou neige), piste, ornières, bordures, montagnes. */
const LOOK: Record<TrackDef["theme"], { sky: number; fog: number; near: number; light: number; grass: string[]; road: string[]; rut: string; curb: [string, string]; hills: number[]; mud: number; water: number }> = {
  farm: { sky: 0x8fd0f5, fog: 0xbfe4f7, near: 110, light: 0x6f8f45, grass: ["#7cb342", "#6da338", "#8bc34a", "#74ab3d", "#94cb55"], road: ["#b98a55", "#a97b48", "#c79a63", "#b08350", "#d2a771"], rut: "#94693c66", curb: ["#fff", "#d8403a"], hills: [0x86b6a0, 0x7aa8b4, 0x93bfa6], mud: 0x5a3818, water: 0x3fa7dd },
  forest: { sky: 0xa8d8d0, fog: 0xa9cfb9, near: 70, light: 0x4d6b3a, grass: ["#4f8a3c", "#437a33", "#5b9846", "#3d6f30", "#6aa552"], road: ["#8a6640", "#78563a", "#9a744b", "#6f5033", "#a58055"], rut: "#4f351f77", curb: ["#fff3d6", "#ef8a17"], hills: [0x4f8a6a, 0x5d967a, 0x467d63], mud: 0x3f2814, water: 0x3b93a8 },
  school: { sky: 0x9ec9ee, fog: 0xcfe2f0, near: 130, light: 0xb9b6ac, grass: ["#6f9e45", "#648f3d", "#7bab50", "#5c8638", "#86b45c"], road: ["#83868b", "#75787d", "#90939a", "#6b6e73", "#9b9ea4"], rut: "#5f626733", curb: ["#ffffff", "#19a7b0"], hills: [0x86a894, 0x7a9c9a, 0x93b39b], mud: 0x9fdcf2, water: 0x4f9fd0 },
  snow: { sky: 0x9cc9ee, fog: 0xdcebf7, near: 90, light: 0xcfdff2, grass: ["#eef5fb", "#e2edf7", "#f8fcff", "#d8e6f3", "#ffffff"], road: ["#bccddd", "#adc0d3", "#cbd9e6", "#b3c6d8", "#d8e4ee"], rut: "#8ea6bf66", curb: ["#ffd23b", "#d8403a"], hills: [0xe9f2fa, 0xcfdff0, 0xf6fbff], mud: 0x8fdcff, water: 0x4fb4e6 },
};

/** `fine` : dessins des sols deux fois plus précis (ordinateur). */
export function world(t: Track, gl: THREE.WebGLRenderer, fine: boolean) {
  const mood = MOOD[t.theme], common = shared(), sky = makeSky(gl, mood.sky, fine ? 1024 : 512), pools: Pool[] = [], size = fine ? 512 : 256;
  common.uGrain.value = grain(256);
  // chaque matière a deux versions : simple (appareil lent) et complète, rangée dans `hi`
  const kinds = new Map<Kind, THREE.Material>(), paint = (k: Kind) => { let m = kinds.get(k); if (!m) { m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: k !== "rock", flatShading: k === "rock" }); m.userData.hi = painted(common, k); kinds.set(k, m); } return m; };
  const weld = (parts: Part[], kind: Kind = "solid") => new THREE.Mesh(mergeGeometries(parts), paint(kind));
  const ground2 = (s: Surface, bump: number) => { const m = new THREE.MeshLambertMaterial({ map: s.map }); m.userData.hi = soil(common, s, bump); return m; };
  /** plan posé au mieux sur le sol, pour les reflets */
  const pool = (x: number, z: number, r: number, lift: number) => { const d = Math.min(6, r), h = (a: number, b: number) => hill(a, b) * t.relief, up = new THREE.Vector3((h(x - d, z) - h(x + d, z)) / (2 * d), 1, (h(x, z - d) - h(x, z + d)) / (2 * d)).normalize(); pools.push({ at: new THREE.Vector3(x, h(x, z) + lift, z), up, r }); };
  const look = LOOK[t.theme], ground = (x: number, z: number) => hill(x, z) * t.relief, snow = t.theme === "snow", forest = t.theme === "forest", school = t.theme === "school";
  const scene = new THREE.Scene(), rnd = seeded(7), spin: THREE.Object3D[] = [];
  scene.background = sky.cube; scene.environment = sky.env;
  scene.fog = new THREE.Fog(look.fog, look.near, 330);
  const hemi = new THREE.HemisphereLight(0xe8f6ff, look.light), sun = new THREE.DirectionalLight(mood.warm); scene.add(hemi, sun, sun.target);
  sun.position.copy(sky.sun).multiplyScalar(150); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 1.9;

  const xs = t.samples.map((s) => s.x), zs = t.samples.map((s) => s.z), x0 = Math.min(...xs) - 130, x1 = Math.max(...xs) + 130, z0 = Math.min(...zs) - 130, z1 = Math.max(...zs) + 130;
  const grass = meadow(size, t.theme, look.grass);
  for (const x of Object.values(grass)) x.repeat.set((x1 - x0) / 9, (z1 - z0) / 9);
  const land = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / 5), Math.round((z1 - z0) / 5));
  land.rotateX(-Math.PI / 2); land.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = land.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) - 0.12);
  land.computeVertexNormals();
  const field = new THREE.Mesh(land, ground2(grass, snow ? 0.8 : 1)); field.userData.flat = true; field.renderOrder = 2; scene.add(field); // dessinés en dernier : ce que les objets cachent n'est pas calculé

  scene.add(ribbon(t, (s) => -s.road, (s) => s.road, 0.05, 6, ground2(road(size, t.theme, look.road, look.rut), 1))); scene.children[scene.children.length - 1].renderOrder = 1;
  const edge = texture(64, (c) => { c.fillStyle = look.curb[0]; c.fillRect(0, 0, 64, 64); c.fillStyle = look.curb[1]; c.fillRect(0, 0, 64, 32); });
  edge.repeat.set(1, 2);
  const curb = new THREE.MeshLambertMaterial({ map: edge });
  scene.add(ribbon(t, (s) => -s.road - 0.7, (s) => -s.road, 0.09, 1, curb), ribbon(t, (s) => s.road, (s) => s.road + 0.7, 0.09, 1, curb));

  const n = t.samples.length;
  // flèches de turbo : la pointe en haut du dessin, donc dans le sens de la course
  const arrows = texture(128, (c) => { c.fillStyle = "#ff8a00"; c.fillRect(0, 0, 128, 128); c.fillStyle = "#ffe94d"; for (const y of [0, 64]) { c.beginPath(); c.moveTo(8, y + 52); c.lineTo(64, y + 12); c.lineTo(120, y + 52); c.lineTo(120, y + 34); c.lineTo(64, y); c.lineTo(8, y + 34); c.fill(); } });
  arrows.repeat.set(1, 1.4);
  for (const pad of t.pads) scene.add(ribbon(t, pad.side - 2, pad.side + 2, 0.13, 2, new THREE.MeshBasicMaterial({ map: arrows }), Math.round(pad.at * n) - 2 + n, 4));
  const check = texture(128, (c) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? "#fff" : "#16181d"; c.fillRect(i * 16, j * 16, 16, 16); } });
  check.repeat.set(2, 2);
  scene.add(ribbon(t, -t.road, t.road, 0.11, 6, new THREE.MeshBasicMaterial({ map: check }), n - 1, 2));
  const banner = check.clone(); banner.repeat.set(5, 0.5);
  const s0 = t.samples[0], arch = new THREE.Group(), flag = new THREE.Mesh(new THREE.BoxGeometry(t.road * 2 + 3, 1.7, 0.4), new THREE.MeshBasicMaterial({ map: banner }));
  flag.position.y = 7;
  arch.add(flag, weld([tube(0.35, 0.4, 8, 0xd8403a, -t.road - 1.3, 3.6, 0), tube(0.35, 0.4, 8, 0xd8403a, t.road + 1.3, 3.6, 0)]));
  arch.position.set(s0.x, ground(s0.x, s0.z), s0.z); arch.rotation.y = s0.heading; scene.add(arch);

  // place d'un point à côté du circuit, et distance d'un point quelconque à la route
  const beside = (i: number, side: number) => { const s = t.samples[(i + n) % n]; return new THREE.Vector3(s.x - Math.cos(s.heading) * side, 0, s.z + Math.sin(s.heading) * side); };
  const far = (x: number, z: number) => { let d = Infinity; for (let i = 0; i < n; i += 2) d = Math.min(d, (t.samples[i].x - x) ** 2 + (t.samples[i].z - z) ** 2); return Math.sqrt(d); };
  const many = (mesh: THREE.Mesh, spots: { x: number; z: number; ry?: number; s?: number }[], tiny = false) => {
    // rangés par carrés de 90 m : ce qui est hors de l'image (ou de l'ombre) n'est pas dessiné
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), cells = new Map<string, typeof spots>();
    for (const o of spots) { const k = Math.floor(o.x / 90) + "/" + Math.floor(o.z / 90), c = cells.get(k); if (c) c.push(o); else cells.set(k, [o]); }
    for (const list of cells.values()) {
      const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
      list.forEach((o, i) => inst.setMatrixAt(i, m.compose(new THREE.Vector3(o.x, ground(o.x, o.z), o.z), q.setFromAxisAngle(up, o.ry ?? 0), new THREE.Vector3().setScalar(o.s ?? 1))));
      if (tiny) inst.layers.set(1); scene.add(inst);
    }
  };
  // clôture tout du long, bottes de foin dans les virages
  const fence: { x: number; z: number; ry: number }[] = [], bales: { x: number; z: number; ry: number }[] = [];
  for (let i = 0; i < n; i += 2) for (const sign of [-1, 1]) {
    const s = t.samples[i], v = beside(i, sign * ((sign > 0 ? s.right : s.left) + 1.5));
    if (Math.abs(s.bend) > 0.03 && Math.sign(s.bend) === sign) { if (i % 4 === 0) bales.push({ x: v.x, z: v.z, ry: s.heading }); } else fence.push({ x: v.x, z: v.z, ry: s.heading });
  }
  if (!school) many(weld([box(0.22, 1.3, 0.22, 0x8a5a33, 0, 0.6, 0), box(0.1, 0.18, t.step * 2 + 0.3, 0xa9713f, 0, 0.55, 0), box(0.1, 0.18, t.step * 2 + 0.3, 0xa9713f, 0, 1, 0)]), fence);
  const hay = [tube(1.15, 1.15, 2.1, 0xe8bd52, 0, 1.1, 0, Math.PI / 2, 0, 16), tube(1.17, 1.17, 0.12, 0xc99a34, 0, 1.1, 0.6, Math.PI / 2, 0, 16), tube(1.17, 1.17, 0.12, 0xc99a34, 0, 1.1, -0.6, Math.PI / 2, 0, 16)];
  const logs = [[-0.45, 0.45], [0.45, 0.45], [0, 1.2]].flatMap(([x, y]) => [tube(0.45, 0.45, 3.2, 0x7a4f2c, x, y, 0, Math.PI / 2, 0, 10), tube(0.36, 0.36, 3.24, 0xd9ab73, x, y, 0, Math.PI / 2, 0, 10)]);
  if (!school) many(weld(snow ? [ball(1.25, 0xf7fbff, 0, 0.8, 0, 10), ball(0.8, 0xe6f0f9, 0.2, 0.6, 1.4, 9), ball(0.7, 0xf0f6fc, -0.1, 0.5, -1.4, 9)] : forest ? logs : hay, snow ? "snow" : "solid"), bales);
  // sur la piste : bottes de foin, boue, tremplins et ruisseaux
  const on = (o: { at: number; side: number }) => { const i = Math.round(o.at * n) % n, v = beside(i, o.side); return { x: v.x, z: v.z, ry: t.samples[i].heading }; };
  const snowman = [ball(1.1, 0xffffff, 0, 0.9, 0, 14), ball(0.78, 0xf4f9fe, 0, 2.25, 0, 14), ball(0.55, 0xffffff, 0, 3.2, 0, 14), part(new THREE.ConeGeometry(0.11, 0.6, 8), 0xff8a1f, 0, 3.2, -0.75, -Math.PI / 2), tube(0.62, 0.62, 0.2, 0xd8403a, 0, 2.78, 0, 0, 0, 14), tube(0.6, 0.6, 0.08, 0x23262e, 0, 3.62, 0, 0, 0, 14), tube(0.38, 0.38, 0.55, 0x23262e, 0, 3.92, 0, 0, 0, 14), ...[-0.2, 0.2].map((x) => ball(0.08, 0x23262e, x, 3.35, -0.5, 7)), ...[2, 2.4].map((y) => ball(0.09, 0x23262e, 0, y, -0.76, 7))];
  const stump = [tube(1, 1.35, 1.5, 0x7a4f2c, 0, 0.75, 0, 0, 0, 12), tube(0.95, 0.95, 0.08, 0xe3bb85, 0, 1.52, 0, 0, 0, 12), tube(0.55, 0.55, 0.09, 0xc4935a, 0, 1.53, 0, 0, 0, 12), tube(0.45, 0.45, 0.1, 0xe3bb85, 0, 1.535, 0, 0, 0, 12), ...[0, 2.1, 4.2].map((a) => box(0.5, 0.4, 0.5, 0x6b4425, Math.sin(a) * 1.3, 0.2, Math.cos(a) * 1.3)), box(1.1, 0.5, 0.06, 0xd8403a, 0, 0.9, -1.2), box(0.35, 0.5, 0.07, 0xffffff, 0, 0.9, -1.21)];
  many(weld(snow ? snowman : school ? DESK : forest ? stump : [tube(1.15, 1.15, 2, 0xf0c558, 0, 1.12, 0, 0, Math.PI / 2, 18), ...[-0.55, 0.55].map((x) => tube(1.18, 1.18, 0.14, 0xd8403a, x, 1.12, 0, 0, Math.PI / 2, 18))], snow ? "snow" : "solid"), t.bales.map(on));
  const wet = snow || school, wetMud = mirror(common, new THREE.MeshStandardMaterial({ color: look.mud, roughness: wet ? 0.08 : 0.22, metalness: 0.05 }), wet ? 0.25 : 0.9, wet ? 0.3 : 0.14);
  for (const m of t.mud) {
    const blob = new THREE.Shape(); for (let k = 0; k <= 22; k++) { const a = (k / 22) * Math.PI * 2, r = 2.7 + Math.sin(a * 3 + m.at * 90) * 0.35 + Math.sin(a * 5) * 0.2; blob[k ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ShapeGeometry(blob); g.rotateX(-Math.PI / 2); const o = on(m); g.translate(o.x, 0, o.z);
    const q = g.attributes.position; for (let k = 0; k < q.count; k++) q.setY(k, ground(q.getX(k), q.getZ(k)) + 0.14);
    g.computeVertexNormals(); const puddle = new THREE.Mesh(g, wetMud); puddle.userData.flat = true; scene.add(puddle); if (!school) pool(o.x, o.z, 4, 0.14);
  }
  const wood = texture(128, (c, r) => { for (let i = 0; i < 8; i++) { c.fillStyle = ["#c08a4e", "#ad7740", "#cc9a5c"][Math.floor(r() * 3)]; c.fillRect(0, i * 16, 128, 15); c.fillStyle = "#6d4526"; c.fillRect(0, i * 16 + 15, 128, 1); } c.fillStyle = "#ffd93b"; for (const x of [16, 80]) { c.beginPath(); c.moveTo(x, 30); c.lineTo(x + 16, 100); c.lineTo(x + 32, 30); c.fill(); } });
  const river = mirror(common, new THREE.MeshStandardMaterial({ color: look.water, roughness: 0.1, metalness: 0.05 }), 1.1, 0.16, 1);
  for (const j of t.jumps) {
    const i = Math.round(j.at * n), long = Math.round(j.water / t.step);
    const ramp = ribbon(t, (s) => -s.road, (s) => s.road, 0.1, 2, new THREE.MeshLambertMaterial({ map: wood, side: THREE.DoubleSide }), i - 2, 2), y = ramp.geometry.attributes.position;
    for (let k = 0; k < y.count; k++) y.setY(k, y.getY(k) + Math.floor(k / 3) * 0.55); // monte de 1,1 m en 4 m
    ramp.geometry.computeVertexNormals();
    const s = t.samples[i % n], front = new THREE.Mesh(new THREE.BoxGeometry(s.road * 2, 1.1, 0.2), new THREE.MeshLambertMaterial({ color: 0x7a4f2c }));
    front.position.set(s.x, ground(s.x, s.z) + 0.6, s.z); front.rotation.y = s.heading;
    scene.add(ramp, front, ribbon(t, (o) => -o.left - 8, (o) => o.right + 8, 0.16, 10, river, i + 1, long));
    const mid = t.samples[(i + 1 + Math.round(long / 2)) % n]; if (!school) pool(mid.x, mid.z, 26, 0.16);
  }
  // école : tout est plat, un seul miroir pour les sols cirés, les flaques et les bassins
  if (school) { for (const o of schoolDecor(t)) scene.add(o); pools.push({ at: new THREE.Vector3(0, 0.08, 0), up: new THREE.Vector3(0, 1, 0), r: 1e5 }); }
  // arbres, tournesols, bâtiments
  const spots = (count: number, near: number, max = Infinity) => { const out: { x: number; z: number; ry: number; s: number }[] = []; for (let k = 0; k < count * 12 && out.length < count; k++) { const x = x0 + 20 + rnd() * (x1 - x0 - 40), z = z0 + 20 + rnd() * (z1 - z0 - 40), d = far(x, z); if (d > near && d < max) out.push({ x, z, ry: rnd() * 6, s: 0.8 + rnd() * 0.7 }); } return out; };
  const round = [tube(0.35, 0.5, 2.4, 0x7a4f2c, 0, 1.2, 0, 0, 0, 6), ball(2.1, 0x4f9a3a, 0, 3.7, 0), ball(1.5, 0x5fae45, 1, 4.6, 0.4), ball(1.4, 0x468c33, -1, 4.4, -0.5)];
  const cone = (r: number, h: number, color: number, y: number) => part(new THREE.ConeGeometry(r, h, 9), color, 0, y, 0);
  const pine = [tube(0.3, 0.4, 1.6, 0x6d4526, 0, 0.8, 0, 0, 0, 6), cone(2, 3.4, 0x2f7a46, 3), cone(1.5, 3, 0x378a50, 4.7)];
  const tall = [tube(0.35, 0.5, 2.4, 0x5d3b22, 0, 1.2, 0, 0, 0, 6), cone(2.6, 4, 0x1f5c38, 3.8), cone(2, 3.6, 0x27693f, 6), cone(1.4, 3.2, 0x2f7a46, 8)];
  const white = [tube(0.3, 0.4, 1.6, 0x6d4526, 0, 0.8, 0, 0, 0, 6), cone(2.1, 3.2, 0x2d6b52, 2.9), cone(1.45, 1.7, 0xf6fbff, 3.75), cone(1.6, 2.8, 0x357a5e, 4.8), cone(1.1, 1.7, 0xffffff, 5.5)];
  const small = snow ? [ball(1, 0xa9b9c9, 0, 0.3, 0, 7), ball(0.85, 0xffffff, 0, 0.75, 0, 7)]
    : forest ? [tube(0.13, 0.18, 0.7, 0xfff4dd, 0, 0.35, 0, 0, 0, 6), part(new THREE.SphereGeometry(0.5, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xe0392b, 0, 0.6, 0), ball(0.1, 0xffffff, 0.2, 0.98, 0.15, 5), ball(0.1, 0xffffff, -0.22, 0.95, 0.1, 5), ball(0.1, 0xffffff, 0, 0.98, -0.25, 5)]
    : [tube(0.06, 0.07, 1.6, 0x4c8a35, 0, 0.8, 0, 0, 0, 3), tube(0.42, 0.42, 0.08, 0xffc928, 0, 1.65, 0.1, 1.2, 0, 7), tube(0.2, 0.2, 0.12, 0x6a4020, 0, 1.66, 0.14, 1.2, 0, 5)];
  if (school) { /* tout est dans school.ts */ } else if (snow) many(weld(white, "leaf"), spots(330, 22)); else if (forest) { many(weld(tall, "leaf"), spots(520, 16)); many(weld(round, "leaf"), spots(130, 18)); } else { many(weld(round, "leaf"), spots(230, 25)); many(weld(pine, "leaf"), spots(110, 25)); }
  if (!school) many(weld(small, snow ? "snow" : forest ? "cloth" : "leaf"), forest ? spots(260, 13, 24) : snow ? spots(120, 15, 40) : spots(420, 24, 34), true);
  const place = (o: THREE.Object3D, i: number, side: number, turn = 0) => { const v = beside(Math.round(i * n), side); if (far(v.x, v.z) < (t.theme === "farm" ? 26 : 21)) return; o.position.set(v.x, ground(v.x, v.z), v.z); o.rotation.y = t.samples[Math.round(i * n) % n].heading + turn; scene.add(o); };
  const barn = () => weld([box(11, 6, 15, 0xb7352d, 0, 3, 0), box(8, 0.35, 16, 0x5b4a42, -2.9, 7.7, 0, 0, 0.62), box(8, 0.35, 16, 0x5b4a42, 2.9, 7.7, 0, 0, -0.62), part(new THREE.CylinderGeometry(3.8, 5.6, 3.6, 4), 0xb7352d, 0, 7.4, 0, 0, Math.PI / 4), box(4, 4.2, 0.2, 0xffffff, 0, 2.1, 7.55), box(3.5, 3.8, 0.24, 0x8e2720, 0, 2, 7.58), box(0.3, 4.6, 0.26, 0xffffff, 0, 2.1, 7.62, 0, 0.72), box(0.3, 4.6, 0.26, 0xffffff, 0, 2.1, 7.62, 0, -0.72)]);
  const silo = () => weld([tube(2.4, 2.4, 11, 0xcfd6dd, 0, 5.5, 0, 0, 0, 16), ball(2.4, 0x8d99a5, 0, 11, 0, 14), tube(2.46, 2.46, 0.25, 0x8d99a5, 0, 4, 0, 0, 0, 16), tube(2.46, 2.46, 0.25, 0x8d99a5, 0, 8, 0, 0, 0, 16)]);
  // cabane en rondins (forêt) ou chalet enneigé (montagne)
  const cabin = (roof: number, wall: number) => weld([...Array.from({ length: 6 }, (_, k) => tube(0.45, 0.45, 9, k % 2 ? wall : wall - 0x0a0805, 0, 0.45 + k * 0.8, 3.6, 0, Math.PI / 2, 8)), ...Array.from({ length: 6 }, (_, k) => tube(0.45, 0.45, 9, k % 2 ? wall : wall - 0x0a0805, 0, 0.45 + k * 0.8, -3.6, 0, Math.PI / 2, 8)), box(8.4, 4.8, 7.2, wall, 0, 2.4, 0), part(new THREE.CylinderGeometry(3.4, 5.6, 0.01, 4), wall, 0, 4.8, 0, 0, Math.PI / 4), box(10, 0.6, 5.6, roof, 0, 6.2, 2.3, 0.62), box(10, 0.6, 5.6, roof, 0, 6.2, -2.3, -0.62), box(0.2, 2.6, 5.2, wall, 4.1, 5.8, 0), box(0.2, 2.6, 5.2, wall, -4.1, 5.8, 0), box(1.1, 3, 1.1, 0x8d8d93, 2.6, 7.6, -1.6), box(1.7, 3, 0.2, 0x5b3a1c, 0, 1.6, 4.1), ...[-2.7, 2.7].map((x) => box(1.5, 1.4, 0.2, 0xffe08a, x, 2.6, 4.1))]);
  if (t.theme === "farm") {
    place(barn(), 0.04, 34, Math.PI / 2); place(silo(), 0.065, 30); place(silo(), 0.075, 33); place(barn(), 0.22, 34, Math.PI / 2); place(barn(), 0.47, -34, -Math.PI / 2); place(barn(), 0.71, 38, Math.PI / 2); place(silo(), 0.73, 34); place(barn(), 0.02, -45, -Math.PI / 2);
  } else if (!school) for (let k = 0; k < 9; k++) place(snow ? cabin(0xf8fcff, 0x8a5732) : cabin(0x4d6b3a, 0x7b5230), k / 9 + 0.02, k % 2 ? 27 : -27, k % 2 ? Math.PI / 2 : -Math.PI / 2);
  if (t.theme === "farm") for (const [i, side] of [[0.13, 36], [0.55, -38], [0.62, 36], [0.89, -34], [0.42, -36]]) {
    const mill = new THREE.Group(), sails = weld([ball(0.6, 0x6d4526, 0, 0, 0), ...[0, 1, 2, 3].flatMap((k) => { const a = (k * Math.PI) / 2; return [part(new THREE.BoxGeometry(0.25, 7, 0.2), 0x6d4526, -Math.sin(a) * 3.5, Math.cos(a) * 3.5, 0, 0, 0, a), part(new THREE.BoxGeometry(1.6, 5, 0.08), 0xfff4dc, -Math.sin(a) * 4.2 + Math.cos(a) * 0.8, Math.cos(a) * 4.2 + Math.sin(a) * 0.8, 0, 0, 0, a)]; })], "cloth");
    mill.add(weld([tube(2, 3.2, 11, 0xf3ead8, 0, 5.5, 0, 0, 0, 12), part(new THREE.ConeGeometry(2.6, 3, 12), 0x8a3b2e, 0, 12.4, 0)]), sails);
    sails.position.set(0, 10.4, 2.9); spin.push(sails); place(mill, i, side, side > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  // montagnes au loin
  const hills: Part[] = [], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r = 300 + rnd() * 40, h = school ? 16 + rnd() * 16 : 40 + rnd() * 55 + (snow ? 45 : 0); hills.push(part(new THREE.ConeGeometry(55 + rnd() * 30, h, 6), look.hills[i % 3], cx + Math.sin(a) * r, h / 2 - 12, cz + Math.cos(a) * r, 0, rnd() * 3)); }
  const range = weld(hills, "rock"); range.userData.flat = true; scene.add(range);

  // version complète des autres matières, et qui fait de l'ombre
  const swaps: { mesh: THREE.Mesh; low: THREE.Material; hi: THREE.Material }[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh, m = mesh.material as THREE.MeshLambertMaterial; if (!mesh.isMesh) return;
    if (m.userData.mirror) { mesh.layers.set(1); mesh.receiveShadow = true; return; }
    if (!m.isMeshLambertMaterial) return;
    if (!m.userData.hi) {
      if (m.userData.wax) m.userData.hi = mirror(common, new THREE.MeshStandardMaterial({ map: m.map, roughness: 0.6 }), 0.03, 0.06, 0, true);
      else if (m.vertexColors) m.userData.hi = painted(common, m.userData.kind ?? "solid");
      else m.userData.hi = new THREE.MeshStandardMaterial({ map: m.map, color: m.color, side: m.side, roughness: 0.7 });
    }
    if (m.userData.wax) mesh.layers.set(1);
    mesh.receiveShadow = !mesh.userData.flat || m.userData.hi !== undefined; mesh.castShadow = !mesh.userData.flat;
    swaps.push({ mesh, low: m, hi: m.userData.hi });
  });
  return {
    scene, spin, sun, common, pools, sky, grade: mood.grade, glow: new THREE.Color(mood.warm), fog: look.fog, near: look.near,
    /** matières simples (vrai) ou complètes, avec la lumière qui va avec */
    plain(on: boolean) {
      for (const s of swaps) s.mesh.material = on ? s.low : s.hi;
      hemi.intensity = on ? (snow ? 2.5 : school ? 2.6 : 1.75) : school ? 0.75 : 0.4; sun.intensity = on ? (snow ? 1.5 : 1.7) : mood.power; scene.environmentIntensity = on ? 0.6 : snow ? 0.62 : 0.72;
    },
    dispose() {
      sky.dispose(); common.uGrain.value?.dispose(); sun.shadow.map?.depthTexture?.dispose(); sun.shadow.dispose();
      for (const s of swaps) for (const m of [s.low, s.hi]) { for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose(); m.dispose(); }
    },
  };
}
