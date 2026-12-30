/**
 * Splash Toboggan en 3D : le tube suit la piste (lib/toboggan/game.ts), le nageur, les obstacles et le décor sont des dessins tournés vers la caméra.
 * Le toboggan et l'eau sont éclairés et ont une vraie matière (light.ts, surface.ts, water.ts) ; les dessins, eux, gardent leurs couleurs d'autocollant.
 * Le tube est refait sur place au fur et à mesure (mêmes tableaux) : pas de mémoire qui grossit pendant une longue descente.
 */
import * as THREE from "three";
import { archShape, FLOOR, footMark, postShape } from "./arch";
import { createGround } from "./ground";
import { createLens } from "./lens";
import { createSky, createSun, MOODS } from "./light";
import { createParticles } from "./particles";
import { createSurface } from "./surface";
import { createMirror, createWater, depth } from "./water";
import { EDGE, R, ROCK, SWIMMER, WET, type Game, type Item, type MapId } from "@/lib/toboggan/game";

type Look = {
  /** deux bandes du tube, dessous, rebord, eau */
  tube: [number, number]; shell: number; lip: number; water: number;
  /** haut du ciel et sol, au-delà de l'image de fond */
  sky: number; ground: number; glow?: boolean;
  /** deux tons des arches et des poteaux ; sol sec, ou eau peu profonde */
  arch: [number, number]; floor: "land" | "water";
};
export const LOOKS: Record<MapId, Look> = {
  piscine: { tube: [0x1668d8, 0x2a80ee], shell: 0x0b3f9c, lip: 0xeaf7ff, water: 0x4fe6f2, sky: 0x1ba2f7, ground: 0x4fc06a, arch: [0xff7d1c, 0xffa02e], floor: "land" },
  jungle: { tube: [0xa8692f, 0xc07f3f], shell: 0x5a3414, lip: 0x7fcf4a, water: 0x35cfe0, sky: 0x2fb0f2, ground: 0x2f8f3a, arch: [0xa8662f, 0xc27c3e], floor: "land" },
  pirates: { tube: [0x9a5b2b, 0xb87339], shell: 0x4b2a12, lip: 0xffd98a, water: 0x2cc4ee, sky: 0x2aa8f4, ground: 0x27b9c9, arch: [0xa3602c, 0xbd7840], floor: "water" },
  banquise: { tube: [0x8fd4f7, 0xb9e8ff], shell: 0x3b86c4, lip: 0xffffff, water: 0x4fc3f2, sky: 0x55b7f0, ground: 0xdff4ff, arch: [0x86cdf2, 0xaee2fb], floor: "land" },
  volcan: { tube: [0x3b3340, 0x4d4351], shell: 0x1d1820, lip: 0xff8a2a, water: 0x2fb2ee, sky: 0x7a2a2a, ground: 0x3a2024, arch: [0x4a3f4c, 0x5b4d59], floor: "land" },
  neon: { tube: [0x2a1a78, 0x3a249c], shell: 0x140a45, lip: 0xff4fd2, water: 0x37e6ff, sky: 0x120a3a, ground: 0x0c0730, arch: [0x5a40d8, 0xe03cc0], floor: "land", glow: true },
  espace: { tube: [0x5b7fd9, 0x7ea2f2], shell: 0x26306e, lip: 0xd9ccff, water: 0x8f9bff, sky: 0x0a0a2c, ground: 0x0a0a2c, arch: [0xb9c4ea, 0xd6ddf6], floor: "land", glow: true },
};
/** mètres entre deux anneaux du tube, anneaux derrière et devant, facettes d'un bord à l'autre */
const GAP = 2, BACK = 8, FRONT = 105, SIDES = 24, RINGS = BACK + FRONT, SLOPE = 0.15, WALL = EDGE + 0.12;
/** planche de choc (scripts/toboggan-images.cjs) : 5 images × 3 rangées (de face, à gauche, à droite), durée de chaque image, taille d'une case par rapport au nageur */
const HURT = [0.12, 0.13, 0.22, 0.22, 0.24], HURT_ALL = HURT.reduce((a, b) => a + b), CELL = 1.5;
const UP = new THREE.Vector3(0, 1, 0);
type Frame = { p: THREE.Vector3; right: THREE.Vector3; fwd: THREE.Vector3; turn: number };

