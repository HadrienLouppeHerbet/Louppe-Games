/**
 * La lumière de chaque carte, pour le toboggan et l'eau seulement (les dessins autocollants ne sont pas éclairés) :
 * soleil et ombres douces, ciel HDR qui éclaire et se reflète, étalonnage des couleurs.
 */
import * as THREE from "three";
import type { MapId } from "@/lib/toboggan/game";

/** `kind` : matière du tube · `clear` : translucidité, le soleil traverse la paroi · `haze` : force des rayons dans l'air */
export type Mood = {
  kind: "plastic" | "wood" | "ice" | "rock" | "tech"; clear: number;
  sun: number; power: number; env: number; haze: number;
  /** étalonnage : exposition, contraste, saturation, teinte des ombres et des lumières */
  expo: number; contrast: number; sat: number; low: number; high: number;
  /** ce qui flotte dans l'air : couleur, vitesse verticale (m/s), taille (m), brille */
  air: { color: number; rise: number; size: number; glow: boolean };
};
export const MOODS: Record<MapId, Mood> = {
  piscine: { kind: "plastic", clear: 0.35, sun: 0xfff3dc, power: 2.5, env: 0.42, haze: 0.6, expo: 0.92, contrast: 1.16, sat: 1.02, low: 0x8fb4ff, high: 0xfff3d8, air: { color: 0xffffff, rise: 0.25, size: 0.05, glow: false } },
  jungle: { kind: "wood", clear: 0, sun: 0xfff0cc, power: 2.9, env: 0.45, haze: 0.8, expo: 1.0, contrast: 1.14, sat: 1.04, low: 0x86c8a0, high: 0xfff0c0, air: { color: 0xf6ff9a, rise: 0.15, size: 0.06, glow: true } },
  pirates: { kind: "wood", clear: 0, sun: 0xffeccc, power: 3, env: 0.45, haze: 0.65, expo: 1.0, contrast: 1.14, sat: 1.05, low: 0x86b8e0, high: 0xffe6b0, air: { color: 0xffffff, rise: -0.1, size: 0.045, glow: false } },
  banquise: { kind: "ice", clear: 0.95, sun: 0xeaf6ff, power: 2, env: 0.42, haze: 0.5, expo: 0.82, contrast: 1.2, sat: 1.1, low: 0x7fb0ff, high: 0xf4fbff, air: { color: 0xffffff, rise: -1.6, size: 0.1, glow: false } },
  volcan: { kind: "rock", clear: 0, sun: 0xffe0c4, power: 3.4, env: 0.5, haze: 0.8, expo: 1.35, contrast: 1.12, sat: 1.0, low: 0xb08cff, high: 0xffd0a0, air: { color: 0xff8a2a, rise: 1.9, size: 0.08, glow: true } },
  neon: { kind: "tech", clear: 0.5, sun: 0xffd0f6, power: 2.2, env: 1.1, haze: 0.5, expo: 1.3, contrast: 1.16, sat: 1.05, low: 0x7a6cff, high: 0xffc4f4, air: { color: 0x6ff6ff, rise: 0.5, size: 0.07, glow: true } },
  espace: { kind: "tech", clear: 0.45, sun: 0xf0e2ff, power: 2.4, env: 0.7, haze: 0.45, expo: 0.98, contrast: 1.16, sat: 0.98, low: 0x8c86ff, high: 0xfff0ff, air: { color: 0xe6dcff, rise: 0.1, size: 0.06, glow: true } },
};

