/**
 * Le sol sous le toboggan : un dessin autocollant vu du dessus (public/toboggan/sol-<carte>.webp), posé sur un terrain qui descend avec la piste.
 * Il s'efface au loin dans l'image de fond. L'ombre du toboggan est un ruban sombre et flou posé dessus.
 */
import * as THREE from "three";
import { FLOOR } from "./arch";

/** cercles et rayons du terrain, son étendue (m), taille d'un carreau du dessin (m) */
const ROUND = 30, SPOKES = 56, FAR = 150, TILE = 46, LONG = 54;
type Spot = { p: THREE.Vector3; right: THREE.Vector3 };

export function createGround(tex: THREE.Texture, wet: boolean) {
  const geo = new THREE.BufferGeometry(), n = ROUND * SPOKES + 1, pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage), idx: number[] = [];
  for (let j = 0; j < SPOKES; j++) {
    const k = (j + 1) % SPOKES;
    idx.push(0, 1 + k, 1 + j);
    for (let i = 0; i < ROUND - 1; i++) { const a = 1 + i * SPOKES; idx.push(a + j, a + k, a + SPOKES + j, a + k, a + SPOKES + k, a + SPOKES + j); }
  }
  geo.setAttribute("position", pos); geo.setIndex(idx);
  const u = { map: { value: tex }, mid: { value: new THREE.Vector2() }, time: { value: 0 }, wet: { value: wet ? 1 : 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 12,
    vertexShader: "varying vec2 vAt; void main(){ vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `precision highp float; uniform sampler2D map; uniform vec2 mid; uniform float time; uniform float wet; varying vec2 vAt;
void main(){ vec2 q = vAt / ${TILE}.0; q += wet * 0.0035 * vec2(sin(vAt.y * 0.9 + time * 1.3), cos(vAt.x * 0.8 + time * 1.1));
  gl_FragColor = vec4(texture2D(map, q).rgb, 1.0 - smoothstep(${(FAR * 0.74).toFixed(1)}, ${(FAR * 0.97).toFixed(1)}, distance(vAt, mid)));
  #include <colorspace_fragment>
}`,
  });
  const land = new THREE.Mesh(geo, mat); land.frustumCulled = false; land.renderOrder = -6;

  const band = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(LONG * 6), 3).setUsage(THREE.DynamicDrawUsage), uv = new Float32Array(LONG * 4), tri: number[] = [];
  for (let i = 0; i < LONG; i++) { uv.set([0, i / (LONG - 1), 1, i / (LONG - 1)], i * 4); if (i) { const a = i * 2 - 2; tri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  band.setAttribute("position", at); band.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); band.setIndex(tri);
  const dim = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 vUv; void main(){ float x = abs(vUv.x - 0.5) * 2.0; gl_FragColor = vec4(0.02, 0.04, 0.1, 0.42 * smoothstep(1.0, 0.45, x) * smoothstep(1.0, 0.75, vUv.y)); }",
  });
  const shade = new THREE.Mesh(band, dim); shade.frustumCulled = false; shade.renderOrder = -5;

  let spots: Spot[] = [];
  /** hauteur du sol : celle de la piste la plus proche, moins FLOOR ; jamais plus haut que le pied d'un passage voisin */
  function height(x: number, z: number) {
    let sum = 0, all = 0, top = Infinity;
    for (const { p } of spots) { const d2 = (p.x - x) ** 2 + (p.z - z) ** 2, w = 1 / (d2 + 6) ** 2; sum += p.y * w; all += w; top = Math.min(top, p.y + Math.sqrt(d2) * 0.6); }
    return Math.min(sum / all, top) - FLOOR;
  }
  return {
    land, shade, uniforms: u, height,
    /** `frames` : repères de la piste, tous les 2 m ; `here` : celui du nageur */
    build(frames: Spot[], here: Spot) {
      spots = frames.filter((_, i) => i % 3 === 0);
      const c = here.p; u.mid.value.set(c.x, c.z);
      pos.setXYZ(0, c.x, height(c.x, c.z) - 0.1, c.z);
      for (let i = 0; i < ROUND; i++) { const r = 2 + (FAR - 2) * ((i + 1) / ROUND) ** 1.7; for (let j = 0; j < SPOKES; j++) { const t = (j / SPOKES) * Math.PI * 2, x = c.x + Math.cos(t) * r, z = c.z + Math.sin(t) * r; pos.setXYZ(1 + i * SPOKES + j, x, height(x, z) - 0.1, z); } }
      for (let i = 0; i < LONG; i++) { const f = frames[Math.min(frames.length - 1, i * 2)]; for (const [k, off] of [[0, -6.2], [1, 3.2]]) at.setXYZ(i * 2 + k, f.p.x + f.right.x * off, f.p.y - FLOOR + 0.04, f.p.z + f.right.z * off); }
      pos.needsUpdate = at.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); band.dispose(); dim.dispose(); },
  };
}