const loader = new THREE.TextureLoader();
export const art = (path: string) => `/toboggan/${path}.webp`;
function picture(path: string, ready?: () => void) {
  const t = loader.load(art(path), ready);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const image = (t: THREE.Texture) => t.image as { width: number; height: number } | undefined;

export function createView(canvas: HTMLCanvasElement, map: MapId, skin: string) {
  const look = LOOKS[map], gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(66, 1, 0.3, 1200);
  gl.setClearColor(look.ground); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
  // téléphone ou tablette : des images plus légères dès le départ
  const mood = MOODS[map], small = !!window.matchMedia?.("(pointer: coarse)").matches;
  let gone = false;
  const trash: { dispose(): void }[] = [], own = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };

  /* ---------- les repères de la piste, un tous les GAP mètres ---------- */
  const frames: Frame[] = [];
  let first = 0, turn = 0;
  const tip = new THREE.Vector3();
  function frameAt(g: Game, i: number): Frame {
    while (first + frames.length <= i) {
      const s = (first + frames.length) * GAP, fwd = new THREE.Vector3(-Math.sin(turn), -SLOPE, -Math.cos(turn)).normalize();
      frames.push({ p: tip.clone(), fwd, right: new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), turn });
      tip.addScaledVector(fwd, GAP);
      turn += g.track.bend(s + GAP / 2) * GAP;
    }
    return frames[Math.max(0, i - first)];
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  /** `out` ne doit pas être A, qui sert au calcul (sauf au fond, `a` = 0) ; point du tube : `s` le long de la piste, `a` autour, `h` au-dessus de la paroi */
  function place(g: Game, s: number, a: number, h: number, out: THREE.Vector3) {
    const x = Math.max(0, s / GAP), i = Math.floor(x), f = x - i, one = frameAt(g, i), two = frameAt(g, i + 1), r = R - h;
    A.copy(one.right).lerp(two.right, f);
    return out.copy(one.p).lerp(two.p, f).addScaledVector(A, Math.sin(a) * r).addScaledVector(UP, R - Math.cos(a) * r);
  }

  /* ---------- le tube ---------- */
  function strip(cols: number) {
    const geo = own(new THREE.BufferGeometry()), n = RINGS * cols, idx: number[] = [];
    for (const [k, w] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2]] as const) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + cols; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    geo.setIndex(idx);
    return geo;
  }
  const COLS = SIDES + 1, tube = strip(COLS), shell = strip(COLS), lips = [strip(3), strip(3)], ink = [strip(2), strip(2)];
  const paint = own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const skinned = own(createSurface(gl, mood, look, small)), frame3d = own(createSurface(gl, mood, { ...look, tube: look.arch }, true)), water = own(createWater(RINGS, look.water, mood, !!look.glow)), mirror = own(createMirror(small ? 384 : 768)), lens = own(createLens(gl, mood.sun, mood.haze)), sun = own(createSun(mood));
  // le ciel HDR n'est prêt qu'une fois l'image du décor arrivée
  const back: THREE.Texture = own(picture(`fond-${map}`, () => { if (!gone) skinned.mat.envMap = frame3d.mat.envMap = water.mat.envMap = heaven.make(); })); back.wrapS = THREE.MirroredRepeatWrapping;
  const heaven = own(createSky(gl, back, look.sky, look.ground, mood));
  skinned.mat.envMap = frame3d.mat.envMap = water.mat.envMap = heaven.make(); water.uniforms.mirror.value = mirror.texture;
  if (small) sun.light.shadow.mapSize.set(1024, 1024);
  frame3d.mat.envMapIntensity = mood.env * 2.4; // les arches sont vues à contre-jour : le ciel les éclaire davantage
  scene.add(sun.light, sun.light.target);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, order = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const under = add(shell, paint); under.castShadow = true;
  const slide = add(tube, skinned.mat); slide.receiveShadow = true;
  lips.forEach((l) => { add(l, paint).castShadow = true; }); ink.forEach((l) => add(l, paint));
  const pool = add(water.geo, water.mat, 1); pool.receiveShadow = true;

  const dark = new THREE.Color(look.shell), lipHue = new THREE.Color(look.lip), black = new THREE.Color(0x0b1533), tint = new THREE.Color();
  let drawn = -1;
  function build(g: Game, start: number) {
    if (start === drawn) return;
    drawn = start;
    const put = (geo: THREE.BufferGeometry, n: number, p: THREE.Vector3, col: THREE.Color, u = 0, v = 0) => {
      (geo.attributes.position as THREE.BufferAttribute).setXYZ(n, p.x, p.y, p.z);
      (geo.attributes.color as THREE.BufferAttribute).setXYZ(n, col.r, col.g, col.b);
      (geo.attributes.uv as THREE.BufferAttribute).setXY(n, u, v);
    };
    for (let i = 0; i < RINGS; i++) {
      const k = Math.max(0, start + i), s = k * GAP, flow = g.track.flow(s), right = frameAt(g, k).right;
      for (let j = 0; j <= SIDES; j++) {
        const a = -WALL + (2 * WALL * j) / SIDES, side = Math.abs(a), dry = Math.max(0, Math.abs(a - flow) - WET) * R;
        place(g, s, a, 0, B);
        // occlusion ambiante : le creux et le dessous du rebord voient moins de ciel ; puis l'eau toute proche mouille la paroi
        put(tube, i * COLS + j, B, tint.setRGB((0.66 + 0.34 * Math.sin(Math.min(side, 1.4))) * (1 - 0.4 * Math.max(0, (side - 1.22) / 0.2)), Math.max(0, 1 - dry / 0.5), dry), j / SIDES, s / 16);
        (tube.attributes.normal as THREE.BufferAttribute).setXYZ(i * COLS + j, -Math.sin(a) * right.x, Math.cos(a), -Math.sin(a) * right.z);
        put(shell, i * COLS + j, place(g, s, a, -0.22, B), dark);
      }
      for (const [n, side] of [[0, -1], [1, 1]]) {
        [[-0.3, 0.02], [0.02, 0.09], [0.14, 0.02]].forEach(([h, d], j) => put(lips[n], i * 3 + j, place(g, s, side * (WALL + d), h, B), tint.copy(lipHue).multiplyScalar(look.glow ? 1 : j ? 1 : 0.8)));
        put(ink[n], i * 2, place(g, s, side * (WALL + 0.03), 0.13, B), black); put(ink[n], i * 2 + 1, place(g, s, side * (WALL - 0.02), 0.16, B), black);
      }
      water.ring(i, s, g.track, (a, h, out) => place(g, s, a, h, out), frameAt(g, k).right);
    }
    for (const geo of [tube, shell, ...lips, ...ink]) for (const k of ["position", "color", "uv"]) geo.attributes[k].needsUpdate = true;
    tube.attributes.normal.needsUpdate = true;
    water.done();
  }

  /* ---------- le fond : une image sur un grand cylindre qui suit la caméra ---------- */
  const wall = own(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { map: { value: back }, sky: { value: new THREE.Color(look.sky) }, ground: { value: new THREE.Color(look.ground) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    // l'image occupe le milieu du cylindre ; au-dessus le ciel, en dessous le sol, en fondu
    fragmentShader: "uniform sampler2D map; uniform vec3 sky; uniform vec3 ground; varying vec2 vUv; void main(){ float y = (vUv.y - 0.5) * 3.0 + 0.5; vec3 c = texture2D(map, vec2(vUv.x * 4.0, clamp(y, 0.003, 0.997))).rgb; c = mix(ground, c, smoothstep(-0.02, 0.12, y)); c = mix(c, sky, smoothstep(0.86, 1.02, y)); gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n }",
  }));
  const dome = add(own(new THREE.CylinderGeometry(500, 500, 900, 48, 1, true)), wall, -10);

  /* ---------- poteaux et décor de chaque côté ---------- */
  // des arches au-dessus du tube, tous les 45 m : elles passent au-dessus de la tête, donnent la vitesse et portent le toboggan
  const solid = (m: THREE.Mesh) => { m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const posts = new THREE.InstancedMesh(own(postShape()), frame3d.mat, 12); solid(posts);
  const bow = own(archShape()), arches = Array.from({ length: 5 }, () => solid(new THREE.Mesh(bow, frame3d.mat)));
  const soil = own(picture(`sol-${map}`)); soil.wrapS = soil.wrapT = THREE.RepeatWrapping; soil.anisotropy = 8;
  const ground = own(createGround(soil, look.floor === "water")); scene.add(ground.land, ground.shade);
  // ombre de contact (ou ronds dans l'eau) au pied de chaque arche, poteau et décor
  const mark = own(footMark(look.floor === "water")), marks = new THREE.InstancedMesh(mark.geo, mark.mat, 22 + 14 + 22);
  marks.frustumCulled = false; marks.renderOrder = -1; scene.add(marks);
  const sprite = (tex: THREE.Texture, order = 3) => { const m = new THREE.Mesh(flat, own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }))); m.renderOrder = order; m.frustumCulled = false; m.visible = false; m.castShadow = true; scene.add(m); return m; };
  // un carré posé sur sa base
  const flat = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  const trees = [own(picture(`decor-${map}-1`)), own(picture(`decor-${map}-2`))], decor = Array.from({ length: 14 }, (_, i) => sprite(trees[i % 2], 0));
  // petits objets posés au sol, plus près du toboggan
  const things = [own(picture(`petit-${map}-1`)), own(picture(`petit-${map}-2`))], small3 = Array.from({ length: 22 }, (_, i) => sprite(things[i % 2], 0));

  /* ---------- pièces et obstacles ---------- */
  const coinArt = own(picture("piece")), rockArt = own(picture(`obstacle-${map}`));
  const coins = Array.from({ length: 26 }, () => sprite(coinArt)), rocks = Array.from({ length: 10 }, () => sprite(rockArt, 4));
  // l'obstacle heurté s'envole devant
  const flyer = sprite(rockArt, 5), kick = { t: -1, side: 1, at: new THREE.Vector3(), v: new THREE.Vector3() };
  const shades = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(disc, shadow); m.renderOrder = 3; m.visible = false; scene.add(m); return m; });

  /* ---------- le nageur et ses éclaboussures ---------- */
  const calmArt = own(picture(`dos-${skin}`)), hurtArt = own(picture(`choc-${skin}`)), swim = sprite(calmArt, 6), suit = swim.material as THREE.MeshBasicMaterial;
  hurtArt.repeat.set(1 / 5, 1 / 3);
  swim.visible = true; swim.layers.set(1); swim.castShadow = false;
  // le nageur est dessiné à part (toujours net) : ce double invisible fait son ombre
  const ghost = new THREE.Mesh(flat, own(new THREE.MeshBasicMaterial({ map: calmArt, alphaTest: 0.3, colorWrite: false, depthWrite: false, side: THREE.DoubleSide }))); ghost.castShadow = true; ghost.frustumCulled = false; scene.add(ghost);
  const bits = own(createParticles(look.water, mood)); bits.points.layers.set(1); scene.add(bits.points, bits.air);
  const any = (n: number) => (Math.random() - 0.5) * n;
  function splash(at: THREE.Vector3, n: number, force: number) {
    for (let i = 0; i < n; i++) { bits.drop(at, any(force), Math.random() * force * 0.8 + 1, any(force)); if (i % 4 === 0) bits.mist(at, any(force * 0.5), 1 + Math.random(), any(force * 0.5), 1.1); }
  }
  /** Une gerbe qui part sur le côté et se fait dépasser par le nageur : des gouttes, et parfois de la brume. */
  function spray(at: THREE.Vector3, f: Frame, side: number, force: number, v: number) {
    const out = side * force * (0.5 + Math.random() * 0.8), on = v * 0.55, x = f.right.x * out + f.fwd.x * on, z = f.right.z * out + f.fwd.z * on;
    bits.drop(at, x, force * (0.6 + Math.random() * 0.9), z);
    if (Math.random() < 0.3) bits.mist(at, x * 0.9, force * 0.45, z * 0.9, 0.5 + force * 0.12);
  }
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let portrait = true, base = 60, rush = 0;
  /** qualité : baisse d'un cran quand l'appareil ne suit pas (finesse, puis miroir de l'eau, puis rayons et ombres) */
  const LEVELS = [{ dense: 1.75, mirror: true, rays: true, shadow: true }, { dense: 1.2, mirror: true, rays: true, shadow: true }, { dense: 0.9, mirror: false, rays: true, shadow: true }, { dense: 0.65, mirror: false, rays: false, shadow: false }];
  let level = small ? 1 : 0, slow = 0.016, frames60 = 0;
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const dense = Math.min(LEVELS[level].dense, Math.max(1, window.devicePixelRatio || 1));
    gl.setPixelRatio(dense); gl.setSize(w, h, false); lens.resize(w, h, dense); lens.raysOn = LEVELS[level].rays; sun.light.castShadow = LEVELS[level].shadow;
    portrait = h > w; cam.aspect = w / h; base = portrait ? 70 : 56;
  }
  resize();

  const here = new THREE.Vector3(), jet = new THREE.Vector3(), focus = new THREE.Vector3(), level0 = new THREE.Vector3(), upward = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), fallV = new THREE.Vector3(), M = new THREE.Matrix4();
  let fell = -1, shake = 0, tilt = 0, roll = 0, hurt = -1, side3 = 0;
  const aspect = (t: THREE.Texture) => { const i = image(t); return i ? i.width / i.height : 1; };
  /** Tourne un dessin vers la caméra, debout, penché de `r`. */
  const face = (m: THREE.Mesh, r = 0) => { m.rotation.set(0, Math.atan2(cam.position.x - m.position.x, cam.position.z - m.position.z), 0); m.rotateZ(r); };

  /** Pose un dessin de `tall` m sur le sol, avec son ombre de contact numéro `n`. */
  function stand(m: THREE.Mesh, tall: number, r: number, n: number) {
    m.position.y = ground.height(m.position.x, m.position.z) - tall * 0.03; m.scale.set(tall * r, tall, 1); face(m);
    const wide = m.visible ? tall * r * 1.25 : 0; marks.setMatrixAt(n, M.makeScale(wide, 1, wide * 0.6).setPosition(m.position.x, m.position.y + tall * 0.03 + 0.05, m.position.z));
  }
  function draw(g: Game, dt: number) {
    const i0 = Math.max(0, Math.floor(g.s / GAP) - BACK);
    frameAt(g, i0 + RINGS + 2);
    while (first < i0 - 2) { frames.shift(); first++; }
    if (i0 !== drawn) ground.build(frames, frameAt(g, Math.floor(g.s / GAP)));
    build(g, i0); ground.uniforms.time.value = g.time;
    if (dt < 0.09) slow += (dt - slow) * 0.03;
    if (++frames60 > 90 && slow > 0.026 && level < 3) { level++; frames60 = 0; slow = 0.016; resize(); }
    // `rush` : 0 au départ, 1 à la vitesse maximale ; tout ce qui donne la vitesse en dépend
    rush += (Math.max(0, Math.min(1, (g.v - 9) / 21)) - rush) * Math.min(1, dt * 2.5);
    cam.fov = base + (calm ? 0 : rush * 17); cam.updateProjectionMatrix();
    const wu = water.uniforms, flow = g.track.flow(g.s);
    wu.time.value = g.time; wu.run.value += dt * g.v * 0.38; wu.fast.value = rush; skinned.live.time.value = frame3d.live.time.value = g.time; skinned.live.run.value = wu.run.value; wu.me.value.set(g.s, (g.a - flow) * R, fell < 0 && !g.dry ? 1 : 0);
    for (const e of g.events) {
      if (e.k === "hit") {
        shake = e.from ? 0.3 : 0.5; splash(here, 26, 7); hurt = 0; side3 = !e.from ? 0 : e.from < 0 ? 1 : 2;
        const f = frameAt(g, Math.floor(g.s / GAP)), out = e.from || (g.a < 0 ? 1 : -1);
        kick.t = 0; kick.side = out; place(g, e.item!.s, e.item!.a, 0.3, kick.at); kick.v.copy(f.fwd).multiplyScalar(g.v + (e.from ? 3 : 7)).addScaledVector(f.right, out * (e.from ? 7 : 3)).addScaledVector(UP, 8);
      }
      if (e.k === "fall") { fell = 0; const f = frameAt(g, Math.floor(g.s / GAP)); fallV.copy(f.right).multiplyScalar(Math.sign(g.a) * 7).addScaledVector(f.fwd, g.v * 0.6).addScaledVector(UP, 7); }
    }
    // nageur
    if (fell < 0) {
      place(g, g.s, g.a, 0.02 + depth(flow, g.a) * 0.75, here);
      // couché sur la pente : sur la paroi de gauche il penche vers la droite, et inversement
      tilt += (g.a * 0.9 + g.lean * 0.18 - tilt) * Math.min(1, dt * 14);
      // dans l'eau : deux gerbes derrière lui, plus hautes avec la vitesse ; au sec : presque rien
      for (const side of [-1, 1]) if (Math.random() < dt * (g.dry ? 4 : 14 + g.v * 1.3)) { place(g, g.s - 0.2, g.a + side * 0.16, 0.2, jet); spray(jet, frameAt(g, Math.floor(g.s / GAP)), side, 1.4 + rush * 2.6, g.v); }
    } else { fell += dt; fallV.y -= 15 * dt; here.addScaledVector(fallV, dt); tilt -= dt * 7 * Math.sign(g.a || 1); }
    const bob = Math.sin(g.time * 9) * 0.04, w = SWIMMER;
    // caméra : derrière et au-dessus, elle ne suit le nageur qu'à moitié sur les côtés
    if (fell < 0) {
      place(g, g.s - 5.7, g.a * 0.35, 0, eye).addScaledVector(UP, portrait ? 4.5 : 4);
      place(g, g.s + 12, g.a * 0.2, 0, aim).addScaledVector(UP, portrait ? 0.6 : 1);
      if (g.s < 5.7) eye.addScaledVector(frameAt(g, 0).fwd, g.s - 5.7);
      cam.position.copy(eye);
    } else aim.lerp(here, Math.min(1, dt * 5));
    shake = Math.max(0, shake - dt);
    cam.lookAt(aim);
    roll += (-g.a * 0.12 - roll) * Math.min(1, dt * 5);
    cam.rotateZ(roll + Math.sin(g.time * 60) * shake * 0.05 + (calm ? 0 : Math.sin(g.time * 31) * rush * rush * 0.004));
    dome.position.copy(cam.position);
    const ahead = frameAt(g, Math.floor((g.s + 6) / GAP));
    sun.follow(ahead.turn, place(g, g.s + 9, 0, 0, focus), dt);
    // choc : on joue les 5 images de la bonne rangée, puis il clignote tant qu'il est protégé
    if (hurt >= 0 && (hurt += dt) > HURT_ALL) hurt = -1;
    const ouch = hurt >= 0 && fell < 0 && !!image(hurtArt);
    if (ouch) { let n = 0, left = hurt; while (n < 4 && left > HURT[n]) left -= HURT[n++]; hurtArt.offset.set(n / 5, 1 - (side3 + 1) / 3); }
    suit.map = (ghost.material as THREE.MeshBasicMaterial).map = ouch ? hurtArt : calmArt;
    swim.position.copy(here); swim.position.y += bob - 0.12 + (ouch ? Math.sin(Math.min(1, hurt / 0.4) * Math.PI) * 0.35 : 0);
    if (ouch) swim.scale.set(w * CELL, w * CELL, 1); else swim.scale.set(w, w / aspect(calmArt), 1);
    // planche pas encore chargée : il vacille quand même
    face(swim, tilt + (hurt >= 0 && !ouch && fell < 0 ? Math.sin(hurt * 20) * 0.4 * (1 - hurt / HURT_ALL) : 0));
    suit.opacity = hurt < 0 && g.safe > 0 && Math.sin(g.time * 40) > 0.3 ? 0.45 : 1;
    // pièces et obstacles devant
    let nc = 0, nr = 0;
    const items: Item[] = g.track.items;
    for (let i = g.from; i < items.length && items[i].s < g.s + 175; i++) {
      const it = items[i];
      if (it.kind === "coin") {
        if (g.taken.has(it.n) || nc >= coins.length) continue;
        const m = coins[nc++]; place(g, it.s, it.a, 0.35 + depth(g.track.flow(it.s), it.a) + Math.sin(g.time * 4 + it.n) * 0.08, m.position); m.visible = true;
        face(m, it.a * 0.6); m.scale.set(Math.cos(g.time * 4 + it.n * 0.5) * 0.25 + 0.75, 1, 1);
      } else if (nr < rocks.length) {
        const m = rocks[nr], d = shades[nr++], k = ROCK, r = aspect(rockArt), hitNow = g.taken.has(it.n);
        const wet = depth(g.track.flow(it.s), it.a); place(g, it.s, it.a, wet * 0.7 + (wet ? Math.sin(g.time * 3 + it.n) * 0.05 : 0), m.position); d.position.copy(m.position); m.visible = d.visible = !hitNow;
        m.scale.set(Math.min(k, k * r), Math.min(k, k * r) / r, 1); face(m, it.a * 0.85);
        d.scale.setScalar(0.9); d.lookAt(A.copy(frameAt(g, Math.floor(it.s / GAP)).p).addScaledVector(UP, R)); d.translateZ(0.08);
      }
    }
    for (; nc < coins.length; nc++) coins[nc].visible = false;
    for (; nr < rocks.length; nr++) rocks[nr].visible = shades[nr].visible = false;
    flyer.visible = kick.t >= 0;
    if (kick.t >= 0) { kick.t += dt; kick.v.y -= 20 * dt; flyer.position.copy(kick.at.addScaledVector(kick.v, dt)); face(flyer, -kick.side * kick.t * 9); const r = aspect(rockArt), k = Math.min(ROCK, ROCK * r); flyer.scale.set(k, k / r, 1); if (kick.t > 1.1) kick.t = -1; }
    arches.forEach((o, i) => { const n = Math.ceil((g.s - 8) / 45), k = n + ((((i - n) % 5) + 5) % 5), f = frameAt(g, Math.min(first + frames.length - 1, Math.floor((k * 45) / GAP)));
      o.visible = k > 0; o.position.copy(f.p); o.rotation.y = f.turn;
      for (const side of [0, 1]) marks.setMatrixAt(i * 2 + side, k > 0 ? M.makeScale(5.4, 1, 5.4).setPosition(A.copy(f.p).addScaledVector(f.right, side ? 6.6 : -6.6).addScaledVector(UP, -FLOOR)) : M.makeScale(0, 0, 0));
    });
    // poteaux tous les 16 m, décor tous les 15 m en alternant les côtés
    const p0 = Math.ceil((i0 * GAP) / 16); for (let i = 0; i < 12; i++) { place(g, (p0 + i) * 16, 0, 0, A); posts.setMatrixAt(i, M.makeTranslation(A.x, A.y, A.z)); marks.setMatrixAt(10 + i, M.makeScale(3.6, 1, 3.6).setPosition(A.x, A.y - FLOOR, A.z)); } mark.time.value = g.time; posts.instanceMatrix.needsUpdate = true;
    const d0 = Math.ceil((g.s - 6) / 15);
    decor.forEach((m, i) => {
      const k = d0 + ((((i - d0) % 14) + 14) % 14), f = frameAt(g, Math.min(first + frames.length - 1, Math.floor((k * 15) / GAP))), side = k % 2 ? 1 : -1, z = (((k * 7919) % 100) + 100) % 100 / 100, tall = 9 + z * 5;
      m.visible = k > 0;
      m.position.copy(f.p).addScaledVector(f.right, side * (13 + z * 12)); stand(m, tall, aspect(trees[i % 2]), 22 + i);
    });
    // un petit objet tous les 8 m, entre le toboggan et les grands décors
    const t0 = Math.ceil((g.s - 8) / 8);
    small3.forEach((m, i) => {
      const k = t0 + ((((i - t0) % 22) + 22) % 22), f = frameAt(g, Math.min(first + frames.length - 1, Math.floor((k * 8) / GAP))), z = (((k * 6151) % 97) + 97) % 97 / 97;
      m.visible = k > 0; m.position.copy(f.p).addScaledVector(f.right, (Math.floor(k / 2) % 2 ? 1 : -1) * (8.6 + z * 7)); stand(m, 2.6 + z * 1.4, aspect(things[i % 2]), 36 + i);
    });
    marks.instanceMatrix.needsUpdate = true;
    ghost.position.copy(swim.position); ghost.rotation.copy(swim.rotation); ghost.scale.copy(swim.scale);
    bits.scale.value = gl.domElement.height / (2 * Math.tan((cam.fov * Math.PI) / 360)); bits.step(dt, g.time, cam.position);
    // miroir : le plan de l'eau un peu devant le nageur, penché comme elle dans le virage
    cam.updateMatrixWorld();
    const mid = g.track.flow(g.s + 5); place(g, g.s + 5, mid, depth(mid, mid), level0);
    upward.crossVectors(ahead.right, ahead.fwd).addScaledVector(ahead.right, -Math.sin(mid) * 0.8).normalize();
    wu.mirrorOn.value = 0;
    if (LEVELS[level].mirror) { pool.visible = bits.air.visible = false; if (mirror.render(gl, scene, cam, level0, upward)) { wu.mirrorOn.value = 1; wu.mirrorMat.value.copy(mirror.matrix); } pool.visible = bits.air.visible = true; }
    lens.uniforms.lines.value = calm ? 0 : Math.max(0, rush - 0.35) * 0.55; lens.uniforms.time.value = g.time;
    lens.render(scene, cam, 1, sun.dir, calm ? 0 : 0.45 + rush * 1.15, dt);
  }
  return {
    draw, resize,
    /** secondes depuis la chute, -1 si le nageur glisse encore */
    fallen: () => fell,
    dispose() { gone = true; trash.forEach((x) => x.dispose()); posts.dispose(); marks.dispose(); gl.dispose(); },
  };
}
// occlusion de contact sous les obstacles : un disque sombre qui s'efface vers le bord
const disc = new THREE.CircleGeometry(1, 20), shadow = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vUv; void main(){ gl_FragColor = vec4(0.01, 0.03, 0.09, 0.5 * pow(max(0.0, 1.0 - length(vUv - 0.5) * 2.0), 1.3)); }" });
export type View = ReturnType<typeof createView>;