/** Bruit procédural partagé par la matière, l'eau et l'air. */
export const NOISE = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }`;

/** Étalonnage : exposition, courbe de film, contraste, saturation, ombres et lumières teintées. */
export const GRADE = `
uniform vec3 gradeA; uniform vec3 gradeLow; uniform vec3 gradeHigh;
vec3 grade(vec3 c){
  c *= gradeA.x; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  c = clamp((c - 0.32) * gradeA.y + 0.32, 0.0, 1.0);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(l), c, gradeA.z));
  return c * mix(mix(vec3(1.0), gradeLow, 0.2), mix(vec3(1.0), gradeHigh, 0.3), smoothstep(0.05, 0.6, l));
}`;
export function gradeUniforms(m: Mood) {
  // les teintes ne changent pas la luminosité : ramenées à une moyenne de 1
  const even = (hex: number) => { const c = new THREE.Color(hex), l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; return new THREE.Vector3(c.r / l, c.g / l, c.b / l); };
  return { gradeA: { value: new THREE.Vector3(m.expo, m.contrast, m.sat) }, gradeLow: { value: even(m.low) }, gradeHigh: { value: even(m.high) } };
}

/** Le ciel HDR : l'image du décor, ses zones claires poussées bien au-delà du blanc, des nuages, un soleil très intense. Sert d'éclairage et de reflet flou. */
export function createSky(gl: THREE.WebGLRenderer, back: THREE.Texture, sky: number, ground: number, mood: Mood) {
  const scene = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 48, 32), mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { map: { value: back }, sky: { value: new THREE.Color(sky) }, ground: { value: new THREE.Color(ground) }, sun: { value: new THREE.Color(mood.sun) } },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `precision highp float; uniform sampler2D map; uniform vec3 sky; uniform vec3 ground; uniform vec3 sun; varying vec3 vDir; ${NOISE}
void main(){
  vec3 d = normalize(vDir); float flat2 = length(d.xz), y = d.y / max(0.05, flat2) * 1.667 + 0.5;
  vec3 c = texture2D(map, vec2(atan(d.x, d.z) * 0.6366, clamp(y, 0.01, 0.99))).rgb;
  c *= 1.0 + 5.0 * pow(dot(c, vec3(0.3, 0.59, 0.11)), 4.0);
  vec3 high = sky * 1.5 + sun * 0.9 * smoothstep(0.5, 0.8, fbm(d.xz / (d.y + 0.25) * 1.8 + 4.0));
  c = mix(c, high, smoothstep(0.85, 1.25, y)); c = mix(ground * 0.5, c, smoothstep(-0.35, 0.1, y));
  float s = max(0.0, dot(d, normalize(vec3(0.25, 0.92, -0.3)))); c += sun * (pow(s, 260.0) * 70.0 + pow(s, 14.0) * 1.6);
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  scene.add(new THREE.Mesh(geo, mat));
  const maker = new THREE.PMREMGenerator(gl);
  let made: THREE.WebGLRenderTarget | null = null;
  return {
    /** à refaire quand l'image du décor est arrivée */
    make() { made?.dispose(); made = maker.fromScene(scene, 0.015, 0.1, 50); return made.texture; },
    dispose() { made?.dispose(); maker.dispose(); geo.dispose(); mat.dispose(); },
  };
}

/** Le soleil : devant à droite du nageur, pour que l'eau scintille vers nous et que les ombres viennent vers la caméra. */
export function createSun(mood: Mood) {
  const light = new THREE.DirectionalLight(mood.sun, mood.power), box = 17, dir = new THREE.Vector3(), at = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  light.castShadow = true; light.shadow.mapSize.set(1536, 1536); light.shadow.radius = 5; light.shadow.bias = -0.0012; light.shadow.normalBias = 0.06; light.shadow.intensity = 1;
  Object.assign(light.shadow.camera, { left: -box, right: box, top: box, bottom: -box, near: 1, far: 90 });
  let yaw: number | null = null;
  return {
    light, dir,
    /** `turn` : direction de la piste ; `focus` : centre de la zone qui reçoit les ombres */
    follow(turn: number, focus: THREE.Vector3, dt: number) {
      yaw = yaw === null ? turn : yaw + (turn - yaw) * Math.min(1, dt * 0.8);
      const t = yaw - 0.6; dir.set(-Math.sin(t) * 0.8, 0.6, -Math.cos(t) * 0.8).normalize();
      // calé sur les points de la carte d'ombre : le bord des ombres ne grouille pas quand on avance
      const px = (box * 2) / light.shadow.mapSize.x; X.set(-dir.z, 0, dir.x).normalize(); Y.crossVectors(dir, X);
      const x = focus.dot(X), y = focus.dot(Y);
      at.copy(focus).addScaledVector(X, Math.round(x / px) * px - x).addScaledVector(Y, Math.round(y / px) * px - y);
      light.target.position.copy(at); light.position.copy(at).addScaledVector(dir, 45); light.target.updateMatrixWorld(); light.updateMatrixWorld();
    },
    dispose() { light.dispose(); },
  };
}
