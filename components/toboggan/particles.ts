/** Particules : gouttes translucides qui accrochent la lumière, brume d'eau, et ce qui flotte dans l'air de chaque carte (neige, braises, pollen…). */
import * as THREE from "three";
import { NOISE, type Mood } from "./light";

const DROPS = 190, MIST = 60, ALL = DROPS + MIST, MOTES = 130;
export function createParticles(tone: number, mood: Mood) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(ALL * 3).fill(-9999), look = new Float32Array(ALL * 3), vel = new Float32Array(ALL * 3), life = new Float32Array(ALL), span = new Float32Array(ALL).fill(1), size = new Float32Array(ALL);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute("look", new THREE.BufferAttribute(look, 3).setUsage(THREE.DynamicDrawUsage));
  const scale = { value: 500 }, time = { value: 0 }, hub = { value: new THREE.Vector3() };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { scale, tone: { value: new THREE.Color(tone) }, sun: { value: new THREE.Color(mood.sun) } },
    // look : x = taille (m), y = opacité, z = 0 goutte / sinon brume (graine)
    vertexShader: "attribute vec3 look; uniform float scale; varying vec3 vLook; void main(){ vLook = look; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(260.0, look.x * scale / max(0.3, -m.z)); }",
    fragmentShader: `precision highp float; uniform vec3 tone; uniform vec3 sun; varying vec3 vLook; ${NOISE}
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
  if (vLook.z < 0.5) { // une bille d'eau : bord sombre, cœur clair (le ciel à l'envers), éclat net
    float rim = smoothstep(0.55, 1.0, r); vec3 c = mix(mix(vec3(1.0), tone, 0.35 + 0.4 * p.y), tone * 0.45, rim * 0.6) + sun * smoothstep(0.32, 0.12, length(p - vec2(0.32, -0.38)));
    gl_FragColor = vec4(c, vLook.y * smoothstep(1.0, 0.86, r) * (0.5 + 0.4 * rim + 0.5 * smoothstep(0.32, 0.12, length(p - vec2(0.32, -0.38)))));
  } else gl_FragColor = vec4(mix(vec3(1.0), sun, 0.4), vLook.y * pow(1.0 - r, 1.6) * (0.35 + 0.9 * noise(p * 2.6 + vLook.z * 13.0)));
  #include <colorspace_fragment>
}`,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 7;

  // l'air : des points semés dans une boîte qui suit la caméra ; tout se calcule sur la carte graphique
  const airGeo = new THREE.BufferGeometry(), seeds = new Float32Array(MOTES * 3).map(() => Math.random()); airGeo.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
  const airMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: mood.air.glow ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { scale, time, hub, tone: { value: new THREE.Color(mood.air.color) }, rise: { value: mood.air.rise }, size: { value: mood.air.size }, glow: { value: mood.air.glow ? 1 : 0 } },
    vertexShader: `uniform float scale; uniform float time; uniform float rise; uniform float size; uniform vec3 hub; varying float vA;
void main(){ vec3 box = vec3(26.0, 13.0, 34.0), p = position * box + vec3(sin(time * 0.7 + position.y * 40.0) * 0.5, time * rise * (0.6 + position.x), cos(time * 0.5 + position.x * 40.0) * 0.5); p = mod(p - hub, box) - box * 0.5 + hub;
  vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(40.0, size * (0.5 + position.z) * scale / max(0.3, -m.z)); vA = smoothstep(1.5, 4.0, -m.z) * smoothstep(20.0, 11.0, -m.z) * (0.55 + 0.45 * sin(time * 3.0 + position.x * 90.0)); }`,
    fragmentShader: "precision highp float; uniform vec3 tone; uniform float glow; varying float vA; void main(){ float r = length(gl_PointCoord * 2.0 - 1.0), a = mix(smoothstep(1.0, 0.45, r) * 0.8, pow(max(0.0, 1.0 - r), 2.0) * 1.6, glow); gl_FragColor = vec4(tone, a * vA);\n#include <colorspace_fragment>\n}",
  });
  const air = new THREE.Points(airGeo, airMat); air.frustumCulled = false; air.renderOrder = 5;
  let nd = 0, nm = 0;
  const born = (i: number, at: THREE.Vector3, vx: number, vy: number, vz: number, big: number, last: number) => { pos.set([at.x, at.y, at.z], i * 3); vel.set([vx, vy, vz], i * 3); size[i] = big; life[i] = span[i] = last; };
  return {
    points, air, scale,
    drop(at: THREE.Vector3, vx: number, vy: number, vz: number) { nd = (nd + 1) % DROPS; born(nd, at, vx, vy, vz, 0.035 + Math.random() ** 2 * 0.12, 0.35 + Math.random() * 0.4); },
    mist(at: THREE.Vector3, vx: number, vy: number, vz: number, big = 0.7) { nm = (nm + 1) % MIST; born(DROPS + nm, at, vx, vy, vz, big * (0.7 + Math.random() * 0.6), 0.5 + Math.random() * 0.35); },
    step(dt: number, t: number, eye: THREE.Vector3) {
      time.value = t; hub.value.copy(eye);
      for (let i = 0; i < ALL; i++) {
        if (life[i] <= 0) { pos[i * 3 + 1] = -9999; look[i * 3 + 1] = 0; continue; }
        const mist = i >= DROPS; life[i] -= dt; vel[i * 3 + 1] -= (mist ? 1.5 : 11) * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
        const age = 1 - Math.max(0, life[i]) / span[i];
        look[i * 3] = size[i] * (mist ? 0.6 + age * 1.6 : 1); look[i * 3 + 1] = mist ? 0.34 * (1 - age) * Math.min(1, age * 8) : Math.min(1, (1 - age) * 4); look[i * 3 + 2] = mist ? 1 + (i % 17) : 0;
      }
      geo.attributes.position.needsUpdate = geo.attributes.look.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); airGeo.dispose(); airMat.dispose(); },
  };
}
