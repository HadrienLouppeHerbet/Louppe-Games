/**
 * L'objectif : flou de mouvement (chaque point de l'image est étiré le long de son vrai déplacement depuis l'image d'avant),
 * lumière volumétrique (rayons du soleil coupés par ce qui passe devant le ciel), voile d'air au loin, traits de vitesse.
 * Le nageur est dessiné après, donc toujours net.
 */
import * as THREE from "three";
import { NOISE } from "./light";

const FULL = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
export function createLens(gl: THREE.WebGLRenderer, sunTone: number, haze: number) {
  const target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, colorSpace: THREE.SRGBColorSpace, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const shafts = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), geo = new THREE.PlaneGeometry(2, 2);
  const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => { const m = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: FULL, fragmentShader }), s = new THREE.Scene(), q = new THREE.Mesh(geo, m); q.frustumCulled = false; s.add(q); return { m, s }; };
  const sun = { value: new THREE.Vector3(0.7, 1.2, 1) }, time = { value: 0 }, ratio = { value: 1 };
  const a = pass({ depth: { value: target.depthTexture }, map: { value: target.texture }, sun, time, ratio }, `precision highp float; uniform highp sampler2D depth; uniform sampler2D map; uniform vec3 sun; uniform float time; uniform float ratio; varying vec2 vUv; ${NOISE}
void main(){
  // on remonte vers le soleil en comptant le ciel visible ; l'air est inégal, d'où des faisceaux
  vec2 way = sun.xy - vUv; float jump = hash(gl_FragCoord.xy), sum = 0.0, all = 0.0;
  for (int i = 0; i < 28; i++) { float k = (float(i) + jump) / 28.0, w = 1.0 - k * 0.8; vec2 q = vUv + way * k; if (q.y > 1.0 || q.x < 0.0 || q.x > 1.0) { sum += w * 0.75; all += w; continue; } sum += w * step(0.99999, texture2D(depth, q).r) * (0.45 + 0.55 * dot(texture2D(map, q).rgb, vec3(0.33))); all += w; }
  float turn = atan(way.y, way.x * ratio), beams = 0.45 + 0.8 * smoothstep(0.3, 0.8, noise(vec2(turn * 9.0, time * 0.25)) * 0.6 + noise(vec2(turn * 23.0 + 5.0, time * 0.4)) * 0.4);
  gl_FragColor = vec4(vec3(pow(sum / all, 1.5) * beams * exp(-length(way * vec2(ratio, 1.0)) * 1.1) * sun.z), 1.0);
}`);
  const u = { map: { value: target.texture }, depth: { value: target.depthTexture }, rays: { value: shafts.texture }, back: { value: new THREE.Matrix4() }, was: { value: new THREE.Matrix4() }, ratio, time, sun, tone: { value: new THREE.Color(sunTone) }, haze: { value: haze }, shutter: { value: 0 }, lines: { value: 0 }, near: { value: 0.3 }, farZ: { value: 1200 } };
  const b = pass(u, `precision highp float; uniform sampler2D map; uniform highp sampler2D depth; uniform sampler2D rays; uniform mat4 back; uniform mat4 was; uniform float ratio; uniform float time; uniform vec3 sun; uniform vec3 tone; uniform float haze; uniform float shutter; uniform float lines; uniform float near; uniform float farZ; varying vec2 vUv; ${NOISE}
float dice(float x){ return fract(sin(x * 127.1) * 43758.5453); }
void main(){
  float z = texture2D(depth, vUv).r; vec4 w = back * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0), o = was * vec4(w.xyz / w.w, 1.0);
  vec2 go = vec2(0.0); if (o.w > 0.0) go = (vUv - (o.xy / o.w * 0.5 + 0.5)) * shutter; float l = length(go); if (l > 0.075) go *= 0.075 / l;
  float j = hash(gl_FragCoord.xy + fract(time) * 61.0); vec3 c = vec3(0.0);
  for (int i = 0; i < 12; i++) c += texture2D(map, clamp(vUv - go * ((float(i) + j) / 12.0 - 0.5), 0.001, 0.999)).rgb;
  c /= 12.0;
  float dist = near * farZ / (farZ - z * (farZ - near)), air = z > 0.99999 ? 0.0 : 1.0 - exp(-dist * 0.0035);
  c = mix(c, tone * 0.9, air * 0.16 * haze);
  c += (1.0 - c * 0.7) * tone * max(0.0, texture2D(rays, vUv).r - 0.16) * haze * 1.05;
  vec2 d = vUv - 0.5, q = vec2(d.x * ratio, d.y); float far = length(q) / length(vec2(max(1.0, ratio), 1.0));
  float turn = atan(q.y, q.x) * 26.0, slot = floor(turn), beat = floor(time * 14.0 + dice(slot) * 9.0), on = step(0.8, dice(slot + beat * 3.7)), thin = smoothstep(0.5, 0.0, abs(fract(turn) - 0.5) * (1.6 + dice(slot * 2.0) * 3.0));
  c = mix(c, vec3(1.0), on * thin * lines * smoothstep(0.42, 0.8, far + dice(beat + slot) * 0.1));
  c *= 1.0 - 0.2 * smoothstep(0.45, 1.05, far);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`);
  const now = new THREE.Matrix4(), old = new THREE.Matrix4(), S = new THREE.Vector3(); let seen = false;
  return {
    uniforms: u, raysOn: true,
    resize(w: number, h: number, dense: number) { const W = Math.round(w * dense), H = Math.round(h * dense); target.setSize(W, H); shafts.setSize(Math.max(2, W >> 2), Math.max(2, H >> 2)); ratio.value = w / h; seen = false; },
    /** `sharp` : calque dessiné après coup · `open` : durée d'obturation, en images de 1/60 s */
    render(world: THREE.Scene, view: THREE.PerspectiveCamera, sharp: number, toSun: THREE.Vector3, open: number, dt: number) {
      view.updateMatrixWorld(); now.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
      u.was.value.copy(seen ? old : now); u.back.value.copy(now).invert(); old.copy(now); seen = true;
      u.shutter.value = open / Math.max(0.5, dt * 60); u.near.value = view.near; u.farZ.value = view.far;
      // direction du soleil à l'écran ; derrière nous, pas de rayons
      S.copy(toSun).transformDirection(view.matrixWorldInverse); const ahead = Math.max(0, -S.z), p = view.projectionMatrix.elements;
      sun.value.set((S.x * p[0]) / Math.max(0.15, ahead) / 2 + 0.5, (S.y * p[5]) / Math.max(0.15, ahead) / 2 + 0.5, Math.min(1, ahead * 2));
      view.layers.set(0); gl.setRenderTarget(target); gl.render(world, view);
      if (this.raysOn) { gl.setRenderTarget(shafts); gl.render(a.s, cam); } else { gl.setRenderTarget(shafts); gl.setClearAlpha(1); gl.clear(); }
      gl.setRenderTarget(null); gl.render(b.s, cam);
      const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false;
      view.layers.set(sharp); gl.autoClear = false; gl.clearDepth(); gl.render(world, view); gl.autoClear = true; gl.shadowMap.autoUpdate = auto;
    },
    dispose() { target.depthTexture?.dispose(); target.dispose(); shafts.dispose(); geo.dispose(); a.m.dispose(); b.m.dispose(); },
  };
}
