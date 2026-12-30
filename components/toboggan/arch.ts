/**
 * Les arches et les poteaux du toboggan, en vrai volume : même matière que le tube (relief, rugosité, occlusion, ombres, reflets).
 * Deux pieds descendent jusqu'au sol, chacun dans son socle ; deux bras tiennent le tube.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { R } from "@/lib/toboggan/game";

/** le sol, en mètres sous le fond du tube */
export const FLOOR = 7;
const SPAN = 6.6, RISE = R * 0.6, BEAM = 0.44;

/** le tracé d'une arche : pied gauche, montant, demi-cercle, montant, pied droit */
class Portal extends THREE.Curve<THREE.Vector3> {
  readonly leg: number; readonly all: number;
  constructor(low: number) { super(); this.leg = low + RISE; this.all = this.leg * 2 + Math.PI * SPAN; }
  getPoint(t: number, out = new THREE.Vector3()) {
    const d = t * this.all;
    if (d < this.leg) return out.set(-SPAN, RISE - this.leg + d, 0);
    if (d > this.all - this.leg) return out.set(SPAN, RISE - (d - (this.all - this.leg)), 0);
    const a = Math.PI - (d - this.leg) / SPAN;
    return out.set(Math.cos(a) * SPAN, RISE + Math.sin(a) * SPAN, 0);
  }
}
/** Prépare une pièce pour la matière du tube : `long` × `round` mètres de texture, et l'occlusion près du sol, attendue dans `color`. */
function part(g: THREE.BufferGeometry, long: number, round: number, along: "x" | "y") {
  const p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i), up = p.getY(i) + FLOOR;
    uv.setXY(i, 0.04 + ((along === "x" ? v : u) * round) / 8.5, ((along === "x" ? u : v) * long) / 16 + 0.13);
    c.set([0.45 + 0.55 * Math.min(1, Math.max(0, up / 2.2)), 0, 9], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
const rod = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 14, 1);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};
/** socle évasé posé sur le sol, enfoncé un peu dedans */
const socle = (x: number, k: number) => new THREE.LatheGeometry([[0.0, 1.05], [0.62, 1.05], [0.72, 0.98], [0.76, 0.5], [1.02, 0.38], [1.12, 0.26], [1.14, -0.4]].reverse().map(([r, y]) => new THREE.Vector2(r * k, y * k)), 20).translate(x, -FLOOR, 0);
const join = (list: THREE.BufferGeometry[]) => { const all = mergeGeometries(list)!; list.forEach((g) => g.dispose()); return all; };

export function archShape() {
  const path = new Portal(FLOOR), V = (x: number, y: number) => new THREE.Vector3(x, y, 0), list = [part(new THREE.TubeGeometry(path, 120, BEAM, 18), path.all, 2.8, "x")];
  for (const s of [-1, 1]) {
    // bagues là où le demi-cercle rejoint les montants, et au sommet du quart
    for (const [x, y, turn] of [[s * SPAN, RISE, 0], [s * SPAN * Math.SQRT1_2, RISE + SPAN * Math.SQRT1_2, s * (Math.PI / 4)]]) list.push(part(new THREE.CylinderGeometry(BEAM + 0.13, BEAM + 0.13, 0.42, 20, 1).rotateZ(turn).translate(x, y, 0), 0.42, 3.4, "y"));
    // bras qui tient le tube, et sa jambe de force
    list.push(part(rod(V(s * SPAN, 1.5), V(s * 2.78, 1.25), 0.2, 0.17), 3.8, 1.2, "y"), part(rod(V(s * SPAN, -0.9), V(s * 2.35, 0.75), 0.15, 0.13), 4.5, 0.9, "y"));
    list.push(part(socle(s * SPAN, 1), 2, 6, "y"));
  }
  return join(list);
}
/** poteau sous le tube, avec son socle et une tête évasée */
export function postShape() {
  const list = [part(new THREE.CylinderGeometry(0.26, 0.32, FLOOR - 0.2, 14, 1).translate(0, -FLOOR / 2 - 0.1, 0), FLOOR, 1.8, "y"), part(new THREE.CylinderGeometry(0.85, 0.28, 0.7, 16, 1).translate(0, -0.52, 0), 0.7, 3, "y"), part(socle(0, 0.7), 1.4, 4, "y")];
  return join(list);
}
/** Au pied : l'ombre de contact sur le sol, ou des ronds dans l'eau. */
export function footMark(wet: boolean) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time, wet: { value: wet ? 1 : 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n gl_Position = projectionMatrix * modelViewMatrix * p; }",
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float time; uniform float wet;
void main(){ float r = length(vUv - 0.5) * 2.0, dark = 0.55 * pow(max(0.0, 1.0 - r), 1.25), rings = smoothstep(0.75, 1.0, sin(r * 20.0 - time * 3.0)) * smoothstep(1.0, 0.45, r) * smoothstep(0.3, 0.42, r) + smoothstep(0.08, 0.0, abs(r - 0.38)) * 0.9;
  float w = wet * clamp(rings, 0.0, 1.0) * 0.75; gl_FragColor = vec4(mix(vec3(0.02, 0.05, 0.08), vec3(0.93, 0.99, 1.0), w), max(dark * (1.0 - 0.4 * wet), w));
  #include <colorspace_fragment>
}`,
  });
  return { geo, mat, time, dispose() { geo.dispose(); mat.dispose(); } };
}
