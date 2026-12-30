/**
 * La matière du toboggan, dessinée une fois au chargement par la carte graphique à partir de bruit procédural :
 * couleur, carte de relief, rugosité et occlusion. Un carreau couvre toute la largeur du tube et 16 m de long.
 */
import * as THREE from "three";
import { GRADE, gradeUniforms, NOISE, type Mood } from "./light";

const KINDS = { plastic: 0, wood: 1, ice: 2, rock: 3, tech: 4 };
/** taille du carreau en mètres : 8,5 (largeur déroulée) × 16 */
const SHAPE = `
${NOISE}
uniform float kind; uniform vec3 toneA; uniform vec3 toneB; uniform vec3 under; uniform vec3 lip; varying vec2 vUv;
// bruit qui se raccorde d'un carreau au suivant, en long
float loop1(vec2 p, float tall){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float y0 = mod(i.y, tall), y1 = mod(i.y + 1.0, tall); return mix(mix(hash(vec2(i.x, y0)), hash(vec2(i.x + 1.0, y0)), f.x), mix(hash(vec2(i.x, y1)), hash(vec2(i.x + 1.0, y1)), f.x), f.y); }
float cloud(vec2 m, float f){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { float t = floor(16.0 * f + 0.5); s += a * loop1(vec2(m.x * f + float(i) * 9.7, m.y * t / 16.0), t); f *= 2.0; a *= 0.5; } return s / 0.96875; }
float ring(vec2 p, float r){ return smoothstep(r, r * 0.7, length(p)); }
struct Skin { float h; float rough; float cave; float glow; vec3 color; };
Skin skin(vec2 uv){
  vec2 m = uv * vec2(8.5, 16.0); Skin s; float band = step(0.5, fract(uv.y)); s.color = mix(toneA, toneB, band); s.glow = 0.0; s.cave = 0.0;
  // joint entre deux éléments, tous les 8 m : une gorge, deux brides et leurs boulons
  float d = abs(fract(uv.y * 2.0 + 0.5) - 0.5) * 8.0, slot = smoothstep(0.055, 0.03, d), flange = smoothstep(0.26, 0.22, d);
  vec2 bolt = vec2((fract(m.x / 0.53) - 0.5) * 0.53, d - 0.145); float stud = ring(bolt, 0.045);
  float fine = cloud(m, 9.0), wide = cloud(m + 3.1, 0.75);
  if (kind < 0.5) { // résine : peau d'orange, micro-rayures dans le sens de la glisse, voile d'usure
    float scratch = smoothstep(0.77, 0.9, loop1(vec2(m.x * 46.0, m.y * 1.0), 16.0));
    s.h = fine * 0.006 + wide * 0.012 - scratch * 0.0025; s.rough = 0.2 + scratch * 0.22 + smoothstep(0.45, 0.8, wide) * 0.16; s.color *= 0.93 + wide * 0.16 + scratch * 0.05;
  } else if (kind < 1.5) { // bois : planches, veines, nœuds, cerclage de métal au joint
    float n = m.x / 0.5, id = floor(n), gap = min(fract(n), 1.0 - fract(n)) * 0.5, warp = cloud(vec2(m.x * 0.8 + id * 5.0, m.y), 0.5);
    float grain = loop1(vec2(m.x * 34.0 + warp * 9.0 + id * 31.0, m.y * 2.0), 32.0) * 0.6 + loop1(vec2(m.x * 90.0 + warp * 14.0, m.y * 4.0), 64.0) * 0.4, seam = smoothstep(0.028, 0.008, gap);
    s.h = grain * 0.009 - seam * 0.045 + (hash(vec2(id, 3.0)) - 0.5) * 0.012; s.rough = 0.5 + grain * 0.3; s.cave = seam; s.color *= (0.72 + 0.42 * hash(vec2(id, band))) * (0.7 + grain * 0.55); s.color = mix(s.color, under * 0.5, seam);
    s.color = mix(s.color, vec3(0.16, 0.15, 0.15), flange); s.rough = mix(s.rough, 0.38, flange);
  } else if (kind < 2.5) { // glace : givre, bulles, fissures claires sous la surface
    float a = cloud(m + 5.0, 0.9), crack = pow(1.0 - abs(2.0 * cloud(m + a * 1.2, 0.55) - 1.0), 22.0), frost = smoothstep(0.48, 0.72, cloud(m, 2.2));
    s.h = a * 0.05 + fine * 0.006 * frost - crack * 0.01; s.rough = 0.07 + frost * 0.5; s.color = mix(s.color * (0.72 + a * 0.4), vec3(0.95, 0.99, 1.0), clamp(crack * 0.55 + frost * 0.3, 0.0, 1.0));
  } else if (kind < 3.5) { // lave refroidie : gros relief, pores, veines encore chaudes
    float big = cloud(m, 0.7), vein = pow(1.0 - abs(2.0 * cloud(m + 11.0 + big * 0.8, 0.5) - 1.0), 16.0), pores = smoothstep(0.62, 0.75, fine);
    s.h = big * 0.11 + fine * 0.02 - pores * 0.012 - vein * 0.05; s.rough = 0.62 + fine * 0.3 - smoothstep(0.55, 0.7, big) * 0.2; s.cave = max(vein, pores * 0.5); s.color *= 0.62 + big * 0.75; s.glow = vein * smoothstep(0.4, 0.62, wide);
  } else { // panneaux : tôle satinée, rainures, filets lumineux
    vec2 c = vec2(m.x / 1.417, m.y / 2.0), g = min(fract(c), 1.0 - fract(c)) * vec2(1.417, 2.0); float edge = min(g.x, g.y), line = smoothstep(0.022, 0.01, edge), brushed = loop1(vec2(m.x * 3.0, m.y * 40.0), 640.0), one = hash(mod(floor(c), vec2(64.0, 8.0)));
    s.h = -line * 0.03 + smoothstep(0.02, 0.05, edge) * 0.006 + brushed * 0.0016; s.rough = 0.24 + brushed * 0.16 + one * 0.14; s.cave = line; s.color *= 0.84 + one * 0.28; s.glow = smoothstep(0.014, 0.006, abs(g.x - 0.075)) * step(0.55, one) * step(0.075, g.y);
  }
  s.h += (flange * 0.016 + stud * 0.02 - slot * 0.06); s.cave = max(s.cave, max(slot, smoothstep(0.075, 0.045, length(bolt)) * (1.0 - stud) * flange * 0.7) + smoothstep(0.4, 0.24, d) * (1.0 - flange) * 0.4);
  s.color = mix(s.color, under, slot * 0.9); if (kind > 3.5) s.glow = max(s.glow, smoothstep(0.03, 0.015, abs(d - 0.3)));
  s.rough = clamp(s.rough, 0.04, 1.0); return s;
}`;

