/**
 * Course des engins de ferme : les engins en 3D, formes arrondies et peinture brillante, sans fichier à charger.
 * Une famille de formes par matière (peinture, mat, vitre), soudées : peu de dessins par image.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { VehicleId } from "@/lib/kart/sim";
import { part, tube, type Part } from "./models";
import { ROLES, SCULPTED } from "./sculpted";

const HALF = Math.PI / 2;
const DARK = 0x2a2d35, RUBBER = 0x1d1f24, CHROME = 0xd7dde4, LAMP = 0xfff6cf, CREAM = 0xfff4dd, SKIN = 0xf2c096;

/** Boîte aux bords arrondis. */
export const soft = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, r = 0.08, rx = 0, rz = 0) =>
  part(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), color, x, y, z, rx, 0, rz);

export const rod = (a: [number, number, number], b: [number, number, number], r: number, color: number): Part => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CapsuleGeometry(r, d.length(), 2, 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return part(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};
const egg = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0) => part(new THREE.SphereGeometry(1, 14, 10).scale(w, h, d), color, x, y, z, rx);
type Mats = { gloss: THREE.Material; matte: THREE.Material; glass: THREE.Material; /** modèles sculptés : brillant ou mat selon l'endroit */ sculpt: THREE.Material };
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
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.12, envMap, envMapIntensity: sky ? 1.15 : 0.55, side: THREE.DoubleSide }),
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMap, envMapIntensity: sky ? 1 : 0.35 }),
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

/** couleur et matière de chaque rôle ; les matières brillantes prennent les reflets du ciel */
const TONES: Record<string, number> = { dark: DARK, rubber: RUBBER, lug: 0x2b2e35, chrome: CHROME, steel: 0x7d8795, lamp: LAMP, red: 0xff3b30, orange: 0xff9d1f, gold: 0xe8b93a, yellow: 0xffcf33, cream: CREAM, white: 0xf7f8fa, wood: 0xb67a40, plank: 0xe0b174, hay: 0xe9bf55, straw: 0xf5d67c, rope: 0x9c6b34, skin: SKIN, blush: 0xf0958a, hair: 0x6b4226, jean: 0x35548c, boot: 0x4a2f1e, seat: 0x23262e, ink: 0x1b1d22, eye: 0x3b8fe0, screen: 0x59d6ff, glass: 0xffffff };
const SHINY = new Set(["paint", "trim", "chrome", "steel", "hub", "lamp", "red", "orange", "gold", "ink", "eye", "screen"]);
type Raw = { place: THREE.BufferAttribute; normal: THREE.BufferAttribute; role: Uint8Array; shade: Uint8Array; solid: Uint16Array; glass: Uint16Array; far: number };
const opened = new Map<string, Raw>();
/** Ouvre un modèle sculpté (une seule fois) : voir sculpted.ts. */
function open(name: string): Raw {
  let r = opened.get(name); if (r) return r;
  const m = SCULPTED[name], text = atob(m.data), bytes = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  const v = m.v, raw = new Int16Array(bytes.buffer, 0, v * 3), place = new Float32Array(v * 3), start = v * 11 + (v % 2); for (let i = 0; i < v * 3; i++) place[i] = (raw[i] / 32767) * m.span;
  r = { place: new THREE.BufferAttribute(place, 3), normal: new THREE.BufferAttribute(new Int8Array(bytes.buffer, v * 6, v * 3), 3, true), role: bytes.subarray(v * 9, v * 10), shade: bytes.subarray(v * 10, v * 11), solid: new Uint16Array(bytes.buffer, start, m.solid), glass: new Uint16Array(bytes.buffer, start + m.solid * 2, m.glass), far: m.far };
  opened.set(name, r); return r;
}
/** Un modèle aux couleurs voulues. Les points gardent en plus leur éclat : 1 pour la peinture et le chrome, 0 pour le mat. */
function sculpt(name: string, tones: Record<string, number>): { solid: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } {
  const r = open(name), n = r.role.length, color = new Float32Array(n * 3), shine = new Uint8Array(n), c = new THREE.Color(), list = ROLES.map((k) => c.setHex(tones[k] ?? TONES[k] ?? 0xffffff).toArray());
  for (let i = 0; i < n; i++) { const t = list[r.role[i]], s = r.shade[i] / 255; for (let k = 0; k < 3; k++) color[i * 3 + k] = t[k] * (0.3 + 0.7 * s); shine[i] = SHINY.has(ROLES[r.role[i]]) ? 255 : 0; }
  const make = (index: Uint16Array) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", r.place); g.setAttribute("normal", r.normal); g.setAttribute("color", new THREE.BufferAttribute(color, 3)); g.setAttribute("shine", new THREE.BufferAttribute(shine, 1, true)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g; };
  const solid = make(r.solid); solid.userData.far = r.far; return { solid, glass: r.glass.length ? make(r.glass) : null };
}
/** Engin lointain : seulement ses grandes pièces (les triangles sont rangés des plus grandes aux plus petites). */
export function detail(mesh: THREE.Mesh, near: boolean) { const far = mesh.geometry.userData.far as number | undefined; if (far) mesh.geometry.setDrawRange(0, near ? Infinity : far); }

