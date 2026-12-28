/**
 * Course des engins : les matières. Un bruit calculé (jamais de fichier) donne à chaque sol ses couleurs, son relief, sa rugosité
 * et ses creux ombrés ; le même bruit donne du grain aux objets, fait passer la lumière dans les feuilles et trouble les reflets.
 */
import * as THREE from "three";

type Field = Float32Array;
type Theme = "farm" | "forest" | "snow" | "school";
const mod = (a: number, n: number) => ((a % n) + n) % n;
function random(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Bruit de Perlin sans raccord visible, plusieurs finesses ajoutées ; de 0 à 1. `sx`, `sy` : cases par côté. */
function fbm(size: number, sx: number, sy: number, octaves: number, seed: number): Field {
  const out = new Float32Array(size * size), rnd = random(seed); let gain = 1, sum = 0;
  for (let o = 0; o < octaves; o++, gain *= 0.5) {
    const cx = sx << o, cy = sy << o; if (cx > size / 2 || cy > size / 2) break;
    const gx = new Float32Array(cx * cy), gy = new Float32Array(cx * cy); sum += gain;
    for (let i = 0; i < cx * cy; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    for (let y = 0; y < size; y++) {
      const v = (y / size) * cy, y0 = Math.floor(v), fy = v - y0, y1 = (y0 + 1) % cy, wy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cx, x0 = Math.floor(u), fx = u - x0, x1 = (x0 + 1) % cx, wx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
        const a = y0 * cx + x0, b = y0 * cx + x1, c = y1 * cx + x0, d = y1 * cx + x1;
        const p = gx[a] * fx + gy[a] * fy, q = gx[b] * (fx - 1) + gy[b] * fy, r = gx[c] * fx + gy[c] * (fy - 1), s = gx[d] * (fx - 1) + gy[d] * (fy - 1);
        const top = p + (q - p) * wx, low = r + (s - r) * wx; out[y * size + x] += (top + (low - top) * wy) * gain;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, 0.5 + out[i] / sum * 1.05));
  return out;
}
/** Cailloux : 1 au milieu de chaque caillou, 0 entre deux. */
function stones(size: number, cells: number, seed: number): Field {
  const out = new Float32Array(size * size), rnd = random(seed), px = Array.from({ length: cells * cells }, rnd), py = px.map(rnd), k = cells / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x * k, v = y * k, cx = Math.floor(u), cy = Math.floor(v); let d = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = mod(cy + j, cells) * cells + mod(cx + i, cells), a = cx + i + px[c] - u, b = cy + j + py[c] - v; d = Math.min(d, a * a + b * b); }
    out[y * size + x] = Math.max(0, 1 - Math.sqrt(d) * 1.35);
  }
  return out;
}
/** Brins d'herbe : des milliers de traits dessinés, relus comme une hauteur. */
function blades(size: number, count: number): Field {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const c = cv.getContext("2d", { willReadFrequently: true })!, rnd = random(3); c.fillStyle = "#383838"; c.fillRect(0, 0, size, size); c.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const x = rnd() * size, y = rnd() * size, a = rnd() * 6.3, l = size * (0.012 + rnd() * 0.022), v = Math.round(50 + (i / count) * 120 + rnd() * 85), dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    c.strokeStyle = `rgb(${v},${v},${v})`; c.lineWidth = 1 + rnd() * 1.4;
    for (const ox of x < 24 ? [0, size] : x > size - 24 ? [0, -size] : [0]) for (const oy of y < 24 ? [0, size] : y > size - 24 ? [0, -size] : [0]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + dx * 0.6, y + oy + dy * 0.3, x + ox + dx, y + oy + dy); c.stroke(); }
  }
  const px = c.getImageData(0, 0, size, size).data; return Float32Array.from({ length: size * size }, (_, i) => px[i * 4] / 255);
}
function soften(h: Field, size: number, r: number): Field {
  const a = new Float32Array(h.length), b = new Float32Array(h.length), n = 2 * r + 1;
  for (let y = 0; y < size; y++) { let s = 0; for (let k = -r; k <= r; k++) s += h[y * size + mod(k, size)]; for (let x = 0; x < size; x++) { a[y * size + x] = s / n; s += h[y * size + mod(x + r + 1, size)] - h[y * size + mod(x - r, size)]; } }
  for (let x = 0; x < size; x++) { let s = 0; for (let k = -r; k <= r; k++) s += a[mod(k, size) * size + x]; for (let y = 0; y < size; y++) { b[y * size + x] = s / n; s += a[mod(y + r + 1, size) * size + x] - a[mod(y - r, size) * size + x]; } }
  return b;
}
function pixels(size: number, data: Uint8Array, color = false) {
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
export type Surface = { map: THREE.Texture; normalMap: THREE.Texture; /** rouge : creux ombrés ; vert : rugosité */ orm: THREE.Texture };
/** Une hauteur devient couleur, relief, rugosité et ombre des creux. */
function bake(size: number, h: Field, deep: number, color: (i: number) => number[], rough: (i: number) => number): Surface {
  const c = new Uint8Array(size * size * 4), n = new Uint8Array(size * size * 4), o = new Uint8Array(size * size * 4), flat = soften(h, size, Math.round(size / 60)), k = deep * (size / 512);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, j = i * 4, dx = (h[y * size + mod(x - 1, size)] - h[y * size + ((x + 1) % size)]) * k, dy = (h[mod(y - 1, size) * size + x] - h[((y + 1) % size) * size + x]) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    n[j] = (dx * l * 0.5 + 0.5) * 255; n[j + 1] = (dy * l * 0.5 + 0.5) * 255; n[j + 2] = (l * 0.5 + 0.5) * 255;
    const ao = Math.min(1, Math.max(0.25, 0.92 + (h[i] - flat[i]) * 2.2)), rgb = color(i);
    for (let q = 0; q < 3; q++) c[j + q] = Math.max(0, Math.min(255, rgb[q] * (0.72 + 0.28 * ao)));
    o[j] = ao * 255; o[j + 1] = Math.max(0.04, Math.min(1, rough(i))) * 255; c[j + 3] = n[j + 3] = o[j + 3] = 255;
  }
  return { map: pixels(size, c, true), normalMap: pixels(size, n), orm: pixels(size, o) };
}
const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), blend = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Relief, creux ombrés et rugosité tirés d'un dessin : ce qui est plus sombre que son entourage (joints, veines) est en creux. `rough` : rugosité des bosses, puis des creux. */
export function emboss(map: THREE.Texture, size: number, deep: number, rough: [number, number]) {
  const cv = document.createElement("canvas"), c = cv.getContext("2d", { willReadFrequently: true })!; cv.width = cv.height = size; c.drawImage(map.image as HTMLCanvasElement, 0, 0, size, size);
  const px = c.getImageData(0, 0, size, size).data, lum = Float32Array.from({ length: size * size }, (_, i) => { const j = ((size - 1 - Math.floor(i / size)) * size + (i % size)) * 4; return (px[j] * 0.3 + px[j + 1] * 0.6 + px[j + 2] * 0.1) / 255; }); // l'image est lue de bas en haut
  const wide = soften(lum, size, Math.round(size / 28)), fine = fbm(size, 24, 24, 3, 41), h = lum.map((v, i) => 0.6 + Math.max(-0.3, Math.min(0.12, v - wide[i])) + (fine[i] - 0.5) * 0.05);
  const { normalMap, orm } = bake(size, h, deep, () => [0, 0, 0], (i) => rough[0] + (rough[1] - rough[0]) * step(0.58, 0.42, h[i]) + (fine[i] - 0.5) * 0.16); return { normalMap, orm };
}