export function createSurface(gl: THREE.WebGLRenderer, mood: Mood, look: { tube: [number, number]; shell: number; lip: number }, small: boolean) {
  const W = small ? 512 : 1024, u = { kind: { value: KINDS[mood.kind] }, toneA: { value: new THREE.Color(look.tube[0]) }, toneB: { value: new THREE.Color(look.tube[1]) }, under: { value: new THREE.Color(look.shell) }, lip: { value: new THREE.Color(look.lip) } };
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), plane = new THREE.PlaneGeometry(2, 2);
  function bake(body: string, srgb: boolean) {
    const t = new THREE.WebGLRenderTarget(W, W * 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapT: THREE.RepeatWrapping, wrapS: THREE.ClampToEdgeWrapping, depthBuffer: false, anisotropy: 8, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
    const m = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: `precision highp float; ${SHAPE}\nvoid main(){ Skin s = skin(vUv); ${body} }` });
    const s = new THREE.Scene(), q = new THREE.Mesh(plane, m); q.frustumCulled = false; s.add(q); gl.setRenderTarget(t); gl.render(s, cam); gl.setRenderTarget(null); m.dispose();
    return t;
  }
  const color = bake("gl_FragColor = vec4(s.color, 1.0);", true);
  // relief : pente mesurée en mètres, donc vraie quelle que soit la taille de l'image
  const normal = bake("float e = 0.008; vec2 k = vec2(1.0 / 8.5, 1.0 / 16.0); float x = (skin(vUv + vec2(e * k.x, 0.0)).h - s.h) / e, y = (skin(vUv + vec2(0.0, e * k.y)).h - s.h) / e; gl_FragColor = vec4(normalize(vec3(-x, -y, 1.0)) * 0.5 + 0.5, 1.0);", false);
  // rouge : occlusion, vert : rugosité, bleu : lueur
  const orm = bake("gl_FragColor = vec4(1.0 - 0.85 * clamp(s.cave, 0.0, 1.0), s.rough, clamp(s.glow, 0.0, 1.0), 1.0);", false);
  plane.dispose();

  const live = { time: { value: 0 }, run: { value: 0 }, clear: { value: mood.clear }, lipTone: { value: new THREE.Color(look.lip) }, ...gradeUniforms(mood) };
  const mat = new THREE.MeshStandardMaterial({ map: color.texture, normalMap: normal.texture, roughnessMap: orm.texture, aoMap: orm.texture, roughness: 1, metalness: mood.kind === "tech" ? 0.35 : 0, envMapIntensity: mood.env, normalScale: new THREE.Vector2(1, 1) });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, live);
    // `color` (posé par view.ts) : x = ciel visible (occlusion du creux et du rebord), y = mouillé par l'eau toute proche, z = mètres jusqu'à l'eau
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 color; varying vec3 vNear;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvNear = color;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vNear; uniform float time; uniform float run; uniform float clear; uniform vec3 lipTone; ${NOISE} ${GRADE}`)
      // mouillé : plus sombre et bien plus lisse, avec des coulures
      .replace("#include <map_fragment>", "#include <map_fragment>\nvec2 meter = vMapUv * vec2(8.5, 16.0); float wet = clamp(vNear.y * 1.25 - 0.5 * noise(vec2(meter.x * 5.0, meter.y * 1.2 - run * 0.5)), 0.0, 1.0); diffuseColor.rgb *= 1.0 - 0.3 * wet;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.07, wet * 0.85);")
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vNear.x; reflectedLight.indirectSpecular *= mix(0.35, 1.0, vNear.x); reflectedLight.directDiffuse *= mix(0.8, 1.0, vNear.x) * mix(0.6, 1.0, texture2D(aoMap, vAoMapUv).r);")
      .replace("#include <opaque_fragment>", `
        vec3 toSun = directionalLights[0].direction, sunTone = directionalLights[0].color;
        // translucidité : la paroi éclairée par derrière s'illumine de l'intérieur
        float through = pow(clamp(dot(normal, -toSun) * 0.75 + 0.35, 0.0, 1.0), 1.6) + 0.5 * pow(max(0.0, dot(normalize(vViewPosition), -toSun)), 3.0);
        outgoingLight += diffuseColor.rgb * sunTone * through * clear * 0.22 * texture2D(aoMap, vAoMapUv).r;
        // reflets d'eau qui dansent sur la paroi, au-dessus de la surface
        float ripple = noise(meter * vec2(2.6, 1.5) + vec2(time * 0.7, -run * 0.3)), veil = pow(1.0 - abs(2.0 * noise(meter * vec2(3.1, 1.7) + ripple * 1.7 - vec2(time * 0.5, run * 0.35)) - 1.0), 6.0);
        outgoingLight += (diffuseColor.rgb + 0.12) * sunTone * veil * smoothstep(1.5, 0.1, vNear.z) * 0.24;
        outgoingLight = grade(outgoingLight);
        float hot = texture2D(aoMap, vAoMapUv).b; outgoingLight = mix(outgoingLight, lipTone * (0.85 + 0.25 * sin(time * 2.0 + meter.y)), hot * 0.9);
        #include <opaque_fragment>`);
  };
  return { mat, live, dispose() { for (const t of [color, normal, orm]) t.dispose(); mat.dispose(); } };
}
