/**
 * La rue des animaux : la lumière et les matières de la belle image. Chaque matière simple a une version complète (grain, relief, rugosité,
 * lumière qui traverse feuilles et toiles, reflets discrets des sols cirés) ; l'affichage « Légère » garde les matières simples.
 */
import * as THREE from "three";
import type { Grade, Level, Scope } from "@/components/kart/post";
import type { SkyLook } from "@/components/kart/sky";
import { emboss, mirror, patch, soil, type Shared } from "@/components/kart/surface";
import type { Place } from "@/lib/animalerie/game";

/** Direction du soleil : devant, un peu à gauche ; les ombres partent vers le fond à droite. */
export const SUN = new THREE.Vector3(-10, 18, 8).normalize();
export const SKY: SkyLook = { top: 0x4a93d8, low: 0xe2ecee, sun: [SUN.x, SUN.y, SUN.z], glow: 0xffe2b0, clouds: 0.5, shade: 0xa9bbcd };
/** Vue de dessus : l'air éclairé n'est compté que près du sol, et seules les personnes proches échappent au flou. */
export const SCOPE: Scope = { top: 6, fall: 0.22, deep: 9, mid: [0, 1, 0], half: [0.75, 1.15, 0.75] };
/** Couleurs de chaque lieu. */
export const GRADES: Record<Place | "rue", Grade> = {
  rue: { dark: [0, 0.004, 0.02], light: [0.02, 0.01, -0.014], contrast: 0.2, vivid: 0.16, mist: 1 },
  animalerie: { dark: [0.006, 0.004, 0.012], light: [0.016, 0.01, -0.012], contrast: 0.18, vivid: 0.16, mist: 1 },
  salon: { dark: [0.01, 0, 0.02], light: [0.012, 0.002, 0.008], contrast: 0.16, vivid: 0.14, mist: 1 },
  elevage: { dark: [0, 0.008, 0.014], light: [0.026, 0.016, -0.02], contrast: 0.22, vivid: 0.18, mist: 1 },
};
/** Du plus beau (HD) au plus simple ; les deux derniers sont sans effets, comme « Légère ». */
export const LEVELS: Level[] = [
  { ratio: 2, scale: 1, samples: 4, ao: 12, rays: 10, mirror: 0.5, shadow: 3072, bloom: true, post: true, plain: false, keep: 1 },
  { ratio: 1.5, scale: 1, samples: 0, ao: 6, rays: 5, mirror: 0.35, shadow: 1536, bloom: true, post: true, plain: false, keep: 1 },
  { ratio: 1.25, scale: 0.85, samples: 0, ao: 5, rays: 5, mirror: 0, shadow: 1536, bloom: true, post: true, plain: false, keep: 0.7 },
  { ratio: 1, scale: 0.85, samples: 0, ao: 0, rays: 0, mirror: 0, shadow: 1024, bloom: false, post: true, plain: false, keep: 0.5 },
  { ratio: 1, scale: 1, samples: 0, ao: 0, rays: 0, mirror: 0, shadow: 0, bloom: false, post: false, plain: true, keep: 0.4 },
  { ratio: 0.85, scale: 1, samples: 0, ao: 0, rays: 0, mirror: 0, shadow: 0, bloom: false, post: false, plain: true, keep: 0.3 },
];

