/**
 * Course des engins : les effets posés sur l'image. Ombre douce des recoins (occlusion ambiante), rayons du soleil dans la brume,
 * reflets d'un miroir plat, halo des lumières fortes, flou de mouvement, puis étalonnage des couleurs propre à chaque circuit.
 */
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import type { Shared } from "./surface";

/** Étalonnage : teinte des ombres et des lumières, contraste, couleurs plus ou moins vives, brume lumineuse. */
export type Grade = { dark: number[]; light: number[]; contrast: number; vivid: number; mist: number };
/** Ce que l'appareil peut suivre. `ratio` : finesse maximale ; `samples` : lissage des bords par la carte graphique (0 : fait dans l'image finale) ; `ao`, `rays` : nombre de mesures (0 : sans) ; `mirror` : taille des reflets ; `plain` : matières simples */
export type Level = { ratio: number; /** part de cette finesse pour la 3D, agrandie ensuite */ scale: number; samples: number; ao: number; rays: number; mirror: number; shadow: number; bloom: boolean; post: boolean; plain: boolean; keep: number };
export const LEVELS: Level[] = [
  { ratio: 2, scale: 1, samples: 4, ao: 12, rays: 14, mirror: 0.6, shadow: 2048, bloom: true, post: true, plain: false, keep: 1 },
  { ratio: 1.5, scale: 0.8, samples: 0, ao: 7, rays: 7, mirror: 0.4, shadow: 1536, bloom: true, post: true, plain: false, keep: 1 },
  { ratio: 1, scale: 0.7, samples: 0, ao: 5, rays: 5, mirror: 0.3, shadow: 1024, bloom: true, post: true, plain: false, keep: 0.7 },
  { ratio: 1, scale: 0.8, samples: 0, ao: 0, rays: 0, mirror: 0, shadow: 1024, bloom: false, post: true, plain: false, keep: 0.5 },
  { ratio: 1, scale: 1, samples: 0, ao: 0, rays: 0, mirror: 0, shadow: 0, bloom: false, post: false, plain: true, keep: 0.35 },
  { ratio: 0.7, scale: 1, samples: 0, ao: 0, rays: 0, mirror: 0, shadow: 0, bloom: false, post: false, plain: true, keep: 0.25 },
];
/** Plan qui reflète : un point, sa pente (vers le haut), son rayon. */
export type Pool = { at: THREE.Vector3; up: THREE.Vector3; r: number };
/** Réglages d'une vue de dessus : `top` : hauteur de l'air éclairé au-dessus du sol (0 : depuis l'œil) ; `fall` : l'air s'éclaircit en montant ; `deep` : épaisseur d'air qui compte ; `mid`, `half` : boîte de ce qui reste net */
export type Scope = { top: number; fall: number; deep: number; mid: [number, number, number]; half: [number, number, number] };
const RACE: Scope = { top: 0, fall: 0.035, deep: 85, mid: [0, 2.2, 0.4], half: [2, 2.05, 3.6] };
const KARTS = 6;
const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }";
const quadMat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: "varying vec2 vUv;\n" + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

