/**
 * Grand Prix de la ferme : les engins en 3D, sur le thème de l'école et des chiens (formes : scripts/kart-engins, rangées dans sculpted.ts).
 * Par engin : une carrosserie opaque, ses parties transparentes, ses dessins, et quatre roues.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { VehicleId } from "@/lib/kart/sim";
import { marks, panel, SHEET, type Panel } from "./decals";
import { part, type Part } from "./models";
import { MARKS, ROLES, SCULPTED } from "./sculpted";

const HALF = Math.PI / 2;

/** Boîte aux bords arrondis. */
export const soft = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, r = 0.08, rx = 0, rz = 0) =>
  part(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), color, x, y, z, rx, 0, rz);

export const rod = (a: [number, number, number], b: [number, number, number], r: number, color: number): Part => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CapsuleGeometry(r, d.length(), 2, 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return part(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};
const egg = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0) => part(new THREE.SphereGeometry(1, 14, 10).scale(w, h, d), color, x, y, z, rx);
type Mats = { gloss: THREE.Material; matte: THREE.Material; glass: THREE.Material; /** modèles sculptés : brillant ou mat selon l'endroit */ sculpt: THREE.Material; /** leurs vitres et plastiques transparents */ tint: THREE.Material; /** leurs dessins */ marks: THREE.MeshStandardMaterial };
/** Matières, avec les reflets d'une pièce éclairée (calculés une fois par écran). */
export function materials(gl: THREE.WebGLRenderer, sky?: THREE.Texture): Mats {
  const pm = sky ? null : new THREE.PMREMGenerator(gl), envMap = sky ?? pm!.fromScene(new RoomEnvironment(), 0.04).texture;
  pm?.dispose();
  const sculpt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMap, envMapIntensity: sky ? 1.1 : 0.5 });
  sculpt.customProgramCacheKey = () => "kart-sculpt";
  sculpt.onBeforeCompile = (p) => {
    p.vertexShader = p.vertexShader.replace("#include <common>", "#include <common>\nattribute float shine; varying float vShine;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShine = shine;");
    p.fragmentShader = p.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShine;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.82, 0.24, vShine);").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vShine * 0.14;");
  };
  return {
    sculpt,
    tint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, envMap, envMapIntensity: sky ? 1.1 : 0.6, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    marks: new THREE.MeshStandardMaterial({ map: marks(), roughness: 0.55, envMap, envMapIntensity: sky ? 1 : 0.4, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.12, envMap, envMapIntensity: sky ? 1.15 : 0.55, side: THREE.DoubleSide }),
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMap, envMapIntensity: sky ? 1 : 0.35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: 0.08, metalness: 0.2, envMap, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
  };
}

export type Rig = { group: THREE.Group; body: THREE.Group; front: THREE.Object3D[]; wheels: { mesh: THREE.Object3D; r: number }[]; /** queue du kart toutou */ tail?: THREE.Object3D; /** écran du bureau connecté */ panel?: Panel; /** dessins : cachés de loin */ marks: THREE.Mesh[]; /** traîneau : pattes des chiens (sens et décalage de la foulée) */ legs: { mesh: THREE.Object3D; swing: number; phase: number }[]; pack: THREE.Object3D[]; flames: THREE.Mesh[]; sparks: THREE.Mesh[]; shadow: THREE.Mesh };

/** taille de l'ombre au sol */
const WIDE: [number, number] = [1.35, 2.1];
export const SHADE: Record<VehicleId, [number, number]> = { geometrie: WIDE, minibus: [1.35, 2.35], crayon: WIDE, cartable: WIDE, bureau: WIDE, traineau: [1.05, 2.7], canin: [1.4, 2.5], toutou: WIDE };
/** La queue du kart toutou remue : vite quand il roule, encore plus fort avec un turbo. */
export const wag = (r: Rig, time: number, speed: number, boost: boolean) => { if (r.tail) { r.tail.rotation.z = Math.sin(time * (boost ? 26 : 9 + speed * 7)) * (boost ? 0.6 : 0.3); r.tail.rotation.y = r.tail.rotation.z * 0.6; } };
/** Foulée des chiens : `run` avance avec la distance, `speed` de 0 (arrêt) à 1 ; `turn` : l'attelage tourne vers la droite (> 0). */
export function gallop(r: Rig, run: number, speed: number, turn: number) {
  if (!r.pack.length) return;
  const [team, ...rows] = r.pack;
  team.rotation.y = -turn * 0.24;
  rows.forEach((l, i) => { l.rotation.y = -turn * 0.14; l.position.y = Math.abs(Math.sin(run + i * 1.6)) * 0.13 * speed; l.rotation.x = Math.sin(run * 2 + i * 3.2) * 0.06 * speed; });
  for (const l of r.legs) l.mesh.rotation.x = Math.sin(run + l.phase) * l.swing * 0.85 * speed;
}

