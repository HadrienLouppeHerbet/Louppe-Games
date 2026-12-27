/**
 * Course des engins : un ciel à grande plage de lumière (HDR), calculé une fois par course. Le soleil y est vraiment plus clair que le reste :
 * il éclaire les matières et se voit dans les reflets.
 */
import * as THREE from "three";

export type SkyLook = { top: number; low: number; /** direction du soleil */ sun: [number, number, number]; glow: number; /** nuages : quantité de 0 à 1 */ clouds: number; shade: number };

const FRAG = `
  varying vec3 vDir; uniform vec3 uTop, uLow, uGlow, uShade, uSun; uniform float uClouds, uDisc;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vDir); float y = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
    vec3 c = mix(uLow, uTop, pow(smoothstep(0.0, 0.5, y), 0.55));
    c += uGlow * (pow(s, 6.0) * 0.18 + pow(s, 60.0) * 0.5);
    // nuages : une couche plate au-dessus de la tête, plus serrée vers l'horizon
    vec3 p = vec3(d.xz / (y + 0.13) * 0.95, 3.7); float a = fbm(p), m = smoothstep(1.02 - uClouds * 0.62, 1.2 - uClouds * 0.5, a + 0.18 * fbm(p * 3.0));
    float lit = clamp(0.62 + (a - fbm(p + vec3(uSun.xz * 0.22, 0.05))) * 3.4, 0.0, 1.0);
    vec3 cloud = mix(uShade, vec3(1.25, 1.2, 1.12), lit) + uGlow * pow(s, 9.0) * 0.7 * (1.0 - m * 0.6);
    c = mix(c, cloud, m * smoothstep(0.015, 0.11, d.y) * 0.95);
    c += uGlow * uDisc * smoothstep(0.99925, 0.9996, s) * (1.0 - m * 0.8);
    if (d.y < 0.0) c = uLow * mix(1.0, 0.55, smoothstep(0.0, -0.5, d.y));
    gl_FragColor = vec4(c, 1.0);
  }`;

export function makeSky(gl: THREE.WebGLRenderer, look: SkyLook, size: number) {
  const sun = new THREE.Vector3(...look.sun).normalize(), u = { uTop: { value: new THREE.Color(look.top) }, uLow: { value: new THREE.Color(look.low) }, uGlow: { value: new THREE.Color(look.glow) }, uShade: { value: new THREE.Color(look.shade) }, uSun: { value: sun }, uClouds: { value: look.clouds }, uDisc: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: FRAG });
  const dome = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat), scene = new THREE.Scene(); scene.add(dome);
  const shoot = (n: number) => { const t = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter }); new THREE.CubeCamera(0.1, 50, t).update(gl, scene); return t; };
  // la lumière ambiante sans le disque du soleil (il éclaire déjà par lui-même), puis le ciel vu par le joueur, avec
  const soft = shoot(128), pm = new THREE.PMREMGenerator(gl), env = pm.fromCubemap(soft.texture); soft.dispose(); pm.dispose();
  u.uDisc.value = 30; const cube = shoot(size);
  dome.geometry.dispose(); mat.dispose();
  return { cube: cube.texture, env: env.texture, sun, dispose() { cube.dispose(); env.dispose(); } };
}