/** Matière mate : du ciel, on ne garde que la lumière douce (le reflet, invisible sur du mat, coûte cher). */
const dull = <T extends THREE.Material>(m: T) => { const base = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_maps>", "#if defined(USE_ENVMAP) && defined(RE_IndirectDiffuse)\n irradiance += getIBLIrradiance(geometryNormal);\n#endif"); }; return m; };

/** Ce qu'une matière simple dit de sa version complète. `relief` : profondeur, rugosité des bosses et des creux ; `key` : même dessin, même relief ; `wax` : force du reflet ; `soil` : sol du dehors, avec de grandes taches. */
export type Notes = { relief?: [number, number, number]; key?: string; wax?: number; soil?: boolean; rough?: number; /** rang de dessin d'un sol : dessiné après ce qui le cache, il n'est calculé que là où on le voit */ under?: number };
export const note = <T extends THREE.Material>(m: T, n: Notes) => { Object.assign(m.userData, n); return m; };

export function matter(u: Shared, size: number) {
  const reliefs = new Map<string, ReturnType<typeof emboss>>();
  /** Objets peints : le grain est accroché à l'objet, il ne glisse pas quand l'animal ou la personne avance. */
  function solid(kind: string) {
    const gloss = kind === "gloss", cloth = kind === "cloth", water = kind === "water";
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: gloss ? 0.34 : water ? 0.06 : 0.84, metalness: gloss ? 0.1 : 0, side: gloss ? THREE.DoubleSide : THREE.FrontSide });
    patch(m, u, "x", "varying vec3 vSide;", water ? `
      vec2 kUv = vPlace.xz * 0.3, kGo = vec2(uNow * 0.09, uNow * 0.06); float kA = texture2D(uGrain, kUv + kGo).r + texture2D(uGrain, kUv * 2.1 - kGo).r * 0.6;
      normal = relief(normal, kA * 0.22, -vViewPosition); diffuseColor.rgb *= 0.78 + 0.3 * kA; diffuseColor.rgb += smoothstep(0.93, 1.12, kA) * 0.3;` : `
      vec3 kA = abs(vSide); vec2 kUv = kA.y > max(kA.x, kA.z) ? vPlace.xz : kA.x > kA.z ? vPlace.zy : vPlace.xy;
      vec4 kG = texture2D(uGrain, kUv * 0.55), kF = texture2D(uGrain, kUv * 1.9 + 0.31); float kLeaf = ${kind !== "matte" ? "0.0" : "smoothstep(0.34, 0.6, (vColor.g - max(vColor.r, vColor.b)) / max(vColor.g, 0.02))"};
      float kH = mix(kF.g * 0.6 + kG.r * 0.5, kF.b * 0.55 + kG.b * 0.5, kLeaf);
      diffuseColor.rgb *= ${gloss ? "0.95 + 0.09 * kH" : "mix(0.86 + 0.25 * kH, 0.66 + 0.62 * kH, kLeaf)"};
      roughnessFactor = clamp(roughnessFactor + (kF.g - 0.5) * ${gloss ? "0.35" : "0.45"} + (kG.r - 0.5) * 0.2, 0.12, 1.0);
      ${gloss ? "" : `normal = relief(normal, kH * mix(${cloth ? "0.012" : "0.02"}, 0.1, kLeaf), -vViewPosition);`}`,
    // la lumière du soleil passe à travers les feuilles et les toiles : leur côté à l'ombre reste clair et coloré
    gloss || water ? "" : `
      #if NUM_DIR_LIGHTS > 0
        vec3 kL = directionalLights[0].direction; float kWrap = saturate(0.5 - 0.6 * dot(geometryNormal, kL)), kBack = pow(saturate(dot(geometryViewDir, -normalize(kL + geometryNormal * 0.35))), 3.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * (kWrap * 0.5 + kBack * 1.4) * ${cloth ? "vec3(1.0, 0.86, 0.66)" : "kLeaf * vec3(1.15, 1.25, 0.4)"};
      #endif`);
    const base = m.onBeforeCompile; m.customProgramCacheKey = () => "animaux-" + kind;
    m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.vertexShader = s.vertexShader.replace("varying vec3 vPlace;", "varying vec3 vPlace, vSide;").replace("vPlace = (modelMatrix * kPlace).xyz;", "vPlace = transformed; vSide = objectNormal;"); };
    return gloss || water ? m : dull(m);
  }
  /** Murs, tapis, panneaux : leur dessin, avec un grain et un relief légers. */
  const drawn = (m: THREE.MeshStandardMaterial) => dull(patch(m, u, "dessin", "", `
      vec3 kA = abs(wN); vec2 kUv = kA.y > max(kA.x, kA.z) ? vPlace.xz : kA.x > kA.z ? vPlace.zy : vPlace.xy; vec4 kG = texture2D(uGrain, kUv * 0.3), kF = texture2D(uGrain, kUv * 1.3 + 0.31);
      float kLeaf = smoothstep(0.06, 0.2, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)), kH = mix(kF.g * 0.6 + kG.r * 0.5, kF.b * 0.6 + kF.g * 0.5, kLeaf);
      diffuseColor.rgb *= mix(0.92 + 0.14 * kH, 0.72 + 0.5 * kH, kLeaf); roughnessFactor = clamp(roughnessFactor + (kF.g - 0.5) * 0.4, 0.2, 1.0); normal = relief(normal, kH * mix(0.014, 0.06, kLeaf), -vViewPosition);`));
  /** Version complète d'une matière simple (faite une seule fois). */
  function rich(m: THREE.Material): THREE.Material {
    if (m.userData.hi) return m.userData.hi;
    const n = m.userData as Notes & { kind?: string }, l = m as THREE.MeshLambertMaterial; let hi: THREE.Material = m;
    if (n.kind === "glow") hi = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.4, 2.1, 1.7) }); // plus clair que blanc : le halo s'allume
    else if (n.kind === "glass") hi = new THREE.MeshStandardMaterial({ color: 0xd8f2ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
    else if (n.kind) hi = solid(n.kind);
    else if (l.isMeshLambertMaterial) {
      const s = new THREE.MeshStandardMaterial({ map: l.map, color: l.color, side: l.side, transparent: l.transparent, depthWrite: l.depthWrite, roughness: n.rough ?? 0.78 });
      if (n.relief && l.map) {
        const key = n.key ?? l.map.uuid; if (!reliefs.has(key)) reliefs.set(key, emboss(l.map, size, n.relief[0], [n.relief[1], n.relief[2]]));
        const r = reliefs.get(key)!, copy = (t: THREE.Texture) => { const c = t.clone(); c.repeat.copy(l.map!.repeat); c.needsUpdate = true; return c; };
        s.normalMap = copy(r.normalMap); s.roughnessMap = s.aoMap = copy(r.orm); s.roughness = 1;
      }
      if (n.soil && s.normalMap) { hi = dull(soil(u, { map: s.map!, normalMap: s.normalMap, orm: s.roughnessMap! })); hi.customProgramCacheKey = () => "animaux-sol"; (hi as THREE.MeshStandardMaterial).color.copy(l.color); s.dispose(); } else hi = n.wax ? dull(mirror(u, s, 0.02, n.wax, 0, true)) : drawn(s);
    }
    return (m.userData.hi = hi);
  }
  return {
    /** Met à tout un groupe ses matières simples (`plain`) ou complètes. */
    dress(o: THREE.Object3D, plain: boolean) {
      o.traverse((x) => { const m = x as THREE.Mesh; if (!m.isMesh || Array.isArray(m.material)) return; const low = (m.userData.low ??= m.material) as THREE.Material; m.material = plain ? low : rich(low); if (low.userData.wax !== undefined) m.layers.set(1); if (low.userData.under) m.renderOrder = low.userData.under; });
    },
    /** Libère les matières propres à un objet, dessins compris. */
    drop(m: THREE.Mesh) {
      const low = (m.userData.low ?? m.material) as THREE.Material;
      for (const x of [low, low.userData.hi as THREE.Material | undefined]) if (x) { for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose(); x.dispose(); }
    },
    dispose() { for (const r of reliefs.values()) { r.normalMap.dispose(); r.orm.dispose(); } },
  };
}