export function createPost(gl: THREE.WebGLRenderer, sun: THREE.DirectionalLight, look: Shared, grade: Grade, glow: THREE.Color, scope = RACE) {
  const soft = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const, flat = { ...soft, type: THREE.UnsignedByteType } as const;
  let main: THREE.WebGLRenderTarget | null = null, level = LEVELS[1], W = 1, H = 1, fresh = false;
  const half = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, flat)), small = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, soft)), seen = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
  const quad = new FullScreenQuad(), uDepth = { value: null as THREE.Texture | null }, uInv = { value: new THREE.Matrix4() }, uPix = { value: new THREE.Vector2() };
  const uKart = { value: Array.from({ length: KARTS }, () => new THREE.Matrix4()) }, uWorld = { value: new THREE.Matrix4() };

  // 1. à demi-taille : recoins sombres (rouge), brume éclairée (vert), engins à ne pas flouter (bleu)
  const scan = quadMat({ uDepth, uInv, uPix, uWorld, uKart, uProj: { value: new THREE.Matrix4() }, uShadow: { value: new THREE.Matrix4() }, uMap: { value: null }, uSun: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uMist: { value: 1 }, uAir: { value: new THREE.Vector4(scope.top, scope.fall, scope.deep, 0) }, uMid: { value: new THREE.Vector3(...scope.mid) }, uHalf: { value: new THREE.Vector3(...scope.half) } }, `
    uniform highp sampler2D uDepth; uniform highp sampler2DShadow uMap; uniform mat4 uInv, uWorld, uProj, uShadow, uKart[${KARTS}]; uniform vec2 uPix; uniform vec3 uSun, uEye, uMid, uHalf; uniform vec4 uAir; uniform float uMist;
    vec3 spot(vec2 uv) { vec4 p = uInv * vec4(uv * 2.0 - 1.0, texture2D(uDepth, uv).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main() {
      vec3 p = spot(vUv); float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), ao = 1.0, rays = 0.0, kart = 0.0;
      vec3 w = (uWorld * vec4(p, 1.0)).xyz;
      if (-p.z < 60.0) for (int i = 0; i < ${KARTS}; i++) { vec3 k = abs((uKart[i] * vec4(w, 1.0)).xyz - uMid); if (k.x < uHalf.x && k.y < uHalf.y && k.z < uHalf.z) kart = 1.0; }
      #if AO > 0
        if (-p.z < 90.0) {
          vec3 l = p - spot(vUv - vec2(uPix.x, 0.0)), r = spot(vUv + vec2(uPix.x, 0.0)) - p, d = p - spot(vUv - vec2(0.0, uPix.y)), u = spot(vUv + vec2(0.0, uPix.y)) - p;
          vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u)); float reach = min(0.16, 1.15 * uProj[1][1] * 0.5 / -p.z), sum = 0.0;
          for (int i = 0; i < AO; i++) { float a = (float(i) + dice) * 2.399963, q = sqrt((float(i) + 0.5) / float(AO)) * reach; vec3 v = spot(vUv + vec2(cos(a) * uProj[0][0] / uProj[1][1], sin(a)) * q) - p; float dd = dot(v, v); sum += max(0.0, dot(v, n) - 0.03 - 0.002 * -p.z) / (dd + 0.08) * step(dd, 3.4); }
          ao = clamp(1.0 - sum * 1.5 / float(AO), 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(45.0, 90.0, -p.z));
        }
      #endif
      #if RAYS > 0
        vec3 ray = w - uEye; float far = length(ray); ray /= far; float from = uAir.x > 0.0 && ray.y < -0.05 ? clamp((uEye.y - uAir.w - uAir.x) / -ray.y, 0.0, far) : 0.0, end = min(far - from, 85.0);
        for (int i = 0; i < RAYS; i++) { vec3 q = uEye + ray * (from + end * (float(i) + dice) / float(RAYS)); vec4 s = uShadow * vec4(q, 1.0); float in1 = step(0.0, s.x) * step(s.x, 1.0) * step(0.0, s.y) * step(s.y, 1.0); rays += mix(1.0, texture(uMap, vec3(s.xy, s.z - 0.002)), in1) * exp(-max(0.0, q.y - uAir.w) * uAir.y); }
        float c = dot(ray, uSun); rays *= end / uAir.z / float(RAYS) * (0.16 + 0.84 * pow(max(0.0, c * 0.5 + 0.5), 5.0)) * uMist * (far > 280.0 ? 0.3 : 1.0);
      #endif
      gl_FragColor = vec4(ao, clamp(rays, 0.0, 1.0), kart, 1.0);
    }`, { AO: 8, RAYS: 8 });
  // 2. lissage qui respecte le bord des objets
  const smooth = quadMat({ uDepth, tMap: { value: null }, uDir: { value: new THREE.Vector2() }, uZ: { value: new THREE.Vector2() } }, `
    uniform sampler2D tMap; uniform highp sampler2D uDepth; uniform vec2 uDir, uZ; float z(vec2 u) { return uZ.x / (texture2D(uDepth, u).r * 2.0 - 1.0 + uZ.y); }
    void main() { vec4 c = texture2D(tMap, vUv); float zc = z(vUv), sum = 1.0; vec2 a = c.rg;
      for (int i = -3; i <= 3; i++) if (i != 0) { vec2 u = vUv + uDir * float(i); float g = exp(-float(i * i) * 0.12 - abs(z(u) - zc) / (0.02 * abs(zc) + 0.05)); a += texture2D(tMap, u).rg * g; sum += g; }
      gl_FragColor = vec4(a / sum, c.b, 1.0); }`);
  // 3. halo : ce qui dépasse le blanc, étalé
  const bright = quadMat({ tMap: { value: null }, uPix }, "uniform sampler2D tMap; uniform vec2 uPix; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) c += min(texture2D(tMap, vUv + uPix * (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0)).rgb, vec3(12.0)); c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.05, 2.2, l), 1.0); }");
  const spread = quadMat({ tMap: { value: null }, uDir: { value: new THREE.Vector2() } }, "uniform sampler2D tMap; uniform vec2 uDir; void main() { vec3 c = vec3(0.0); float s = 0.0; for (int i = -6; i <= 6; i++) { float g = exp(-float(i * i) * 0.07); c += texture2D(tMap, vUv + uDir * float(i)).rgb * g; s += g; } gl_FragColor = vec4(c / s, 1.0); }");
  // 4. l'image finale
  const last = new THREE.Matrix4(), now = new THREE.Matrix4();
  const finish = quadMat({ tMap: { value: null }, tHalf: { value: null }, tGlow: { value: null }, uDepth, uPix, uBack: { value: new THREE.Matrix4() }, uShut: { value: 0 }, uGlow: { value: glow }, uDark: { value: new THREE.Vector3(...grade.dark) }, uLight: { value: new THREE.Vector3(...grade.light) }, uTone: { value: new THREE.Vector3(grade.contrast, grade.vivid, 0) }, uAspect: { value: 1 } }, `
    uniform sampler2D tMap, tHalf, tGlow; uniform highp sampler2D uDepth; uniform mat4 uBack; uniform float uShut, uAspect; uniform vec3 uGlow, uDark, uLight, uTone;
    uniform vec2 uPix; float lu(vec2 u) { vec3 c = texture2D(tMap, u).rgb; float l = dot(c, vec3(0.3, 0.6, 0.1)); return l / (1.0 + l); }
    vec3 neutral(vec3 c) { float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24, q = 1.0 - d * d / (p + d - 0.76); c *= q / p; return mix(c, vec3(q), 1.0 - 1.0 / (0.15 * (p - q) + 1.0)); }
    void main() {
      vec4 h = texture2D(tHalf, vUv); vec3 c = texture2D(tMap, vUv).rgb;
      #ifdef EDGE
        // lissage des bords : on mélange le long du contour, là où la lumière change d'un coup
        float a = lu(vUv + vec2(-1.0, -1.0) * uPix), b = lu(vUv + vec2(1.0, -1.0) * uPix), d = lu(vUv + vec2(-1.0, 1.0) * uPix), e = lu(vUv + uPix), m0 = lu(vUv), lo = min(m0, min(min(a, b), min(d, e))), hi = max(m0, max(max(a, b), max(d, e)));
        if (hi - lo > max(0.03, hi * 0.12)) {
          vec2 go = vec2(-((a + b) - (d + e)), (a + d) - (b + e)); go = clamp(go / (min(abs(go.x), abs(go.y)) + max((a + b + d + e) * 0.03, 0.008)), -6.0, 6.0) * uPix;
          vec3 near = 0.5 * (texture2D(tMap, vUv - go / 6.0).rgb + texture2D(tMap, vUv + go / 6.0).rgb), wide = near * 0.5 + 0.25 * (texture2D(tMap, vUv - go * 0.5).rgb + texture2D(tMap, vUv + go * 0.5).rgb); float lw = dot(wide, vec3(0.3, 0.6, 0.1)); lw /= 1.0 + lw; c = lw < lo || lw > hi ? near : wide;
        }
      #endif
      #ifdef BLUR
        if (h.b < 0.5 && uShut > 0.0) {
          vec4 was = uBack * vec4(vec3(vUv, texture2D(uDepth, vUv).r) * 2.0 - 1.0, 1.0); vec2 v = (vUv - (was.xy / was.w * 0.5 + 0.5)) * uShut; v *= min(1.0, 0.035 / max(length(v), 0.00001));
          if (length(v) > 0.0008) { float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), n = 1.0; for (int i = 0; i < 7; i++) { vec2 u = clamp(vUv + v * ((float(i) + dice) / 7.0 - 0.5), 0.001, 0.999); float k = 1.0 - step(0.35, texture2D(tHalf, u).b); c += min(texture2D(tMap, u).rgb, vec3(8.0)) * k; n += k; } c /= n; }
        }
      #endif
      #ifdef SCAN
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)); c *= mix(vec3(0.16, 0.17, 0.24) , vec3(1.0), mix(h.r, 1.0, smoothstep(0.7, 1.8, lum) * 0.6));
        c += uGlow * h.g * 0.55;
      #endif
      #ifdef GLOW
        c += texture2D(tGlow, vUv).rgb * 0.32;
      #endif
      c = neutral(c); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      // étalonnage : contraste en S, ombres et lumières teintées, couleurs plus vives sans saturer ce qui l'est déjà
      float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(c, c * c * (3.0 - 2.0 * c), uTone.x); c += uDark * (1.0 - l) * (1.0 - l) + uLight * l * l;
      l = dot(c, vec3(0.299, 0.587, 0.114)); float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c = mix(vec3(l), c, 1.0 + uTone.y * (1.0 - sat));
      vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0); c *= 1.0 - 0.2 * smoothstep(0.3, 1.0, length(q) * 1.15);
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0);
    }`);
  const pass = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => { quad.material = m; gl.setRenderTarget(to); quad.render(gl); };

  // miroir : la scène vue de l'autre côté du plan
  const eye2 = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), t = new THREE.Vector3(), HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  eye2.layers.set(0);
  function reflect(scene: THREE.Scene, camera: THREE.PerspectiveCamera, pool: Pool) {
    plane.setFromNormalAndCoplanarPoint(pool.up, pool.at); if (plane.distanceToPoint(camera.position) < 0.2) return false;
    camera.getWorldDirection(t).add(camera.position); eye2.position.copy(camera.position).addScaledVector(pool.up, -2 * plane.distanceToPoint(camera.position)); t.addScaledVector(pool.up, -2 * plane.distanceToPoint(t));
    eye2.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(pool.up); eye2.lookAt(t); eye2.near = camera.near; eye2.far = camera.far; eye2.updateMatrixWorld(); eye2.projectionMatrix.copy(camera.projectionMatrix);
    look.uMirror.value.copy(HALF).multiply(eye2.projectionMatrix).multiply(eye2.matrixWorldInverse);
    // ce qui est sous l'eau n'est pas dessiné (plan de coupe oblique)
    const e = eye2.projectionMatrix.elements; plane.applyMatrix4(eye2.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant + 0.02);
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; eye2.projectionMatrixInverse.copy(eye2.projectionMatrix).invert();
    const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(seen); gl.clear(); gl.render(scene, eye2); gl.shadowMap.autoUpdate = auto; return true;
  }

  const api = {
    /** glisse vers un autre étalonnage (`k` : part du chemin) */
    tone(to: Grade, k: number) {
      const f = finish.uniforms, a = f.uDark.value as THREE.Vector3, b = f.uLight.value as THREE.Vector3, c = f.uTone.value as THREE.Vector3;
      a.lerp(t.set(to.dark[0], to.dark[1], to.dark[2]), k); b.lerp(t.set(to.light[0], to.light[1], to.light[2]), k); c.x += (to.contrast - c.x) * k; c.y += (to.vivid - c.y) * k;
    },
    setup(l: Level, w: number, h: number) {
      const renew = !main || main.samples !== l.samples; level = l; fresh = false; W = Math.max(2, Math.round(w * l.scale)); H = Math.max(2, Math.round(h * l.scale));
      if (!l.post) { main?.depthTexture?.dispose(); main?.dispose(); main = null; return; }
      if (renew) { main?.depthTexture?.dispose(); main?.dispose(); main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: l.samples, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); }
      main!.setSize(W, H); for (const x of half) x.setSize(Math.ceil(W / 2), Math.ceil(H / 2)); for (const x of small) x.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
      if (l.mirror) seen.setSize(Math.ceil(W * l.mirror), Math.ceil(H * l.mirror));
      scan.defines = { AO: l.ao, RAYS: l.rays }; scan.needsUpdate = true;
    },
    /** `karts` : engins (restent nets) ; `shut` : part du mouvement gardée dans le flou ; `mist` : 0 à l'intérieur */
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: { karts: THREE.Object3D[]; pool: Pool | null; fade: number; shut: number; mist: number; /** hauteur du sol */ floor?: number; /** garde le reflet de l'image d'avant (rien ne se voit, et c'est plus fluide) */ hold?: boolean }) {
      camera.updateMatrixWorld();
      look.uSpot.value.w = 0; look.tMirror.value = null;
      const on = level.mirror > 0 && o.pool && o.fade > 0 && ((o.hold && fresh) || reflect(scene, camera, o.pool)); fresh = !!on;
      if (on) { look.tMirror.value = seen.texture; look.uSpot.value.set(o.pool!.at.x, o.pool!.at.y, o.pool!.at.z, o.fade); look.uSlope.value.set(o.pool!.up.x, o.pool!.up.y, o.pool!.up.z, o.pool!.r); }
      if (!level.post || !main) { gl.setRenderTarget(null); gl.render(scene, camera); return; }
      gl.setRenderTarget(main); gl.clear(); gl.render(scene, camera);
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uDepth.value = main.depthTexture; uInv.value.copy(camera.projectionMatrixInverse); uWorld.value.copy(camera.matrixWorld); uPix.value.set(1 / W, 1 / H);
      const f = finish.uniforms, blur = o.shut > 0, lit = level.ao > 0 || level.rays > 0;
      if (lit || blur) {
        o.karts.forEach((k, i) => { if (i < KARTS) uKart.value[i].copy(k.matrixWorld).invert(); });
        const s = scan.uniforms; s.uProj.value.copy(camera.projectionMatrix); s.uShadow.value.copy(sun.shadow.matrix); s.uMap.value = sun.shadow.map?.depthTexture ?? null; s.uEye.value.copy(camera.position); s.uSun.value.copy(sun.position).sub(sun.target.position).normalize(); s.uMist.value = o.mist * grade.mist; s.uAir.value.w = o.floor ?? 0;
        pass(scan, half[0]);
        if (lit) { const e = camera.projectionMatrix.elements; smooth.uniforms.uZ.value.set(e[14], e[10]); for (const [a, b, x, y] of [[0, 1, 2 / W, 0], [1, 0, 0, 2 / H]]) { smooth.uniforms.tMap.value = half[a].texture; smooth.uniforms.uDir.value.set(x, y); pass(smooth, half[b]); } }
      }
      if (level.bloom) { bright.uniforms.tMap.value = main.texture; pass(bright, small[0]); for (const [a, b, x, y] of [[0, 1, 4 / W, 0], [1, 0, 0, 4 / H], [0, 1, 11 / W, 0], [1, 0, 0, 11 / H]]) { spread.uniforms.tMap.value = small[a].texture; spread.uniforms.uDir.value.set(x, y); pass(spread, small[b]); } }
      const want = [!level.samples && "EDGE", blur && "BLUR", lit && "SCAN", level.bloom && "GLOW"].filter(Boolean).join(); if (want !== finish.userData.want) { finish.userData.want = want; finish.defines = Object.fromEntries(want.split(",").filter(Boolean).map((k) => [k, ""])); finish.needsUpdate = true; }
      f.tMap.value = main.texture; f.tHalf.value = half[0].texture; f.tGlow.value = small[0].texture; f.uShut.value = o.shut; f.uAspect.value = W / H; f.uBack.value.copy(last).multiply(inverse(now)); last.copy(now);
      pass(finish, null);
    },
    dispose() { main?.depthTexture?.dispose(); for (const x of [main, ...half, ...small, seen]) x?.dispose(); for (const m of [scan, smooth, bright, spread, finish]) m.dispose(); quad.dispose(); },
  };
  const inv = new THREE.Matrix4(); function inverse(m: THREE.Matrix4) { return inv.copy(m).invert(); }
  return api;
}