/** couleur et matière de chaque rôle ; les matières brillantes prennent les reflets du ciel */
const TONES: Record<string, number> = { muzzle: 0xf8f1e4, dark: 0x1c1e23, rubber: 0x1e2025, lug: 0x292b31, chrome: 0xe2e7ec, steel: 0x8d959e, iron: 0x3f444b, carbon: 0x26292e, hub: 0xc6ccd2, lamp: 0xfff6d8, red: 0xe0241f, orange: 0xff8a1f, gold: 0xe8b33a, yellow: 0xffc825, bus: 0xffb800, ruler: 0xf4c552, timber: 0xeac18b, cream: 0xf6efdf, white: 0xf6f7f8, blue: 0x2b7fe0, green: 0x2f9e5b, teal: 0x36b3c9, purple: 0x7a45b8, eraser: 0xe2574c, pink: 0xf08a94, canvas: 0x24282f, seat: 0x2a2e36, leather: 0x6d3f25, skin: 0xf2c096, hair: 0x54331d, jean: 0x35548c, ink: 0x17181c, grey: 0x6c7682, tan: 0xd98a3d, brown: 0x7c4320, glass: 0xcfeeff, clearBlue: 0x2b7fe0, clearGreen: 0x25b567, clearOrange: 0xff7a1f };
const SHINY = new Set(["paint", "trim", "bus", "dark", "chrome", "steel", "hub", "lamp", "red", "orange", "gold", "yellow", "ruler", "blue", "green", "teal", "tan", "muzzle", "brown", "white", "ink"]), PET = new Set(["muzzle", "white", "blue"]);
/** opacité des matières transparentes */
const CLEAR: Record<string, number> = { glass: 0.3, clearBlue: 0.72, clearGreen: 0.74, clearOrange: 0.8 };
type Raw = { place: THREE.BufferAttribute; normal: THREE.BufferAttribute; role: Uint8Array; shade: Uint8Array; solid: Uint16Array; glass: Uint16Array; far: number; marks: (string | number)[][] };
const opened = new Map<string, Raw>();
/** Ouvre un modèle sculpté (une seule fois) : voir sculpted.ts. */
function open(name: string): Raw {
  let r = opened.get(name); if (r) return r;
  const m = SCULPTED[name], text = atob(m.data), bytes = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  const v = m.v, raw = new Int16Array(bytes.buffer, 0, v * 3), place = new Float32Array(v * 3), start = v * 11 + (v % 2); for (let i = 0; i < v * 3; i++) place[i] = (raw[i] / 32767) * m.span;
  r = { place: new THREE.BufferAttribute(place, 3), normal: new THREE.BufferAttribute(new Int8Array(bytes.buffer, v * 6, v * 3), 3, true), role: bytes.subarray(v * 9, v * 10), shade: bytes.subarray(v * 10, v * 11), solid: new Uint16Array(bytes.buffer, start, m.solid), glass: new Uint16Array(bytes.buffer, start + m.solid * 2, m.glass), far: m.far, marks: m.marks ?? [] };
  opened.set(name, r); return r;
}
/** Un modèle aux couleurs voulues. Les points gardent en plus leur éclat : 1 pour la peinture et le chrome, 0 pour le mat. `flip` : demi-tour (roue gauche). */
function sculpt(name: string, tones: Record<string, number>, flip = false): { solid: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } {
  const r = open(name), n = r.role.length, color = new Float32Array(n * 3), shine = new Uint8Array(n), c = new THREE.Color(), list = ROLES.map((k) => c.setHex(tones[k] ?? TONES[k] ?? 0xffffff).toArray()), pet = name === "chien";
  for (let i = 0; i < n; i++) { const t = list[r.role[i]], s = r.shade[i] / 255, role = ROLES[r.role[i]]; for (let k = 0; k < 3; k++) color[i * 3 + k] = t[k] * (0.3 + 0.7 * s); shine[i] = SHINY.has(role) && !(pet && PET.has(role)) ? 255 : 0; }
  const turned = (a: THREE.BufferAttribute) => { if (!flip) return a; const b = a.clone(); for (let i = 0; i < b.array.length; i += 3) { b.array[i] = -b.array[i]; b.array[i + 2] = -b.array[i + 2]; } return b; }, place = turned(r.place), normal = turned(r.normal);
  const make = (index: Uint16Array, tint: THREE.BufferAttribute) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", place); g.setAttribute("normal", normal); g.setAttribute("color", tint); g.setAttribute("shine", new THREE.BufferAttribute(shine, 1, true)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g; };
  const solid = make(r.solid, new THREE.BufferAttribute(color, 3)); solid.userData.far = r.far;
  if (!r.glass.length) return { solid, glass: null };
  const clear = new Float32Array(n * 4); for (let i = 0; i < n; i++) { clear.set(list[r.role[i]], i * 4); clear[i * 4 + 3] = CLEAR[ROLES[r.role[i]]] ?? 1; }
  return { solid, glass: make(r.glass, new THREE.BufferAttribute(clear, 4)) };
}
/** Les dessins d'un modèle, en rectangles ; `screen` : seulement l'écran, ou tout le reste. */
function stickers(name: string, screen: boolean): THREE.BufferGeometry | null {
  const list = open(name).marks.filter((m) => (m[0] === "ecran") === screen); if (!list.length) return null;
  const place: number[] = [], uv: number[] = [], index: number[] = [];
  list.forEach(([key, ...a], i) => { const [u0, u1, ...p] = a as number[], [x, y, w, h] = screen ? [0, 0, SHEET, SHEET] : MARKS[key], at = (u: number, v: number) => uv.push((x + 0.5 + u * (w - 1)) / SHEET, 1 - (y + 0.5 + v * (h - 1)) / SHEET); place.push(...p); at(u0, 1); at(u1, 1); at(u1, 0); at(u0, 0); index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(place, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** Engin lointain : seulement ses grandes pièces (les triangles sont rangés des plus grandes aux plus petites). */
export function detail(mesh: THREE.Mesh, near: boolean) { const far = mesh.geometry.userData.far as number | undefined; if (far) mesh.geometry.setDrawRange(0, near ? Infinity : far); }

/** roues : x, z, rayon, largeur, directrices ; feu du turbo : hauteur, arrière */
const FRAME: Record<VehicleId, { wheels: [number, number, number, number, boolean][]; tail: [number, number] }> = {
  geometrie: { wheels: [[0.74, -0.86, 0.44, 0.42, false], [0.72, 0.98, 0.36, 0.32, true]], tail: [0.5, -1.35] },
  minibus: { wheels: [[0.7, -1.08, 0.42, 0.3, false], [0.7, 1.18, 0.42, 0.3, true]], tail: [0.45, -1.95] },
  crayon: { wheels: [[0.76, -0.98, 0.52, 0.46, false], [0.62, 1.02, 0.34, 0.26, true]], tail: [0.72, -1.8] },
  cartable: { wheels: [[0.8, -0.82, 0.42, 0.36, false], [0.8, 0.86, 0.42, 0.36, true]], tail: [0.42, -1.25] },
  bureau: { wheels: [[0.74, -0.92, 0.44, 0.4, false], [0.66, 1, 0.34, 0.28, true]], tail: [0.55, -1.25] },
  traineau: { wheels: [], tail: [0.4, -2.35] },
  canin: { wheels: [[0.8, -1.2, 0.54, 0.38, false], [0.8, 1.3, 0.54, 0.38, true]], tail: [0.55, -2.15] },
  toutou: { wheels: [[0.76, -0.86, 0.44, 0.38, false], [0.76, 0.98, 0.44, 0.38, true]], tail: [0.5, -1.45] },
};
/** rangs de chiens du traîneau */
const ROWS = [0.72, 1.92], FUR = [0x6d7684, 0xb9672f, 0x34383f, 0x98a1ab];

/** `color` : peinture ; `cap` : casquette et liseré, pour reconnaître chacun. */
export function vehicle(id: VehicleId, color: number, cap: number, mats: Mats): Rig {
  const { wheels: plan, tail: flame } = FRAME[id], group = new THREE.Group(), body = new THREE.Group(), both = [-1, 1], tones = { paint: color, trim: cap, cap }, shell = sculpt(id, tones), drawn: THREE.Mesh[] = [];
  body.add(new THREE.Mesh(shell.solid, mats.sculpt)); if (shell.glass) body.add(new THREE.Mesh(shell.glass, mats.tint));
  const lines = stickers(id, false); if (lines) { const m = new THREE.Mesh(lines, mats.marks); m.renderOrder = 1; body.add(m); drawn.push(m); }
  group.add(body);
  let tail: THREE.Object3D | undefined, show: Panel | undefined;
  if (id === "toutou") { tail = new THREE.Mesh(sculpt("queue", tones).solid, mats.sculpt); tail.position.set(0, 0.98, -1.25); body.add(tail); }
  if (id === "bureau") { show = panel(); const m = new THREE.Mesh(stickers(id, true)!, new THREE.MeshBasicMaterial({ map: show.texture, polygonOffset: true, polygonOffsetFactor: -2 })); body.add(m); }
  const legs: Rig["legs"] = [], pack: THREE.Object3D[] = [];
  if (id === "traineau") {
    // deux rangs de deux chiens, attelés au nez du traîneau : tout l'attelage pivote dans les virages
    const team = new THREE.Group(), hitch = -0.1, rope = 0xc0392b; team.position.z = hitch; body.add(team); pack.push(team);
    team.add(new THREE.Mesh(mergeGeometries([rod([0, 0.58, 0.02], [0, 0.55, ROWS[1] - 0.6 - hitch], 0.024, rope), ...ROWS.flatMap((z) => both.map((s) => rod([0, 0.55, z - 0.62 - hitch], [s * 0.35, 0.74, z + 0.02 - hitch], 0.018, rope)))]), mats.matte));
    ROWS.forEach((z, row) => {
      const line = new THREE.Group(); line.position.z = z - hitch; team.add(line); pack.push(line);
      both.forEach((s, i) => { const dog = new THREE.Mesh(sculpt("chien", { fur: FUR[row * 2 + i] }).solid, mats.sculpt); dog.position.x = s * 0.36; line.add(dog); });
      [[0.24, 1], [-0.36, -1]].forEach(([at, swing]) => {
        const mesh = new THREE.Mesh(mergeGeometries(both.flatMap((s, i) => [-0.105, 0.105].flatMap((x) => [rod([s * 0.36 + x, 0, 0], [s * 0.36 + x, -0.25, -0.03], 0.05, FUR[row * 2 + i]), rod([s * 0.36 + x, -0.27, -0.03], [s * 0.36 + x, -0.44, 0], 0.05, 0xf8f1e4), egg(0.064, 0.044, 0.088, 0xf8f1e4, s * 0.36 + x, -0.46, 0.03)]))), mats.matte);
        mesh.position.set(0, 0.5, at); line.add(mesh); legs.push({ mesh, swing, phase: row * 1.6 });
      });
    });
  }
  const front: THREE.Object3D[] = [], tyres = plan.length ? both.map((s) => sculpt("roue", tones, s < 0).solid) : [];
  const wheels = plan.flatMap(([x, z, r, w, steers]) => both.map((s, i) => {
    const pivot = new THREE.Group(), mesh = new THREE.Mesh(tyres[i], mats.sculpt); mesh.scale.set(w / 0.4, r / 0.44, r / 0.44);
    pivot.position.set(s * x, r, z); pivot.add(mesh); group.add(pivot); if (steers) front.push(pivot);
    return { mesh, r };
  }));
  const flames = [-0.28, 0.28].flatMap((x) => [[0xff7a1a, 0.24, 1.5], [0xffe56b, 0.13, 0.9]].map(([c, r, h]) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), new THREE.MeshBasicMaterial({ color: c }));
    f.rotation.x = -HALF; f.position.set(x, flame[0], flame[1] - h / 2); f.visible = false; body.add(f); return f;
  }));
  const sparks = both.map((x) => { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0x5bc8ff })); s.position.set(x, 0.25, (plan.length ? Math.min(...plan.map((w) => w[1])) : -1.6) - 0.7); s.visible = false; group.add(s); return s; });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.rotation.x = -HALF; shadow.scale.set(...SHADE[id], 1); shadow.position.y = 0.06; group.add(shadow);
  return { group, body, front, wheels, tail, panel: show, marks: drawn, legs, pack, flames, sparks, shadow };
}