/** roues : modèle, x, z, rayon, largeur, jante (null : couleur de l'engin), directrice ; feu du turbo : hauteur, arrière */
const FRAME: Record<VehicleId, { wheels: [string, number, number, number, number | null, boolean][]; tail: [number, number] }> = {
  tractor: { wheels: [["wheelBig", 0.98, -0.68, 0.92, 0xffcf33, false], ["wheelFront", 0.78, 1.28, 0.54, 0xffcf33, true]], tail: [0.8, -1.5] },
  quad: { wheels: [["wheelQuad", 0.74, -0.88, 0.54, null, false], ["wheelQuad", 0.72, 0.88, 0.5, null, true]], tail: [0.8, -1.55] },
  pickup: { wheels: [["wheelCar", 0.84, -1.2, 0.48, CREAM, false], ["wheelCar", 0.8, 1.2, 0.48, CREAM, true]], tail: [0.55, -2.1] },
  harvester: { wheels: [["wheelBig", 0.95, 0.55, 0.8, 0xffcf33, false], ["wheelFront", 0.78, -1.3, 0.48, 0xffcf33, true]], tail: [1.05, -1.95] },
  sled: { wheels: [], tail: [0.55, -2] },
};
const SIZE: Record<string, number> = { wheelBig: 0.92, wheelFront: 0.54, wheelQuad: 0.52, wheelCar: 0.48 };

/** `color` : peinture ; `cap` : casquette et liseré, pour reconnaître chacun. */
export function vehicle(id: VehicleId, color: number, cap: number, mats: Mats): Rig {
  const { wheels: plan, tail } = FRAME[id], group = new THREE.Group(), body = new THREE.Group(), both = [-1, 1], shell = sculpt(id, { paint: color, trim: cap, cap });
  body.add(new THREE.Mesh(shell.solid, mats.sculpt)); if (shell.glass) body.add(new THREE.Mesh(shell.glass, mats.glass));
  group.add(body);
  let drum: THREE.Mesh | undefined;
  if (id === "harvester") {
    // rabatteur : six barres jaunes et leurs doigts, qui tournent avec la vitesse
    drum = new THREE.Mesh(mergeGeometries([tube(0.06, 0.06, 2.72, CHROME, 0, 0, 0, 0, HALF), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2, y = Math.cos(a) * 0.46, z = Math.sin(a) * 0.46; return [rod([-1.3, y, z], [1.3, y, z], 0.045, 0xffcf33), ...[-1.25, 0, 1.25].map((x) => rod([x, 0, 0], [x, y, z], 0.025, CHROME)), ...[-1, -0.6, -0.2, 0.2, 0.6, 1].map((x) => rod([x, y, z], [x, y * 1.3, z * 1.3], 0.014, CHROME))]; }).flat()]), mats.matte);
    drum.position.set(0, 0.8, 2.2); body.add(drum);
  }
  const legs: Rig["legs"] = [], pack: THREE.Object3D[] = [];
  if (id === "sled") {
    // deux rangées de deux chiens, attelées au nez du traîneau : tout l'attelage pivote dans les virages
    const team = new THREE.Group(); team.position.z = 0.7; body.add(team); pack.push(team);
    const rope = 0x3a3f4a, FUR = [0x6d7684, 0x3b3f49, 0xb0713c, 0x8d96a5];
    team.add(new THREE.Mesh(mergeGeometries([rod([0, 0.6, 0.05], [0, 0.72, 1.95], 0.025, rope), ...[0.42, 1.68].flatMap((z) => both.map((s) => rod([0, 0.64 + z * 0.04, z - 0.35], [s * 0.4, 0.78, z - 0.12], 0.02, rope)))]), mats.matte));
    [0.42, 1.68].forEach((z, row) => {
      const line = new THREE.Group(); line.position.z = z; team.add(line); pack.push(line);
      both.forEach((s, i) => { const dog = new THREE.Mesh(sculpt("husky", { fur: FUR[row * 2 + i], cap }).solid, mats.sculpt); dog.position.x = s * 0.42; line.add(dog); });
      [[0.28, 1], [-0.32, -1]].forEach(([at, swing]) => {
        const mesh = new THREE.Mesh(mergeGeometries(both.flatMap((s, i) => [-0.12, 0.12].flatMap((x) => [rod([s * 0.42 + x, 0, 0], [s * 0.42 + x, -0.34, -0.04], 0.07, FUR[row * 2 + i]), rod([s * 0.42 + x, -0.32, -0.04], [s * 0.42 + x, -0.54, 0.02], 0.055, 0xf7f8fa), egg(0.075, 0.05, 0.1, 0xf7f8fa, s * 0.42 + x, -0.57, 0.05)]))), mats.matte);
        mesh.position.set(0, 0.63, at); line.add(mesh); legs.push({ mesh, swing, phase: row * 1.6 });
      });
    });
  }
  const front: THREE.Object3D[] = [];
  const wheels = plan.flatMap(([model, x, z, r, hub, steers]) => { const g = sculpt(model, { hub: hub ?? color }).solid; return both.map((s) => {
    const pivot = new THREE.Group(), mesh = new THREE.Mesh(g, mats.sculpt); mesh.scale.setScalar(r / SIZE[model]);
    pivot.position.set(s * x, r, z); pivot.add(mesh); group.add(pivot); if (steers) front.push(pivot);
    return { mesh, r };
  }); });
  const flames = [-0.28, 0.28].flatMap((x) => [[0xff7a1a, 0.24, 1.5], [0xffe56b, 0.13, 0.9]].map(([c, r, h]) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), new THREE.MeshBasicMaterial({ color: c }));
    f.rotation.x = -HALF; f.position.set(x, tail[0], tail[1] - h / 2); f.visible = false; body.add(f); return f;
  }));
  const sparks = both.map((x) => { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0x5bc8ff })); s.position.set(x, 0.25, (plan.length ? Math.min(...plan.map((w) => w[2])) : -1.2) - 0.7); s.visible = false; group.add(s); return s; });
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