/** Herbe ou neige, autour de la piste. */
export function meadow(size: number, theme: Theme, pal: string[]): Surface {
  const p = pal.map(rgb), wide = fbm(size, 3, 3, 4, 11);
  if (theme === "snow") { const h = fbm(size, 4, 4, 6, 5), fine = fbm(size, 48, 48, 2, 6), all = h.map((v, i) => v * 0.85 + fine[i] * 0.12); return bake(size, all, 9, (i) => blend(p[3], p[4], step(0.3, 0.62, h[i])), (i) => 0.62 + fine[i] * 0.35); }
  const b = blades(size, size * 26), h = b.map((v, i) => v * 0.75 + wide[i] * 0.25);
  const dry = theme === "forest" ? [122, 98, 52] : [196, 190, 92];
  return bake(size, h, 3.2, (i) => blend(blend(blend(p[3], p[1], b[i] * 1.4), p[4], step(0.55, 0.95, b[i])), dry, step(0.6, 0.78, wide[i]) * 0.35), (i) => 0.95 - b[i] * 0.25);
}
/** La piste : terre, neige tassée ou bitume ; `u` en travers (deux ornières), `v` le long. */
export function road(size: number, theme: Theme, pal: string[], rut: string): Surface {
  const p = pal.map(rgb), dark = rgb(rut.slice(0, 7)), wide = fbm(size, 3, 2, 5, 21), fine = fbm(size, 40, 24, 3, 22), h = new Float32Array(size * size), track = new Float32Array(size * size), rock = stones(size, theme === "school" ? 70 : 34, 23), tar = theme === "school", snow = theme === "snow";
  const line = tar ? fbm(size, 4, 3, 4, 24) : null, crack = (i: number) => (line ? step(0.0045, 0.0005, Math.abs(line[i] - 0.5)) : 0);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, u = x / size, wob = (wide[i] - 0.5) * 0.03, d = Math.min(Math.abs(u + wob - 0.293), Math.abs(u + wob - 0.707)), inRut = step(0.075, 0.03, d); track[i] = inRut;
    // crampons des pneus dans les ornières
    const chevron = !tar && inRut > 0.2 ? step(0.35, 0.6, Math.abs((((y / size) * 26 + d * 24) % 1) - 0.5) * 2) * inRut * 0.16 : 0;
    const pebble = tar ? rock[i] * 0.35 : step(0.52, 0.9, rock[i]) * (snow ? 0.08 : 0.42) * (1 - inRut * 0.8);
    h[i] = wide[i] * 0.45 + fine[i] * (snow ? 0.1 : 0.22) + pebble - inRut * (tar ? 0.02 : 0.2) + chevron - crack(i) * 0.25;
  }
  return bake(size, h, tar ? 1.7 : snow ? 4.5 : 6, (i) => {
    let c = blend(p[1], p[4], step(0.25, 0.8, wide[i] * 0.6 + fine[i] * 0.4)); if (!tar && !snow) c = blend(c, [226, 205, 172], step(0.62, 0.95, rock[i]) * 0.45 * (1 - track[i]));
    if (tar) c = blend(c, p[3], rock[i] * 0.5); return blend(blend(c, dark, track[i] * (tar ? 0.25 : 0.5)), [40, 40, 44], crack(i) * 0.45);
  }, (i) => (snow ? 0.62 - track[i] * 0.3 + fine[i] * 0.2 : tar ? 0.72 + fine[i] * 0.25 : 0.9 - track[i] * 0.22 + fine[i] * 0.1));
}
/** Quatre bruits dans une seule image : nuages, grain fin, écailles (feuilles, crépi), veines. */
export function grain(size: number) {
  const a = fbm(size, 4, 4, 5, 31), b = fbm(size, 24, 24, 3, 32), c = stones(size, 22, 33), d = fbm(size, 6, 6, 4, 34), px = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { px[i * 4] = a[i] * 255; px[i * 4 + 1] = b[i] * 255; px[i * 4 + 2] = c[i] * 255; px[i * 4 + 3] = Math.min(1, Math.abs(d[i] - 0.5) * 6) * 255; }
  return pixels(size, px);
}

