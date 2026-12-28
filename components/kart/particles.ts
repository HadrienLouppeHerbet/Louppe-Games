/** Course des engins : les particules (poussière, boue, éclaboussures, fumée, étincelles, feuilles), toutes dans un seul dessin. */
import * as THREE from "three";

/** nuage : fumée, poussière ; goutte : boue, eau, neige ; feu : lumineux ; feuille : tombe en tournoyant */
export type Look = "cloud" | "drop" | "fire" | "leaf";
const KIND: Record<Look, number> = { cloud: 0, drop: 1, fire: 2, leaf: 3 };
type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; full: number; size: number; grow: number; pull: number; floor: number; kind: number; turn: number; r: number; g: number; b: number; a: number };
export type Puff = Partial<Pick<Bit, "vx" | "vy" | "vz" | "life" | "size" | "grow" | "pull" | "floor" | "a">> & { x: number; y: number; z: number; color: number; look: Look };

export function createParticles(uGrain: { value: THREE.Texture | null }, sun: THREE.Vector3, max: number) {
  const bits: Bit[] = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, full: 1, size: 1, grow: 0, pull: 0, floor: -99, kind: 0, turn: 0, r: 1, g: 1, b: 1, a: 1 }));
  // trois listes à tour de rôle : on n'écrit jamais dans celle que la carte graphique est en train de lire (sinon elle attend)
  const geo = new THREE.BufferGeometry(), rings = [0, 1, 2].map(() => [3, 4, 3].map((k) => new THREE.BufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage)));
  const use = (r: THREE.BufferAttribute[]) => ["position", "aTint", "aInfo"].forEach((name, i) => geo.setAttribute(name, r[i])); let turn = 0; use(rings[0]);
  const u = { uGrain, uScale: { value: 500 }, uSun: { value: sun.clone() }, uFog: { value: new THREE.Color() }, uNear: { value: 90 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aTint; attribute vec3 aInfo; uniform float uScale, uNear; varying vec4 vTint; varying vec2 vInfo; varying float vFog;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(aInfo.x * uScale / max(0.1, -p.z), 420.0); vTint = aTint; vTint.a *= smoothstep(1.2, 4.0, -p.z); vInfo = aInfo.yz; vFog = smoothstep(uNear, 330.0, -p.z); }`,
    fragmentShader: `uniform sampler2D uGrain; uniform vec3 uSun, uFog; varying vec4 vTint; varying vec2 vInfo; varying float vFog;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y; float r = dot(q, q), c = cos(vInfo.y), s = sin(vInfo.y); vec2 w = mat2(c, s, -s, c) * q; vec3 col = vTint.rgb; float a;
        if (vInfo.x < 0.5) { float n = texture2D(uGrain, w * 0.22 + vInfo.y).r; a = smoothstep(1.0, 0.0, r + (0.5 - n) * 1.7) * smoothstep(1.0, 0.7, r); vec3 up = normalize(vec3(q, sqrt(max(0.05, 1.0 - r))) + (n - 0.5)); col *= 0.72 + 0.5 * saturate(dot(up, normalize((viewMatrix * vec4(uSun, 0.0)).xyz))); }
        else if (vInfo.x < 1.5) { a = smoothstep(1.0, 0.6, r); col *= 0.75 + 0.6 * saturate(q.y * 0.6 + q.x * 0.2 + 0.3); }
        else if (vInfo.x < 2.5) { a = pow(saturate(1.0 - r), 2.5); gl_FragColor = vec4(col * a * vTint.a * 3.0, 0.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return; }
        else { a = step(abs(w.x) * 2.1 + w.y * w.y, 0.95); col *= 0.8 + 0.4 * step(0.0, w.x); }
        a *= vTint.a; if (a < 0.004) discard;
        gl_FragColor = vec4(mix(col, uFog, vFog), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb *= a;
      }`.replaceAll("saturate(", "kSat(").replace("uniform sampler2D uGrain;", "uniform sampler2D uGrain;\n#define kSat(x) clamp(x, 0.0, 1.0)\n"),
  });
  const mesh = new THREE.Points(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5;
  const c = new THREE.Color(); let next = 0;
  return {
    mesh, uniforms: u, /** part des particules gardées (appareil lent) */ keep: 1,
    add(p: Puff) {
      if (this.keep < 1 && Math.random() > this.keep) return;
      const b = bits[next]; next = (next + 1) % max; c.setHex(p.color);
      Object.assign(b, { vx: 0, vy: 0, vz: 0, life: 1, size: 0.5, grow: 0, pull: 0, floor: -99, a: 1, ...p, r: c.r, g: c.g, b: c.b, kind: KIND[p.look], turn: Math.random() * 6.3 }); b.full = b.life;
    },
    update(dt: number, height: number, fov: number) {
      u.uScale.value = height / (2 * Math.tan((fov * Math.PI) / 360));
      turn = (turn + 1) % 3; const [place, tint, info] = rings[turn]; use(rings[turn]);
      const P = place.array as Float32Array, T = tint.array as Float32Array, I = info.array as Float32Array;
      bits.forEach((b, i) => {
        if (b.life <= 0) { I[i * 3] = 0; P[i * 3 + 1] = -99; return; }
        b.life -= dt; b.vy -= b.pull * dt; const drag = b.pull > 4 ? 1 : Math.max(0, 1 - dt * 1.6); b.vx *= drag; b.vz *= drag; if (b.pull <= 4 && b.kind !== 3) b.vy *= drag;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < b.floor) { b.y = b.floor; b.vx = b.vz = b.vy = 0; b.life -= dt * 3; }
        if (b.kind === 3) { b.x += Math.sin(b.life * 2 + b.full * 9) * dt * 0.8; b.turn += dt * 2; } else b.turn += dt * 0.5;
        const t = Math.max(0, b.life / b.full); P[i * 3] = b.x; P[i * 3 + 1] = b.y; P[i * 3 + 2] = b.z; I[i * 3] = b.size + b.grow * (b.full - b.life); I[i * 3 + 1] = b.kind; I[i * 3 + 2] = b.turn;
        T[i * 4] = b.r; T[i * 4 + 1] = b.g; T[i * 4 + 2] = b.b; T[i * 4 + 3] = b.a * (b.kind === 3 ? Math.min(1, t * 6, (1 - t) * 8) : b.kind === 0 ? t * Math.min(1, (1 - t) * 10) : Math.min(1, t * 2.5));
      });
      place.needsUpdate = tint.needsUpdate = info.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