/** Rayon de soleil qui entre par une fenêtre du mur de gauche, et sa tache claire au sol. */
export function beams(list: { x: number; y: number; z: number }[], mat: THREE.Material) {
  const pos: number[] = [], fade: number[] = [], w = 0.72, h = 0.52, go = (y: number) => -y / SUN.y; // chemin jusqu'au sol
  const tri = (...p: [number, number, number, number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(p[i][0], p[i][1], p[i][2]); fade.push(p[i][3], p[i][4]); } };
  for (const { x, y, z } of list) {
    const at = (a: number, b: number, floor: boolean, u: number): [number, number, number, number, number] => { const Y = y + b * h, k = floor ? go(Y - 0.03) : 0; return [x + SUN.x * k, floor ? 0.03 : Y, z + a * w + SUN.z * k, floor ? 0.25 : 1, u]; };
    for (const b of [-1, -0.33, 0.33, 1]) tri(at(-1, b, false, 0), at(1, b, false, 1), at(1, b, true, 1), at(-1, b, true, 0)); // nappes de lumière
    const f = (a: number, b: number): [number, number, number, number, number] => { const p = at(a, b, true, a * 0.5 + 0.5); p[3] = 2; return p; }; tri(f(-1, -1), f(1, -1), f(1, 1), f(-1, 1));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("fade", new THREE.Float32BufferAttribute(fade, 2));
  const m = new THREE.Mesh(g, mat); m.layers.set(1); m.renderOrder = 3; return m;
}
export const beamMaterial = (u: Shared) => new THREE.ShaderMaterial({
  uniforms: { uNow: u.uNow, uGrain: u.uGrain }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: "attribute vec2 fade; varying vec2 vFade; varying vec3 vAt; void main() { vFade = fade; vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
  fragmentShader: `uniform float uNow; uniform sampler2D uGrain; varying vec2 vFade; varying vec3 vAt;
    void main() { float side = smoothstep(0.0, 0.22, vFade.y) * smoothstep(1.0, 0.78, vFade.y), bar = smoothstep(0.02, 0.06, abs(vFade.y - 0.5)), dust = texture2D(uGrain, vAt.zy * 0.35 + vec2(uNow * 0.02, uNow * 0.012)).r;
      float a = vFade.x > 1.5 ? 0.3 * bar * side : vFade.x * side * bar * (0.04 + 0.12 * dust); gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a, 1.0); }`,
});
