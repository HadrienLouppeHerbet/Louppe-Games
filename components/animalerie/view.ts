/** Ma petite animalerie : affichage 3D de la boutique (caméra au-dessus du joueur, un peu de biais). */
import * as THREE from "three";
import { texture, tube } from "@/components/kart/models";
import { materials, vehicle, type Rig } from "@/components/kart/vehicles";
import { BACK, CASH, COINS, DEPOT, DOOR, has, hint, INFO, mySpecies, openPads, PADS, PEN, roomEdge, SERVE, SHELF, short, SPECIES, type Agent, type Game, type Item, type Pad, type Species } from "@/lib/animalerie/game";
import { bowlKit, cashKit, COATS, depotKit, doll, fountainKit, icons, itemGeometry, kitMesh, lookOf, penKit, plantKit, shelfKit, shelfSpot, STAFF_LOOK, treeKit, type Doll } from "./models";

/** La caméra regarde de biais : les commandes du joueur sont tournées d'autant. */
export const YAW = 0.36;
const ITEMS: Item[] = [...SPECIES, "food"], MAX = 150;

export function createView(canvas: HTMLCanvasElement, g: Game, lang: "fr" | "en") {
  const en = lang === "en", L = en ? 1 : 0, pics = icons();
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  let ratio = Math.min(window.devicePixelRatio || 1, 1.75), slow = 0, zoom = 1;
  const mats = materials(gl), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
  scene.background = new THREE.Color(0xa9d98a);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 60 }); scene.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0xcdb9a4, 1.75));

  /* --- décor extérieur --- */
  const flat = (w: number, d: number, x: number, z: number, y: number, m: THREE.Material) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; return p; };
  const mat = (color: number | string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({ color, map: map ?? null });
  const slabs = texture(128, (c) => { c.fillStyle = "#e6dccb"; c.fillRect(0, 0, 128, 128); c.strokeStyle = "#cfc3ae"; c.lineWidth = 3; c.strokeRect(0, 0, 128, 128); c.strokeRect(0, 0, 64, 128); }); slabs.repeat.set(40, 5);
  scene.add(flat(160, 90, 8, 0, -0.06, mat(0x8fca6b)), flat(110, 9.4, 8, 13.7, -0.02, mat(0xffffff, slabs)), flat(110, 8, 8, 22.4, -0.03, mat(0x656b78)));
  for (let i = 0; i < 18; i++) scene.add(flat(2.6, 0.22, -42 + i * 6, 22.4, -0.01, mat(0xffffff)));
  const trees = [[-13, -4], [-14, 3], [-13, 17.6], [0, 17.8], [15, 17.8], [28, 17.6], [29, 2], [30, -5], [-4, -12], [6, -12.5], [18, -12], [38, 10], [-22, 8]];
  for (const [x, z] of trees) { const t = kitMesh(treeKit(), mats); t.position.set(x, 0, z); t.rotation.y = x; t.scale.setScalar(0.9 + ((x * 7) & 3) * 0.12); scene.add(t); }
  const traffic: { rig: Rig; x: number; v: number }[] = [["tractor", 0xe53935, 0xffd23b, -30, 5, 24], ["pickup", 0x42a5f5, 0xffffff, 40, -7, 20.6]].map(([id, a, b, x, v, z]) => {
    const rig = vehicle(id as "tractor", a as number, b as number, mats); rig.group.position.set(x as number, 0, z as number); rig.group.rotation.y = (v as number) > 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(rig.group); return { rig, x: x as number, v: v as number };
  });

  /* --- textes et panneaux --- */
  const board = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d")!); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const pill = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 6; c.stroke(); } };
  const write = (c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, max?: number) => { c.font = `900 ${size}px "Baloo 2", system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = color; c.fillText(s, x, y, max); };

  /* --- la boutique : refaite quand on agrandit --- */
  let shop = new THREE.Group(), built = -1;
  const grow: { o: THREE.Object3D; t: number }[] = [], pens = new Map<Species, { mound: THREE.Mesh }>();
  const toss = (o: THREE.Object3D) => o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); if (m.userData.own) { const y = m.material as THREE.MeshBasicMaterial; y.map?.dispose(); y.dispose(); } });
  const own = <T extends THREE.Object3D>(o: T) => { o.userData.own = true; return o; };
  function rebuild() {
    scene.remove(shop); toss(shop); shop = new THREE.Group(); pens.clear();
    const first = built < 0, fresh = first ? [] : g.built.slice(built); built = g.built.length;
    const edge = roomEdge(g), x0 = -10, W = edge - x0, mid = (edge + x0) / 2;
    const put = (o: THREE.Object3D, x: number, z: number, id?: string) => { o.position.set(x, 0, z); shop.add(o); if (id && fresh.includes(id)) { o.scale.setScalar(0.01); grow.push({ o, t: 0 }); } return o; };
    const tiles = texture(128, (c) => { c.fillStyle = "#fff6e6"; c.fillRect(0, 0, 128, 128); c.fillStyle = "#d3efe4"; c.fillRect(0, 0, 64, 64); c.fillRect(64, 64, 64, 64); }); tiles.repeat.set(W / 2.4, 13 / 2.4);
    const planks = texture(256, (c, r) => { for (let i = 0; i < 8; i++) { c.fillStyle = ["#e8bd86", "#e2b47b", "#edc691"][i % 3]; c.fillRect(0, i * 32, 256, 32); c.fillStyle = "#c9975f"; c.fillRect(0, i * 32, 256, 2); c.fillRect(r() * 250, i * 32, 2, 32); } }); planks.repeat.set(W / 4, 1.2);
    shop.add(own(flat(W, 13.2, mid, -2.4, 0, mat(0xffffff, tiles))), own(flat(W, 4.8, mid, 6.6, 0, mat(0xffffff, planks))));
    // murs : hauts au fond et à gauche, bas devant et à droite pour voir l'intérieur
    const wall = (w: number, h: number, d: number, x: number, z: number, color: number, band: number) => { const m = own(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color))), b = own(new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.16, d + 0.06), mat(band))), f = own(new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.3, d + 0.04), mat(band))); m.position.set(x, h / 2, z); b.position.set(x, h, z); f.position.set(x, 0.15, z); m.receiveShadow = b.castShadow = m.castShadow = true; shop.add(m, b, f); };
    wall(W + 0.4, 3, 0.3, mid, -9.05, 0xffe2b8, 0x2f8f83); wall(0.3, 3, 18.3, x0 - 0.05, 0, 0xffe9c9, 0x2f8f83); wall(0.3, 0.75, 18.3, edge + 0.05, 0, 0xffd49c, 0x2f8f83);
    wall(DOOR.x - 1.6 - x0, 0.75, 0.3, (x0 + DOOR.x - 1.6) / 2, 9, 0xffe2b8, 0x2f8f83); wall(edge - DOOR.x - 1.6, 0.75, 0.3, (edge + DOOR.x + 1.6) / 2, 9, 0xffe2b8, 0x2f8f83);
    shop.add(own(flat(3, 1.6, DOOR.x, 8.4, 0.012, new THREE.MeshLambertMaterial({ transparent: true, map: board(384, 200, (c) => { pill(c, 6, 6, 372, 188, 26, "#e8604c", "#b8402f"); write(c, en ? "WELCOME" : "BIENVENUE", 192, 104, 56, "#fff"); }) }))));
    const sign = own(new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.35), new THREE.MeshLambertMaterial({ transparent: true, map: board(1024, 188, (c) => { pill(c, 6, 6, 1012, 176, 60, "#2f8f83", "#ffd56b"); write(c, en ? "MY LITTLE PET SHOP" : "MA PETITE ANIMALERIE", 512, 100, 74, "#fff", 640); c.drawImage(pics.lapin, 20, 4, 176, 176); c.drawImage(pics.chien, 828, 4, 176, 176); }) }))); sign.position.set(mid, 2.05, -8.87); shop.add(sign);
    for (const s of mySpecies(g)) {
      const x = INFO[s].x, p = put(kitMesh(penKit(s), mats), x, PEN.z, s); put(kitMesh(shelfKit(s), mats), x, SHELF.z, s);
      const bowl = kitMesh(bowlKit(), mats), y = s === "poisson" ? 0.5 : s === "hamster" ? 0.34 : 0.12; bowl.position.set(-1.45, y, 1.05); p.add(bowl);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.matte), n = mound.geometry.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) new THREE.Color(0x9a5f2c).toArray(col, i * 3); mound.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3)); mound.position.set(-1.45, y + 0.15, 1.05); p.add(mound); pens.set(s, { mound });
    }
    put(kitMesh(depotKit(), mats), DEPOT.x, DEPOT.z); put(kitMesh(cashKit(), mats), CASH.x, CASH.z); put(kitMesh(plantKit(), mats), COINS.x - 1.3, 8); put(kitMesh(plantKit(), mats), edge - 0.7, 8.2); put(kitMesh(plantKit(), mats), -9.3, -8.2);
    if (has(g, "fontaine")) put(kitMesh(fountainKit(), mats), 17.5, 5.6, "fontaine");
    const spot = (x: number, z: number, r: number, c: string) => { const m = own(flat(r * 2, r * 2, x, z, 0.015, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: board(128, 128, (k) => { k.beginPath(); k.arc(64, 64, 56, 0, 7); k.fillStyle = c + "44"; k.fill(); k.lineWidth = 8; k.strokeStyle = c; k.setLineDash([22, 13]); k.stroke(); }) }))); shop.add(m); };
    spot(COINS.x, COINS.z, 1.05, "#e8a013"); if (!has(g, "caissier")) spot(SERVE.x, SERVE.z, 0.85, "#2f8f83");
    scene.add(shop);
  }

  /* --- zones à débloquer --- */
  const pads = new Map<string, { m: THREE.Mesh; cv: HTMLCanvasElement; map: THREE.CanvasTexture; key: string }>();
  function drawPads() {
    const open = openPads(g);
    for (const [id, p] of pads) if (!open.some((o) => o.id === id)) { scene.remove(p.m); p.map.dispose(); p.m.geometry.dispose(); pads.delete(id); }
    for (const o of open) {
      let p = pads.get(o.id);
      if (!p) { const cv = document.createElement("canvas"); cv.width = cv.height = 256; const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const m = flat(2.3, 2.3, o.x, o.z, 0.02, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.receiveShadow = false; m.rotation.z = YAW; scene.add(m); pads.set(o.id, (p = { m, cv, map, key: "" })); }
      const done = (g.paid[o.id] ?? 0) / o.cost, rich = g.money >= o.cost * (1 - done), key = `${Math.round(done * 100)}/${rich}`;
      if (key !== p.key) { p.key = key; paintPad(p.cv.getContext("2d")!, o, done, rich); p.map.needsUpdate = true; }
    }
  }
  function paintPad(c: CanvasRenderingContext2D, o: Pad, done: number, rich: boolean) {
    c.clearRect(0, 0, 256, 256); c.save(); c.beginPath(); c.roundRect(10, 10, 236, 236, 44); c.fillStyle = "#24406be0"; c.fill(); c.clip(); c.fillStyle = "#3fbf74"; c.fillRect(0, 256 * (1 - done), 256, 256); c.restore();
    c.beginPath(); c.roundRect(10, 10, 236, 236, 44); c.lineWidth = 9; c.setLineDash([26, 14]); c.strokeStyle = rich ? "#ffd93b" : "#ffffffaa"; c.stroke(); c.setLineDash([]);
    c.drawImage(pics[o.id], 60, 34, 136, 136); write(c, o.name[L], 128, 38, 32, "#fff", 210); pill(c, 48, 172, 160, 56, 28, "#0b1a38cc"); c.beginPath(); c.arc(78, 200, 17, 0, 7); c.fillStyle = "#ffd23b"; c.fill(); c.lineWidth = 5; c.strokeStyle = "#d18e10"; c.stroke(); write(c, short(Math.ceil(o.cost * (1 - done)), en), 146, 202, 40, rich ? "#ffe45e" : "#fff", 104);
  }

  /* --- animaux et sacs : un seul dessin par sorte --- */
  const herd = Object.fromEntries(ITEMS.map((i) => { const m = new THREE.InstancedMesh(itemGeometry(i), mats.matte, MAX); m.frustumCulled = false; m.castShadow = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); return [i, m]; })) as Record<Item, THREE.InstancedMesh>;
  const water = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 14, 10), new THREE.MeshStandardMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.35, roughness: 0.1, envMap: (mats.gloss as THREE.MeshStandardMaterial).envMap, depthWrite: false }), MAX); water.frustumCulled = false; scene.add(water);
  const pile = new THREE.InstancedMesh(tube(0.24, 0.24, 0.09, 0xffc928, 0, 0.045, 0, 0, 0, 16), mats.gloss, 90); pile.frustumCulled = false; pile.castShadow = true; scene.add(pile);
  const mess = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 5).scale(0.34, 0.03, 0.26), new THREE.MeshLambertMaterial({ color: 0x8a6a48 }), 24); mess.frustumCulled = false; scene.add(mess);
  const count = {} as Record<Item, number>; let bags = 0;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
  function place(i: Item, x: number, y: number, z: number, h: number, size: number, coat: number, roll = 0, bag = false) {
    if (count[i] >= MAX) return;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, h, roll)), S.setScalar(size)); herd[i].setMatrixAt(count[i], M); const c = i === "food" ? null : COATS[i]; herd[i].setColorAt(count[i]++, C.setHex(c ? c[coat % c.length] : 0xffffff));
    if (bag && bags < MAX) { M.compose(P.set(x, y + 0.38 * size, z), Q.identity(), S.setScalar(size)); water.setMatrixAt(bags++, M); }
  }
  const TALL: Record<Item, number> = { lapin: 0.44, hamster: 0.36, poisson: 0.44, perroquet: 0.5, chat: 0.5, chien: 0.52, food: 0.42 };
  /** ce que quelqu'un porte : une pile devant lui, qui penche un peu quand il court */
  function stack(a: Agent, d: Doll, now: number) {
    let y = 0.82; const n = a.carry.length;
    a.carry.forEach((i, k) => { const lean = a.moving ? Math.sin(now / 130 + k * 0.4) * 0.012 * k : 0, f = 0.48 - (a.moving ? k * 0.02 : 0); place(i, a.x + Math.sin(d.group.rotation.y) * f + Math.cos(a.h) * lean, y, a.z + Math.cos(d.group.rotation.y) * f, d.group.rotation.y, 0.62, k + n, lean, i === "poisson"); y += TALL[i]; });
  }

  /* --- personnages --- */
  const me = doll(STAFF_LOOK.me, mats), crew: Doll[] = [], folk = new Map<number, Doll>(); scene.add(me.group);
  const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
  function pose(d: Doll, a: Agent, dt: number, speed: number) {
    d.group.position.set(a.x, 0, a.z); d.group.rotation.y = turn(d.group.rotation.y, a.h, dt * 14); d.phase += dt * speed * 2.6;
    const w = a.moving ? Math.sin(d.phase) * 0.75 : 0; d.legs[0].rotation.x = w; d.legs[1].rotation.x = -w; d.body.position.y = a.moving ? Math.abs(Math.cos(d.phase)) * 0.06 : 0;
    const hold = a.carry.length ? -1.25 : 0; d.arms.forEach((m, i) => { m.rotation.x = hold || (i ? w : -w); m.rotation.z = (i ? 1 : -1) * (hold ? -0.15 : 0.16); });
  }

  /* --- bulles des clients, textes qui montent, flèche d'aide --- */
  const cache = new Map<string, THREE.CanvasTexture>(), bubbles = new Map<number, THREE.Sprite>();
  const bubble = (want: Species[]) => {
    const list = SPECIES.map((s) => [s, want.filter((w) => w === s).length] as const).filter((x) => x[1]), key = list.flat().join();
    if (!cache.has(key)) { const w = list.length * 118 + 16; const t = board(w, 150, (c) => { pill(c, 5, 5, w - 10, 116, 40, "#fff", "#24406b"); c.beginPath(); c.moveTo(w / 2 - 14, 121); c.lineTo(w / 2, 146); c.lineTo(w / 2 + 14, 121); c.fillStyle = "#fff"; c.fill(); list.forEach(([s, n], i) => { c.drawImage(pics[s], 8 + i * 118, 10, 100, 100); if (n > 1) { c.beginPath(); c.arc(98 + i * 118, 90, 22, 0, 7); c.fillStyle = "#e8604c"; c.fill(); write(c, String(n), 98 + i * 118, 92, 32, "#fff"); } }); }); t.userData = { w }; cache.set(key, t); }
    return cache.get(key)!;
  };
  const labels: { s: THREE.Sprite; t: number }[] = [];
  function label(text: string, x: number, y: number, z: number, color = "#ffe45e") {
    if (labels.length > 14) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, map: board(256, 80, (c) => { c.font = '900 58px "Baloo 2", system-ui, sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 12; c.lineJoin = "round"; c.strokeStyle = "#3b2500"; c.strokeText(text, 128, 42, 240); c.fillStyle = color; c.fillText(text, 128, 42, 240); }) })); s.scale.set(1.9, 0.6, 1); s.position.set(x, y, z); s.renderOrder = 9; scene.add(s); labels.push({ s, t: 0 });
  }
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), new THREE.MeshLambertMaterial(), 70); bits.frustumCulled = false; scene.add(bits);
  const confetti = Array.from({ length: 70 }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, life: 0 })); let next = 0;
  const burst = (x: number, z: number, n: number, gold = false) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 2.6; Object.assign(confetti[next], { x, y: 0.8, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 3 + Math.random() * 3.5, life: 1.3 }); bits.setColorAt(next, C.setHex(gold ? 0xffc928 : [0xff5a5f, 0xffd23b, 0x3fbf74, 0x42a5f5, 0xab47bc][i % 5])); next = (next + 1) % 70; } if (bits.instanceColor) bits.instanceColor.needsUpdate = true; };
  const arrow = kitMesh({ matte: [], glass: [], gloss: [tube(0.16, 0.16, 0.5, 0xff5a3c, 0, 0.75, 0, 0, 0, 12), tube(0.42, 0.01, 0.5, 0xff5a3c, 0, 0.27, 0, 0, 0, 16)] }, mats); scene.add(arrow);
  const guide = kitMesh({ matte: [], glass: [], gloss: [tube(0.02, 0.2, 0.46, 0xff5a3c, 0, 0.06, 0, Math.PI / 2, 0, 3)] }, mats); scene.add(guide);

  // cercle qui se remplit aux pieds du joueur quand il repose ce qu'il porte
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.98, 48), new THREE.MeshBasicMaterial({ color: 0xff7a2f, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);

  const eye = new THREE.Vector3(g.me.x, 0, g.me.z);
  const resize = () => { gl.setPixelRatio(ratio); gl.setSize(canvas.clientWidth, canvas.clientHeight, false); camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight); camera.updateProjectionMatrix(); };
  resize(); const watch = new ResizeObserver(resize); watch.observe(canvas);
  let last = 0, frames = 0, helpAt = 0, help: ReturnType<typeof hint> = null;

  return {
    icons: pics,
    cost: () => `${gl.info.render.calls} dessins, ${gl.info.render.triangles} triangles, finesse ${ratio.toFixed(2)}, ombres ${gl.shadowMap.enabled}`,
    zoom(k: number) { zoom = Math.max(0.7, Math.min(1.5, zoom * k)); },
    help: () => help,
    draw(now: number, still = false) {
      const raw = (now - last) / 1000 || 0.016, dt = Math.min(0.1, raw); last = now;
      // appareil lent : on baisse la finesse, puis on retire les ombres
      if (++frames > 40 && raw < 0.5) { slow = Math.max(0, slow + (raw > 0.026 ? 1 : -0.6)); if (slow > 45) { slow = 0; if (ratio > 0.9) { ratio = Math.max(0.85, ratio * 0.8); resize(); } else if (gl.shadowMap.enabled) { gl.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && "needsUpdate" in m) m.needsUpdate = true; }); } } }
      if (g.built.length !== built) rebuild();
      for (const e of g.events) {
        if (e.k === "sale") burst(e.x, e.z - 0.6, 5, true); else if (e.k === "coin") { label("+" + short(e.v!, en), g.me.x, 2.4, g.me.z); burst(e.x, e.z, 12, true); } else if (e.k === "clean") { label("+" + e.v, e.x, 1.4, e.z, "#9be7ff"); burst(e.x, e.z, 5); } else if (e.k === "build") burst(e.x, e.z, 40);
      }
      g.events.length = 0;
      for (const k of [...grow]) { k.t += dt * 1.8; const p = Math.min(1, k.t); k.o.scale.setScalar(Math.max(0.01, 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2)); if (p >= 1) grow.splice(grow.indexOf(k), 1); }
      drawPads();
      for (const i of ITEMS) count[i] = 0; bags = 0;
      const T = now / 1000;
      for (const s of mySpecies(g)) {
        const p = g.pens[s]!, x = INFO[s].x, m = pens.get(s)?.mound; if (m) { m.visible = p.food >= 1; m.scale.set(1, 0.3 + p.food * 0.09, 1); }
        for (let i = 0; i < p.ready; i++) {
          if (s === "perroquet") { const top = i > 2; place(s, x - 1.1 + (i % 3) * 1.1 + Math.floor(i / 6) * 0.4, top ? 1.38 : 0.78, PEN.z + (top ? -0.6 : 0.55), Math.sin(T * 0.7 + i * 2) * 0.5, 0.8, i, Math.sin(T * 2 + i) * 0.05); continue; }
          const v = s === "poisson" ? 0.45 : 0.2, a = T * v + i * 1.05, px = Math.sin(a) * 1.35 + Math.sin(i * 2.3) * 0.25, pz = Math.cos(a * 1.3 + i) * 0.6 + 0.35, dx = Math.cos(a) * 1.35, dz = -Math.sin(a * 1.3 + i) * 0.78, hop = s === "poisson" ? 0.75 + Math.sin(a * 2 + i) * 0.2 : (s === "hamster" ? 0.34 : 0.13) + Math.abs(Math.sin(T * (s === "lapin" ? 5 : 7) + i)) * (s === "lapin" ? 0.13 : 0.03);
          place(s, x + px, hop, PEN.z + pz, Math.atan2(dx, dz), 0.8, i);
        }
        for (let i = 0; i < g.shelf[s]!; i++) { const [a, b, c] = shelfSpot(i); place(s, x + a, b + Math.max(0, Math.sin(T * 3 + i * 1.7 + x)) * 0.03, SHELF.z + c, Math.sin(T * 0.8 + i * 2.1) * 0.35, 0.6, i, 0, s === "poisson"); }
      }
      pose(me, g.me, dt, 5.5); stack(g.me, me, now);
      g.staff.forEach((s, i) => { if (!crew[i]) { crew[i] = doll(STAFF_LOOK[s.kind], mats); scene.add(crew[i].group); } pose(crew[i], s, dt, 4); stack(s, crew[i], now); if (s.kind === "menage" && !s.moving) crew[i].arms[1].rotation.x = -0.8 + Math.sin(now / 120) * 0.4; });
      for (const [id, d] of folk) if (!g.clients.some((c) => c.id === id)) { scene.remove(d.group); folk.delete(id); const b = bubbles.get(id); if (b) { scene.remove(b); b.material.dispose(); bubbles.delete(id); } }
      for (const c of g.clients) {
        let d = folk.get(c.id); if (!d) { d = doll(lookOf(c.look % 24), mats); d.group.rotation.y = c.h; const k = 0.9 + (c.look % 5) * 0.035; d.group.scale.setScalar(k); scene.add(d.group); folk.set(c.id, d); }
        pose(d, c, dt, 3.2); stack(c, d, now);
        let b = bubbles.get(c.id); const show = c.want.length > 0 && c.z < 9;
        if (show && !b) { b = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); b.renderOrder = 5; bubbles.set(c.id, b); scene.add(b); }
        if (b) { b.visible = show; if (show) { const t = bubble(c.want); if (b.material.map !== t) { b.material.map = t; b.material.needsUpdate = true; const w = (t.userData as { w: number }).w; b.scale.set(w * 0.0062, 0.93, 1); } b.position.set(c.x, 2.25 + (c.carry.length ? 0.2 : 0), c.z); } }
      }
      for (const i of ITEMS) { herd[i].count = count[i]; herd[i].instanceMatrix.needsUpdate = true; if (herd[i].instanceColor) herd[i].instanceColor!.needsUpdate = true; }
      water.count = bags; water.instanceMatrix.needsUpdate = true;
      const coins = g.coins ? Math.min(90, Math.ceil(Math.sqrt(g.coins) * 2)) : 0;
      for (let i = 0; i < coins; i++) { M.compose(P.set(COINS.x - 0.55 + (i % 3) * 0.55, 0.02 + Math.floor(i / 9) * 0.1, COINS.z - 0.55 + (Math.floor(i / 3) % 3) * 0.55), Q.identity(), S.setScalar(1)); pile.setMatrixAt(i, M); } pile.count = coins; pile.instanceMatrix.needsUpdate = true;
      g.mess.forEach((m, i) => { for (let k = 0; k < 3; k++) { M.compose(P.set(m.x + (k - 1) * 0.3, 0.02, m.z + (k % 2) * 0.22), Q.identity(), S.setScalar((1 - m.t) * (k === 1 ? 1 : 0.6))); mess.setMatrixAt(i * 3 + k, M); } }); mess.count = g.mess.length * 3; mess.instanceMatrix.needsUpdate = true;
      confetti.forEach((b, i) => { b.life -= dt; b.vy -= dt * 9; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt; M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(T * 6 + i, T * 4, i)), S.setScalar(b.life > 0 ? Math.min(1, b.life * 2) : 0)); bits.setMatrixAt(i, M); }); bits.instanceMatrix.needsUpdate = true;
      for (const l of [...labels]) { l.t += dt; l.s.position.y += dt * 1.1; l.s.material.opacity = Math.min(1, 2.4 - l.t * 2); if (l.t > 1.2) { scene.remove(l.s); l.s.material.map?.dispose(); l.s.material.dispose(); labels.splice(labels.indexOf(l), 1); } }
      for (const v of traffic) { v.x += v.v * dt; if (v.x > 60) v.x = -50; if (v.x < -50) v.x = 60; v.rig.group.position.x = v.x; for (const w of v.rig.wheels) w.mesh.rotation.x += (Math.abs(v.v) * dt) / w.r; }
      // aide : une flèche au-dessus de la prochaine chose à faire, une autre aux pieds du joueur
      if (T > helpAt) { helpAt = T + 0.3; help = hint(g); }
      ring.visible = g.back.t > 0.3; if (ring.visible) { ring.position.set(g.me.x, 0.05, g.me.z); ring.geometry.setDrawRange(0, 6 * Math.ceil((48 * g.back.t) / BACK)); }
      const far = help ? Math.hypot(help.x - g.me.x, help.z - g.me.z) : 0;
      arrow.visible = !!help && far > 0.05; guide.visible = far > 2.2;
      if (help) { arrow.position.set(help.x, 2.3 + Math.sin(T * 5) * 0.2, help.z); arrow.rotation.y = T * 2; const h = Math.atan2(help.x - g.me.x, help.z - g.me.z); guide.position.set(g.me.x + Math.sin(h) * 1.05, 0.06, g.me.z + Math.cos(h) * 1.05); guide.rotation.y = h; }
      // caméra : plus haute quand l'écran est étroit
      eye.x += (g.me.x - eye.x) * Math.min(1, dt * 5); eye.z += (g.me.z - eye.z) * Math.min(1, dt * 5); if (still) eye.set(g.me.x, 0, g.me.z);
      const dist = Math.max(27, 17 / Math.max(0.42, camera.aspect)) * zoom, pitch = 0.86, lift = Math.cos(pitch) * dist;
      const ahead = 1.6; camera.position.set(eye.x + Math.sin(YAW) * lift, Math.sin(pitch) * dist, eye.z - ahead + Math.cos(YAW) * lift); camera.lookAt(eye.x, 0.6, eye.z - ahead); // un peu vers le fond : les enclos
      sun.position.set(eye.x - 7, 20, eye.z + 9); sun.target.position.copy(eye);
      gl.render(scene, camera);
    },
    dispose() { watch.disconnect(); toss(scene); for (const t of cache.values()) t.dispose(); gl.dispose(); },
  };
}