// --- matières

/** Réglages communs à toutes les matières, mis à jour à chaque image. */
export type Shared = { uGrain: { value: THREE.Texture | null }; uNow: { value: number }; tMirror: { value: THREE.Texture | null }; uMirror: { value: THREE.Matrix4 }; /** plan du miroir : point et force ; pente ; rayon */ uSpot: { value: THREE.Vector4 }; uSlope: { value: THREE.Vector4 } };
export const shared = (): Shared => ({ uGrain: { value: null }, uNow: { value: 0 }, tMirror: { value: null }, uMirror: { value: new THREE.Matrix4() }, uSpot: { value: new THREE.Vector4() }, uSlope: { value: new THREE.Vector4(0, 1, 0, 1) } });

const PLACE = `#include <project_vertex>
  vec4 kPlace = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    kPlace = instanceMatrix * kPlace;
  #endif
  vPlace = (modelMatrix * kPlace).xyz;`;
export function patch(mat: THREE.MeshStandardMaterial, u: Shared, key: string, head: string, surface: string, light = "") {
  mat.customProgramCacheKey = () => "kart-" + key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPlace;").replace("#include <project_vertex>", PLACE);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPlace; uniform sampler2D uGrain; uniform float uNow; ${head}
      vec3 relief(vec3 n, float h, vec3 p) { vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float d = dot(dx, a); return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b)); }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);\n${surface}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${light}`);
  };
  return mat;
}

export type Kind = "solid" | "leaf" | "cloth" | "snow" | "rock";
/** Objets peints : grain, relief et rugosité sans dessin plaqué. Feuilles, toiles et neige laissent passer la lumière du soleil. */
export function painted(u: Shared, kind: Kind) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, fog: kind !== "rock" });
  const zoom = kind === "rock" ? "0.0065" : kind === "leaf" ? "0.3" : "0.42", bump = { solid: 0.035, leaf: 0.22, cloth: 0.012, snow: 0.05, rock: 6 }[kind].toFixed(3);
  const surface = `
    vec3 kA = abs(wN); vec2 kUv = kA.y > max(kA.x, kA.z) ? vPlace.xz : kA.x > kA.z ? vPlace.zy : vPlace.xy;
    vec4 kG = texture2D(uGrain, kUv * ${zoom}), kF = texture2D(uGrain, kUv * ${zoom} * 3.7 + 0.31);
    float kH = ${kind === "leaf" ? "kG.b * 0.7 + kF.b * 0.35" : kind === "rock" ? "kG.r + kF.a * 0.25" : "kF.g * 0.7 + kG.r * 0.5"};
    diffuseColor.rgb *= ${kind === "leaf" ? "0.62 + 0.62 * kH" : kind === "snow" ? "0.94 + 0.1 * kH" : "0.8 + 0.34 * kH"};
    roughnessFactor = clamp(roughnessFactor + (kF.g - 0.5) * 0.5, 0.3, 1.0);
    normal = relief(normal, kH * ${bump}, -vViewPosition);
    ${kind === "rock" ? "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), smoothstep(40.0, 50.0, vPlace.y + (kG.r - 0.5) * 34.0) * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.7, 0.78), smoothstep(34.0, -8.0, vPlace.y) * 0.45);" : ""}`;
  // lumière qui traverse : plus forte quand on regarde vers le soleil
  const thin = { leaf: "smoothstep(0.015, 0.09, vColor.g - max(vColor.r, vColor.b)) * vec3(1.25, 1.35, 0.35)", cloth: "vec3(1.0, 0.86, 0.6)", snow: "vec3(0.28, 0.42, 0.6)" }[kind as string];
  return patch(m, u, "peint-" + kind, "", surface, thin && `
    #if NUM_DIR_LIGHTS > 0
      vec3 kL = directionalLights[0].direction; float kBack = pow(saturate(dot(geometryViewDir, -normalize(kL + geometryNormal * 0.35))), 3.0), kWrap = saturate(0.45 - 0.55 * dot(geometryNormal, kL));
      reflectedLight.directDiffuse += diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * (kBack * 1.6 + kWrap * 0.38) * ${thin};
    #endif`);
}
/** Sol dessiné par `bake`, avec de grandes taches qui cassent la répétition. */
export function soil(u: Shared, s: Surface, bump = 1) {
  const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.orm, aoMap: s.orm, metalness: 0, roughness: 1 }); m.normalScale.setScalar(bump);
  return patch(m, u, "sol", "", `vec4 kBig = texture2D(uGrain, vPlace.xz * 0.011), kMid = texture2D(uGrain, vPlace.xz * 0.047 + 0.4); diffuseColor.rgb *= 0.72 + 0.3 * kBig.r + 0.26 * kMid.r;`);
}
/** Surface qui reflète la course (rivière, flaque, glace, sol ciré). `wave` : vaguelettes ; `base` : reflet vu de dessus ; `wax` : parquet ciré, reflet flou et discret, sans éclat du soleil (on est à l'intérieur). */
export function mirror(u: Shared, m: THREE.MeshStandardMaterial, wave: number, base: number, flow = 0, wax = false) {
  m.userData.mirror = true;
  return patch(m, u, `miroir-${wave}-${base}-${flow}-${wax}`, "uniform sampler2D tMirror; uniform mat4 uMirror; uniform vec4 uSpot, uSlope;", `
    vec2 kUv = vPlace.xz * 0.16, kGo = vec2(uNow * 0.05, uNow * 0.032) * ${flow.toFixed(2)};
    float kH = texture2D(uGrain, kUv + kGo).r + texture2D(uGrain, kUv * 2.3 - kGo * 1.6).r * 0.5;
    float kX = texture2D(uGrain, kUv + kGo + vec2(0.012, 0.0)).r + texture2D(uGrain, kUv * 2.3 - kGo * 1.6 + vec2(0.0276, 0.0)).r * 0.5, kZ = texture2D(uGrain, kUv + kGo + vec2(0.0, 0.012)).r + texture2D(uGrain, kUv * 2.3 - kGo * 1.6 + vec2(0.0, 0.0276)).r * 0.5;
    vec2 kT = vec2(kH - kX, kH - kZ) * ${wave.toFixed(3)};
    normal = normalize(normal + (viewMatrix * vec4(kT.x, 0.0, kT.y, 0.0)).xyz);
    ${flow ? "diffuseColor.rgb *= 0.75 + 0.35 * kH; diffuseColor.rgb += smoothstep(1.02, 1.2, kH) * 0.3;" : "diffuseColor.rgb *= 0.85 + 0.2 * kH;"}`, `
    float kFr = ${base.toFixed(3)} + ${(wax ? 0.42 : 1 - base).toFixed(3)} * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 4.0);
    vec3 kFrom = vPlace - uSpot.xyz; float kOn = uSpot.w * smoothstep(0.7, 0.25, abs(dot(kFrom, uSlope.xyz))) * smoothstep(uSlope.w, uSlope.w * 0.85, length(kFrom.xz));
    vec4 kM = uMirror * vec4(vPlace, 1.0); vec2 kAt = kM.xy / kM.w + kT * 0.22;
    ${wax ? `vec3 kSee = vec3(0.0); float kDice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
    for (int i = 0; i < 8; i++) { float a = kDice + float(i) * 2.4, d = sqrt((float(i) + 0.5) / 8.0); kSee += min(texture2D(tMirror, clamp(kAt + vec2(cos(a) * 0.008, sin(a) * 0.022) * d, 0.002, 0.998)).rgb, vec3(1.0)) * 0.125; }
    reflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.25;` : "vec3 kSee = min(texture2D(tMirror, clamp(kAt, 0.002, 0.998)).rgb, vec3(4.0));"}
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, kSee * kFr, kOn); reflectedLight.indirectDiffuse *= 1.0 - kFr * 0.6 * kOn;`);
}
