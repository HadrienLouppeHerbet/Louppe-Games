/**
 * L'eau du toboggan : une vraie surface en relief, éclairée comme de l'eau (rugosité, ciel HDR, ombres douces),
 * avec le miroir de ce qui est au-dessus, la lumière qui la traverse et l'écume.
 * Elle est posée là où la piste l'envoie (`Track.flow`) : elle monte à l'extérieur des virages.
 */
import * as THREE from "three";
import { EDGE, R, WET, type Track } from "@/lib/toboggan/game";
import { GRADE, gradeUniforms, NOISE, type Mood } from "./light";

/** points d'un bord à l'autre ; la nappe dépasse un peu de WET pour que son bord ondule */
export const WCOLS = 21;
/** l'eau s'arrête juste sous le rebord du tube */
const TOP = EDGE + 0.08;
const WIDE = 1.18, DEEP = 0.55;
/** hauteur de l'eau au-dessus de la paroi, à `a` radians : plate comme un vrai liquide, plus épaisse à l'extérieur du virage */
export function depth(flow: number, a: number) {
  const u = (a - flow) / WET;
  return Math.abs(u) >= 1 ? 0 : DEEP * (1 - u * u) * (1 + 0.45 * u * (flow / 0.8));
}

export function createWater(rings: number, color: number, mood: Mood, glow: boolean) {
  const geo = new THREE.BufferGeometry(), n = rings * WCOLS, idx: number[] = [];
  for (const [k, w] of [["position", 3], ["normal", 3], ["side", 3], ["info", 3]] as const) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < WCOLS - 1; j++) { const a = i * WCOLS + j, b = a + WCOLS; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  geo.setIndex(idx);
  const u = {
    time: { value: 0 }, run: { value: 0 }, fast: { value: 0 }, me: { value: new THREE.Vector3() }, tone: { value: new THREE.Color(color) }, glow: { value: glow ? 1 : 0 },
    mirror: { value: null as THREE.Texture | null }, mirrorOn: { value: 0 }, mirrorMat: { value: new THREE.Matrix4() }, ...gradeUniforms(mood),
  };
  const mat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.06, metalness: 0, envMapIntensity: mood.env });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    // info : x = d'un bord (-1) à l'autre (1), y = mètres le long de la piste, z = penchant de l'eau (-1 à 1)
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 side; attribute vec3 info; uniform float time; uniform float run; varying vec3 vUp; varying vec3 vSide; varying vec3 vInfo; varying vec3 vPos;")
      .replace("#include <begin_vertex>", `
  float body = max(0.0, 1.0 - info.x * info.x), y = info.y - run;
  float wave = sin(y * 0.8 + info.x * 1.5) * 0.045 + sin(y * 1.45 - info.x * 2.6 + time * 2.0) * 0.03 + sin(info.x * 5.0 + time * 3.4 + y * 0.3) * 0.022;
  vec3 transformed = position + normal * (wave * body * 1.5 + 0.12 * abs(info.z) * smoothstep(0.45, 0.95, info.x * sign(info.z)) * (0.7 + 0.3 * sin(info.y * 1.3 - time * 7.0)));
  vUp = normal; vSide = side; vInfo = info; vPos = transformed;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
uniform float time; uniform float run; uniform float fast; uniform float glow; uniform vec3 me; uniform vec3 tone; uniform sampler2D mirror; uniform float mirrorOn; uniform mat4 mirrorMat;
varying vec3 vUp; varying vec3 vSide; varying vec3 vInfo; varying vec3 vPos;
${NOISE} ${GRADE}
// relief : grandes ondes étirées dans le sens du courant, clapot qui les croise, rides fines
float relief(vec2 p){ return noise(vec2(p.x * 1.7 + 0.4 * sin(p.y * 0.35), p.y * 0.55)) * 0.6 + noise(vec2(p.x * 4.2 - time * 0.5, p.y * 1.5 + time * 0.8)) * 0.28 + noise(vec2(p.x * 9.5 + time * 0.9, p.y * 4.2 - time)) * 0.1; }`)
      .replace("#include <map_fragment>", `
  float u = vInfo.x, lean = vInfo.z, x = u * ${(WET * R).toFixed(2)}, far = length(vViewPosition);
  // le courant glisse vers l'extérieur du virage en même temps qu'il descend
  vec2 p = vec2(x - lean * sin(vInfo.y * 0.2) * 0.4, vInfo.y - run);
  float rag = noise(vec2(vInfo.y * 0.9 - run * 0.9, sign(u) * 7.0 + time * 0.7)), edge = abs(u) + (rag - 0.5) * 0.3;
  if (edge > 1.08) discard;
  float h = relief(p), e = 0.06, sharp = 1.0 / (1.0 + far * far * 0.006), body = clamp(1.0 - u * u, 0.0, 1.0);
  float dx = (relief(p + vec2(e, 0.0)) - h) / e, dy = (relief(p + vec2(0.0, e)) - h) / e;
  vec3 upN = normalize(vUp), sideN = normalize(vSide), aheadN = normalize(cross(upN, sideN)), ripples = (sideN * dx * 0.42 + aheadN * dy * 0.36) * sharp, waterN = normalize(upN - ripples);
  // profonde au milieu, claire et transparente au bord ; caustiques au fond
  vec3 c = mix(tone, tone * vec3(0.04, 0.3, 0.4), smoothstep(0.05, 0.9, body) * 0.85 + (0.5 - h) * 0.3);
  float web = 1.0 - abs(2.0 * noise(p * vec2(2.3, 1.05) + vec2(time * 0.35, h * 1.6)) - 1.0), net = pow(web, 7.0) * (1.0 - body * 0.4) * sharp;
  // écume : aux bords, sur la crête à l'extérieur du virage, en filets qui s'allongent avec la vitesse, et le sillage du nageur
  float outer = max(0.0, u * sign(lean)) * abs(lean), bub = noise(p * vec2(5.5, 3.2) + time * 0.6) * 0.55 + noise(p * vec2(13.0, 8.0)) * 0.3 + noise(p * vec2(27.0, 17.0)) * 0.15;
  float foam = smoothstep(0.88, 1.02, edge + bub * 0.14) + smoothstep(0.52, 0.95, outer * 1.15 + bub * 0.38);
  float threads = noise(vec2(x * 6.5 + h * 1.2, p.y * mix(0.32, 0.12, fast))); foam += smoothstep(0.76, 0.88, threads) * mix(0.1, 0.38, fast) * (0.3 + 0.7 * bub);
  float behind = me.x - vInfo.y, gapx = abs(x - me.y);
  if (behind > -0.6 && behind < 13.0) { float arm = 0.42 + max(0.0, behind) * 0.13; foam += me.z * (1.0 - behind / 13.0) * (smoothstep(0.3, 0.0, abs(gapx - arm)) + smoothstep(arm, 0.0, gapx) * 0.22) * smoothstep(0.3, 0.62, bub + 0.1); }
  foam = clamp(foam * smoothstep(0.12, 0.5, bub + foam * 0.35), 0.0, 1.0);
  diffuseColor.rgb = mix(c * 0.85, mix(vec3(0.9, 0.98, 1.05), tone + 0.25, glow * 0.4), foam);
  diffuseColor.a = max(mix(0.34, 0.9, smoothstep(0.0, 0.65, body)), foam * 0.95) * smoothstep(1.08, 1.0, edge);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.05 + 0.1 * (1.0 - sharp), 0.85, foam);")
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(waterN, 0.0)).xyz);")
      .replace("#include <opaque_fragment>", `
  vec3 V = normalize(vViewPosition), toSun = directionalLights[0].direction, sunTone = directionalLights[0].color;
  // la lumière traverse les crêtes et ressort vers nous, teintée par l'eau
  float pass = pow(max(0.0, dot(V, -normalize(toSun + normal * 0.45))), 2.5) * (0.35 + h) + 0.22 * smoothstep(0.5, 0.85, h);
  outgoingLight += (tone * 0.75 + 0.05) * sunTone * pass * 0.4 * (1.0 - foam);
  outgoingLight += (tone * 0.6 + 0.3) * sunTone * net * 0.28 * (1.0 - foam);
  // miroir : l'image vue depuis l'autre côté de la surface, tordue par les vagues
  float facing = max(0.0, dot(normal, V)), fresnel = 0.03 + 0.97 * pow(1.0 - facing, 4.0);
  vec4 seen = mirrorMat * vec4(vPos, 1.0); vec2 muv = seen.xy / seen.w + vec2(dx, dy) * 0.03 * sharp;
  vec3 shine = texture2D(mirror, clamp(muv, 0.002, 0.998)).rgb;
  outgoingLight = grade(outgoingLight);
  float keep = clamp(fresnel * 1.15 + 0.1, 0.0, 0.7) * mirrorOn * (1.0 - foam) * smoothstep(0.0, 0.25, body);
  outgoingLight = mix(outgoingLight, max(shine, outgoingLight * 0.55), keep);
  diffuseColor.a = max(diffuseColor.a, min(1.0, dot(reflectedLight.directSpecular, vec3(0.4))));
  #include <opaque_fragment>`);
  };
  const at = (k: string) => geo.attributes[k] as THREE.BufferAttribute, U = new THREE.Vector3(), P = new THREE.Vector3();
  return {
    geo, mat, uniforms: u,
    /** refait l'anneau `i`, au point `s` : `wall` donne un point du tube, `right` son axe vers la droite */
    ring(i: number, s: number, track: Track, wall: (a: number, h: number, out: THREE.Vector3) => THREE.Vector3, right: THREE.Vector3) {
      const flow = track.flow(s);
      for (let j = 0; j < WCOLS; j++) {
        const k = ((j / (WCOLS - 1)) * 2 - 1) * WIDE, a = Math.max(-TOP, Math.min(TOP, flow + k * WET)), m = i * WCOLS + j;
        wall(a, 0.025 + depth(flow, a), P);
        // la surface est plate : sa normale est celle du milieu de l'eau
        U.set(0, Math.cos(flow), 0).addScaledVector(right, -Math.sin(flow));
        at("position").setXYZ(m, P.x, P.y, P.z); at("normal").setXYZ(m, U.x, U.y, U.z);
        at("side").setXYZ(m, right.x * Math.cos(flow), Math.sin(flow), right.z * Math.cos(flow));
        at("info").setXYZ(m, k, s, flow / 0.8);
      }
    },
    done() { for (const k of ["position", "normal", "side", "info"]) at(k).needsUpdate = true; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/** Réflexion planaire : la scène redessinée depuis l'autre côté de la surface de l'eau (d'après l'exemple Reflector de three.js). */
export function createMirror(size: number) {
  const target = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace }), cam = new THREE.PerspectiveCamera(), matrix = new THREE.Matrix4();
  const E = new THREE.Vector3(), V = new THREE.Vector3(), T = new THREE.Vector3(), rot = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  cam.layers.enable(1);
  return {
    texture: target.texture, matrix,
    render(gl: THREE.WebGLRenderer, scene: THREE.Scene, view: THREE.PerspectiveCamera, at: THREE.Vector3, normal: THREE.Vector3) {
      E.setFromMatrixPosition(view.matrixWorld); rot.extractRotation(view.matrixWorld);
      V.subVectors(at, E); if (V.dot(normal) > 0) return false;
      V.reflect(normal).negate().add(at);
      T.set(0, 0, -1).applyMatrix4(rot).add(E); T.subVectors(at, T).reflect(normal).negate().add(at);
      cam.position.copy(V); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal); cam.lookAt(T); cam.near = view.near; cam.far = view.far; cam.updateMatrixWorld();
      cam.projectionMatrix.copy(view.projectionMatrix);
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // on ne garde que ce qui est au-dessus de l'eau
      plane.setFromNormalAndCoplanarPoint(normal, at).applyMatrix4(cam.matrixWorldInverse);
      const m = cam.projectionMatrix.elements; clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      q.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); clip.multiplyScalar(2 / clip.dot(q));
      m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w;
      const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(target); gl.render(scene, cam); gl.setRenderTarget(null); gl.shadowMap.autoUpdate = auto;
      return true;
    },
    dispose() { target.dispose(); },
  };
}