/** Photos des engins pour le menu, faites avec les vrais modèles 3D. */
export function portraits(ids: VehicleId[], color: Record<VehicleId, [number, number]>): Record<VehicleId, string> {
  const canvas = document.createElement("canvas"), gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(480, 360, false);
  const mats = materials(gl), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(21.5, 4 / 3, 0.1, 50), sun = new THREE.DirectionalLight(0xfff4dc, 2.6), out = {} as Record<VehicleId, string>;
  sun.position.set(3, 7, 6); scene.add(sun, new THREE.HemisphereLight(0xeaf4ff, 0x8a97b0, 1.5));
  for (const id of ids) {
    const rig = vehicle(id, ...color[id], mats), tall = id === "minibus" || id === "canin";
    rig.front.forEach((f) => (f.rotation.y = 0.35)); if (rig.tail) rig.tail.rotation.z = 0.3;
    gallop(rig, 0.9, 0.8, -0.6);
    scene.add(rig.group);
    camera.position.set(6.2, 3.7, 7.6).multiplyScalar(id === "traineau" ? 1 : tall ? 0.95 : 0.8); camera.lookAt(0, tall ? 1.12 : id === "crayon" ? 0.92 : 0.98, id === "traineau" ? 0.05 : id === "crayon" ? 0.1 : 0.1);
    gl.render(scene, camera);
    out[id] = canvas.toDataURL("image/webp", 0.9);
    scene.remove(rig.group);
  }
  gl.dispose(); gl.forceContextLoss();
  return out;
}
