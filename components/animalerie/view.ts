/** La rue des animaux : affichage 3D de la rue et des trois lieux (caméra au-dessus du joueur, un peu de biais). On ne montre d'un bâtiment que l'étage où l'on est. */
import * as THREE from "three";
import { ball, box, tube } from "@/components/kart/models";
import { soft, vehicle, type Rig } from "@/components/kart/vehicles";
import { BACK, BENCHES, CAFE, DECOR, desks, DOORWAY, floors, GLASS, has, hasLift, hint, lift, myPlaces, mySlots, openPads, PAD, padCost, PEN, petX, placeAt, PLACES, roomEdge, seatOf, SHELF, short, SITES, SLOT, SLOTS, stairs, STREET, TABLE, type Agent, type Game, type Item, type Pad, type Place } from "@/lib/animalerie/game";
import { barKit, benchKit, bowlKit, bushKit, cafeTableKit, careKit, cashKit, catTreeKit, coatOf, decorKit, depotKit, doll, egg, fountainKit, icons, itemGeometry, ITEMS, kitMesh, liftKit, lookOf, materials, paneKit, penKit, plantKit, railKit, shelfKit, shelfSpot, signKit, stairsKit, STAFF_LOOK, terraceKit, topOf, type Doll } from "./models";
import { createParticles, type Puff } from "@/components/kart/particles";
import { createPost, type Pool } from "@/components/kart/post";
import { makeSky } from "@/components/kart/sky";
import { grain, shared } from "@/components/kart/surface";
import { beamMaterial, beams, GRADES, LEVELS, matter, note, SCOPE, SKY, SUN } from "./light";
import { fuse, gardenFloor, grass, ground, ledgeKit, paper, planks, planterKit, siding, smudges, tiles, tone, topiaryKit, town, windowKit } from "./decor";

/** La caméra regarde de biais : les commandes du joueur sont tournées d'autant. */
export const YAW = 0.36;
const MAX = 150;
/** Hauteur d'un étage. */
const H = 3.4;
/** Parquet ciré : relief des lames, rugosité, reflet discret. */
const WAXED = { relief: [5, 0.45, 0.8] as [number, number, number], wax: 0.09, under: 2 };
/** Couleurs de chaque lieu : carrelage, plancher, murs, bandeau. */
const THEME: Record<Place, { tile: [string, string]; wood: string[]; wall: number; side: number; low: number; band: number; sign: string; mat: string; name: [string, string]; ends: [Item, Item] }> = {
  animalerie: { tile: ["#fff6e6", "#d3efe4"], wood: ["#e8bd86", "#e2b47b", "#edc691"], wall: 0xffe2b8, side: 0xffe9c9, low: 0xffd49c, band: 0x2f8f83, sign: "#2f8f83", mat: "#e8604c", name: ["L'ANIMALERIE", "THE PET SHOP"], ends: ["nain", "perroquet"] },
  salon: { tile: ["#fff4fa", "#d9eefb"], wood: ["#fbe3ee", "#f7d8e7", "#fdeaf3"], wall: 0xffd6e6, side: 0xffe2ee, low: 0xf6bcd4, band: 0xc24f8c, sign: "#c24f8c", mat: "#4aa8d8", name: ["SALON DE TOILETTAGE", "GROOMING SALON"], ends: ["savon", "persan"] },
  elevage: { tile: ["#efdcae", "#e6cf98"], wood: ["#c89a63", "#c08f57", "#cfa370"], wall: 0xd9694f, side: 0xe07a5e, low: 0xf3e3cd, band: 0xfff1dc, sign: "#7a3b26", mat: "#5f9e4a", name: ["L'ÉLEVAGE", "THE FARM"], ends: ["golden", "siamois"] },
};
const iconOf = (o: Pad) => (o.kind === "soigneur" && o.place === "salon" ? "toiletteur" : o.kind === "slot" || o.kind === "place" || o.kind === "deco" ? o.id : o.kind);

/** Qualité d'image : « auto » s'adapte à l'appareil, « low » est la plus fluide, « hd » la plus belle. */
export type Quality = "auto" | "low" | "hd";
export function createView(canvas: HTMLCanvasElement, g: Game, lang: "fr" | "en", start: Quality = "auto") {
  const en = lang === "en", L = en ? 1 : 0, pics = icons();
  const touch = window.matchMedia("(pointer: coarse)").matches, calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = new THREE.WebGLRenderer({ canvas, antialias: start === "low", powerPreference: "high-performance" });
  gl.shadowMap.type = THREE.PCFShadowMap; gl.info.autoReset = false;
  gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.14;
  // sans images à grande plage de lumière, on reste sur l'affichage simple
  const able = gl.extensions.has("EXT_color_buffer_float") || gl.extensions.has("EXT_color_buffer_half_float");
  const first = (q: Quality) => (!able || q === "low" ? 4 : q === "hd" ? 0 : touch ? 2 : 1);
  let quality = start, rank = first(start), plain = LEVELS[rank].plain, ratio = 1, slow = 0, zoom = 1;
  const mats = materials(gl), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 200); camera.layers.enable(1);
  // le ciel calculé éclaire tout et se voit dans l'eau, les vitres et les objets vernis ; `common` : grain, heure et miroir partagés par les matières
  const common = shared(), sky = makeSky(gl, SKY, 128); common.uGrain.value = grain(256); scene.environment = sky.env;
  scene.background = new THREE.Color(0xa9d98a);
  const sun = new THREE.DirectionalLight(0xffe9c4, 2.75), hemi = new THREE.HemisphereLight(0xe4efff, 0xc9a67e, 1.3); sun.castShadow = true; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 60 }); scene.add(sun, sun.target, hemi);
  const post = createPost(gl, sun, common, GRADES.rue, new THREE.Color(0xffe6bd), SCOPE), looks = matter(common, touch ? 256 : 512), ray = beamMaterial(common);
  /** Les bulles et les textes sont dessinés après les effets : toujours nets. */
  const ui = new THREE.Scene();
  /** Matières simples ou complètes selon la qualité, pour tout ce qu'on ajoute au décor. */
  const add = <T extends THREE.Object3D>(o: T) => { looks.dress(o, plain); scene.add(o); return o; };
  const blot = smudges();

  /* --- décor extérieur --- */
  const flat = (w: number, d: number, x: number, z: number, y: number, m: THREE.Material) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; return p; };
  const mat = (color: number | string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({ color, map: map ?? null });
  const city = town(mats, flat); city.traverse((x) => x.layers.set(1)); add(city); const turf = grass();
  // les voitures suivent un trajet : le minibus scolaire prend la rue puis tourne vers le bas, le pick-up canin descend l'autre route puis entre dans la rue
  const path = (pts: [number, number][]) => { const c = new THREE.CurvePath<THREE.Vector3>(), v = pts.map(([x, z]) => new THREE.Vector3(x, 0, z)); c.add(new THREE.LineCurve3(v[0], v[1])); c.add(new THREE.QuadraticBezierCurve3(v[1], v[2], v[3])); c.add(new THREE.LineCurve3(v[3], v[4])); return c; };
  const traffic: { rig: Rig; way: THREE.CurvePath<THREE.Vector3>; long: number; at: number; v: number; now: number; stops: { x: number; z: number; d: number }[] }[] = ([["minibus", 0x1f7a4d, 0xffd23b, 5, [[-34, 24.4], [27, 24.4], [33, 24.4], [33, 30], [33, 88]]], ["canin", 0x42a5f5, 0xffffff, 7, [[33, -50], [33, 15], [33, 20.4], [27, 20.4], [-34, 20.4]]]] as [string, number, number, number, [number, number][]][]).map(([id, a, b, v, pts]) => {
    const rig = vehicle(id as "minibus", a, b, mats), way = path(pts), long = way.getLength(), stops: { x: number; z: number; d: number }[] = []; rig.group.traverse((x) => { x.layers.set(1); const m = x as THREE.Mesh; if (m.material === mats.sculpt || m.material === mats.matte) m.castShadow = m.receiveShadow = true; }); add(rig.group);
    for (const q of [{ x: STREET.crossing, z: 22.4 }, { x: 35, z: STREET.gate }]) for (let d = 0; d < long; d += 0.5) { const w = way.getPointAt(d / long); if (Math.hypot(w.x - q.x, w.z - q.z) < 2.6) { stops.push({ ...q, d }); break; } }
    return { rig, way, long, at: long * 0.2, v, now: v, stops };
  });

  /* --- textes et panneaux --- */
  const board = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d")!); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const pill = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 6; c.stroke(); } };
  const write = (c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, max?: number) => { c.font = `900 ${size}px "Baloo 2", system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = color; c.fillText(s, x, y, max); };

  /* --- les lieux : un groupe par étage, refait quand on y construit --- */
  const rooms = new Map<Place, THREE.Group[]>(), lots = new Map<Place, THREE.Group>(); let built = -1;
  const grow: { o: THREE.Object3D; t: number }[] = [], mounds = new Map<string, THREE.Mesh>();
  const toss = (o: THREE.Object3D) => o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); if (m.userData.own) looks.drop(m); });
  const own = <T extends THREE.Object3D>(o: T) => { o.userData.own = true; return o; };
  function rebuild() {
    const first = built < 0, fresh = first ? [] : g.built.slice(built); built = g.built.length;
    for (const p of PLACES) {
      if (!has(g, p)) { if (!lots.has(p)) { const l = add(forSale(p)); lots.set(p, l); } continue; }
      const l = lots.get(p); if (l) { scene.remove(l); toss(l); lots.delete(p); }
      if (first || !rooms.has(p) || fresh.some((id) => (PAD[id] ?? SLOT[id])?.place === p)) {
        for (const old of rooms.get(p) ?? []) { scene.remove(old); toss(old); }
        const list = Array.from({ length: floors(g, p) }, (_, f) => room(p, f, fresh)); rooms.set(p, list); list.forEach(add);
      }
    }
  }
  /** Terrain à vendre : un panneau et un carré d'herbe tondue. */
  function forSale(p: Place) {
    const s = SITES[p], o = new THREE.Group(), w = s.edge[0] - s.x0, t = THEME[p], sign = kitMesh(signKit(), mats), x = p === "elevage" ? 45.4 : s.door.x - (p === "salon" ? 3.4 : 0), z = p === "salon" ? 32 : p === "elevage" ? 11.5 : 8.2;
    o.add(own(flat(w, s.s - s.n, (s.x0 + s.edge[0]) / 2, (s.n + s.s) / 2, -0.03, mat(0xfbfff0, (() => { const t = turf.clone(); t.repeat.set(w / 8, (s.s - s.n) / 8); t.needsUpdate = true; return t; })())))); sign.position.set(x, 0, z); o.add(sign);
    const m = own(new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.36), new THREE.MeshLambertMaterial({ map: board(640, 280, (c) => { c.fillStyle = "#fff7e6"; c.fillRect(0, 0, 640, 280); pill(c, 10, 10, 620, 92, 24, t.sign); write(c, en ? "FOR SALE" : "À VENDRE", 320, 60, 66, "#fff"); c.drawImage(pics[p], 24, 112, 156, 156); write(c, s.name[L], 408, 192, 58, "#3b2a1c", 420); }) }))); m.position.set(x, 1.9, z + 0.07); o.add(m);
    return o;
  }
  /** L'élevage : un jardin clos, les box dehors, et une petite maison pour les caisses et la réserve. */
  const lawns = new Map<number, THREE.Material>();
  function garden(fresh: string[]) {
    const p: Place = "elevage", o = new THREE.Group(), s = SITES[p], t = THEME[p], h = s.house!, edge = roomEdge(g, p), W = edge - s.x0, mid = (edge + s.x0) / 2, cz = (s.n + s.s) / 2, hx = h.x - h.w / 2, hz = h.z + h.d / 2, gap = h.x + DOORWAY;
    const put = (m: THREE.Object3D, x: number, z: number, id?: string) => { ground(m); m.position.set(x, 0, z); if (id && fresh.includes(id)) { o.add(m); m.scale.setScalar(0.01); grow.push({ o: m, t: 0 }); } else solid.add(m); return m; };
    if (!lawns.has(edge)) lawns.set(edge, gardenFloor(s.x0, s.n, W, s.s - s.n, [[(s.x0 + edge - 1.4) / 2, 15, edge - s.x0 - 1.4, 3], [gap, 12.5, 2.6, 4], [(s.x0 + edge - 1.4) / 2, 25.4, edge - s.x0 - 1.4, 2.6], [51.2, 20, 2.2, 12], ...(edge > 70 ? [[67.75, 21, 2, 11], [70, 11.4, 12, 2.2]] as [number, number, number, number][] : [])]));
    o.add(flat(W, s.s - s.n, mid, cz, 0, lawns.get(edge)!));
    // clôture du jardin, ouverte au portail
    for (const [a, b, c, d] of [[s.x0, s.n, edge, s.n], [edge, s.n, edge, s.s], [s.x0, s.s, edge, s.s], [s.x0, s.n, s.x0, s.door.z - 1.6], [s.x0, s.door.z + 1.6, s.x0, s.s]]) solid.add(kitMesh(railKit(a, b, c, d), mats));
    const arch = kitMesh({ glass: [], gloss: [-1.6, 1.6].map((z) => tube(0.13, 0.13, 0.26, 0xfff0b0, 0, 2.42, z, 0, 0, 10)), matte: [...[-1.6, 1.6].flatMap((z) => [soft(0.42, 2.1, 0.42, 0xa8553d, 0, 1.05, z, 0.06), soft(0.56, 0.18, 0.56, 0xfff1dc, 0, 2.18, z, 0.05), ...[0, 1, 2, 3].map((i) => egg(0.17, 0.15, 0.17, i % 2 ? 0x5fae4b : 0x74c05c, 0.16, 0.35 + i * 0.36, z + (i % 2 ? 0.2 : -0.18))), ...[0, 1, 2].map((i) => ball(0.075, i % 2 ? 0xffffff : 0xff7aa8, 0.3, 0.5 + i * 0.4, z + (i % 2 ? 0.16 : -0.16), 7))])] }, mats); ground(arch); arch.position.set(s.door.x, 0, s.door.z); solid.add(arch);
    // la maison : murs hauts au fond et à gauche, bas ailleurs
    const floor = planks(t.wood); floor.repeat.set(3.2, 2.2);
    o.add(own(flat(h.w, h.d, h.x, h.z, 0.012, note(mat(0xffffff, floor), { ...WAXED, key: "bois-elevage" }))));
    const wall = (w: number, y: number, d: number, x: number, z: number, color: number) => { solid.add(kitMesh({ gloss: [], glass: [], matte: [box(w, y, d, color, x, y / 2, z), box(w + 0.1, 0.18, d + 0.1, t.band, x, y, z)] }, mats)); };
    wall(h.w + 0.3, 3, 0.3, h.x, s.n + 0.05, t.wall); wall(0.3, 3, h.d, hx, h.z, t.side); wall(0.3, 0.8, h.d, hx + h.w, h.z, t.wall); wall(gap - 1.3 - hx, 0.8, 0.3, (hx + gap - 1.3) / 2, hz, t.wall); wall(hx + h.w - gap - 1.3, 0.8, 0.3, (hx + h.w + gap + 1.3) / 2, hz, t.wall);
    skin(o, h.w - 0.1, 3, h.x, s.n + 0.215, 0, siding(t.wall), "bardage"); skin(o, h.d - 0.1, 3, hx + 0.165, h.z, Math.PI / 2, siding(t.side), "bardage"); corner(o, h.w, h.x, s.n + 0.2, 0); corner(o, h.d, hx + 0.15, h.z, Math.PI / 2);
    hang(windowKit(0xfff1dc), h.x - 4.6, 1.95, s.n + 0.22, 0); hang(windowKit(0xfff1dc), h.x + 5.3, 1.95, s.n + 0.22, 0); hang(ledgeKit(0x5f9e4a), hx + 0.17, 1.9, h.z + 2.6, Math.PI / 2);
    for (const [x, w] of [[(hx + gap - 1.3) / 2, gap - 1.3 - hx], [(hx + h.w + gap + 1.3) / 2, hx + h.w - gap - 1.3]]) hang(planterKit(w - 0.8, 0xa8553d), x, 0, hz + 0.42, 0);
    const sign = own(new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.17), new THREE.MeshLambertMaterial({ transparent: true, map: board(1024, 188, (c) => { pill(c, 6, 6, 1012, 176, 60, t.sign, "#ffd56b"); write(c, t.name[L], 512, 100, 92, "#fff", 640); c.drawImage(pics.golden, 20, 4, 176, 176); c.drawImage(pics.siamois, 828, 4, 176, 176); }) }))); sign.position.set(h.x + 0.5, 2.05, s.n + 0.27); o.add(sign);
    o.add(own(flat(2.4, 1.3, gap, hz + 0.9, 0.02, new THREE.MeshLambertMaterial({ transparent: true, map: board(384, 200, (c) => { pill(c, 6, 6, 372, 188, 26, t.mat); write(c, en ? "WELCOME" : "BIENVENUE", 192, 104, 56, "#fff"); }) }))));
    for (const { id, x, z } of mySlots(g, p)) {
      const k = put(new THREE.Group(), x, z, id), yard = kitMesh(penKit(id), mats); yard.scale.set(1.25, 1.1, 1.17); k.add(yard);
      const bowl = kitMesh(bowlKit(), mats); bowl.position.set(-1.8, 0.13, 1.2); k.add(bowl);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.matte), n = mound.geometry.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) new THREE.Color(0x9a5f2c).toArray(col, i * 3); mound.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3)); mound.position.set(x - 1.8, 0.28, z + 1.2); o.add(mound); mounds.set(id, mound);
      const tag = own(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.62), new THREE.MeshLambertMaterial({ transparent: true, map: board(384, 126, (c) => { pill(c, 5, 5, 374, 116, 30, "#fff7e6", "#7a3b26"); write(c, SLOT[id].name[L], 192, 66, 50, "#5a2c1c", 346); }) }))); tag.position.set(1.2, 0.66, 2.04); tag.rotation.x = -0.35; k.add(tag); ground(yard);
    }
    put(kitMesh(depotKit(s.feed), mats), s.depot.x, s.depot.z); put(kitMesh(plantKit(), mats), s.coins.x - 1.3, s.cash.z + 2);
    for (const d of desks(g, p)) { put(kitMesh(cashKit(), mats), d.x, d.z, d.i ? `e.caisse${d.i + 1}` : undefined); if (!has(g, d.i ? `e.caissier${d.i + 1}` : "e.caissier")) spot(o, d.serve[0], d.serve[1], 0.85, "#2f8f83"); }
    spot(o, s.coins.x, s.coins.z, 1.05, "#e8a013");
    if (has(g, "e.fontaine")) put(kitMesh(fountainKit(), mats), s.fountain.x, s.fountain.z, "e.fontaine");
    if (has(g, "e.agilite")) put(kitMesh(decorKit("e.agilite"), mats), DECOR["e.agilite"].box.x, DECOR["e.agilite"].box.z, "e.agilite");
    [[44.4, 35.8], [53, 35.9], [59.4, 35.7], [44.1, 11.8], ...(edge > 70 ? [[62.7, 3.4], [69.8, 3.4], [75.9, 11.6], [75.8, 26.5], [67.7, 35.8], [75.8, 35.8], [63, 35.9]] : [[62, 4], [62, 27]])].forEach(([x, z], i) => put(kitMesh(bushKit([0xff7aa8, 0xffd23b, 0xb18bea][i % 3]), mats), x, z));
    return settleIn(o);
  }
  const spot = (o: THREE.Group, x: number, z: number, q: number, c: string) => o.add(own(flat(q * 2, q * 2, x, z, 0.02, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: board(128, 128, (k) => { k.beginPath(); k.arc(64, 64, 56, 0, 7); k.fillStyle = c + "44"; k.fill(); k.lineWidth = 8; k.strokeStyle = c; k.setLineDash([22, 13]); k.stroke(); }) }))));
  /** Papier peint ou bardage posé contre un mur haut ; ombre douce au pied des murs ; objet accroché. */
  const skin = (o: THREE.Group, w: number, h: number, x: number, z: number, turn: number, map: THREE.Texture, key: string) => { if (w <= 0.1) return; map.repeat.set(w / 2, 1); const m = own(new THREE.Mesh(new THREE.PlaneGeometry(w, h), note(mat(0xffffff, map), { relief: [4, 0.75, 0.9], key }))); m.position.set(x, h / 2, z); m.rotation.y = turn; m.receiveShadow = true; o.add(m); };
  const corner = (o: THREE.Group, w: number, x: number, z: number, turn: number) => { const m = own(new THREE.Mesh(new THREE.PlaneGeometry(w, 1.1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: board(8, 64, (c) => { const k = c.createLinearGradient(0, 0, 0, 64); k.addColorStop(0, "#2b163070"); k.addColorStop(1, "#2b163000"); c.fillStyle = k; c.fillRect(0, 0, 8, 64); }) }))); m.rotation.set(-Math.PI / 2, 0, turn); m.position.set(x + (turn ? 0.55 : 0), 0.016, z + (turn ? 0 : 0.55)); m.renderOrder = -1; o.add(m); };
  const hang = (k: Parameters<typeof kitMesh>[0], x: number, y: number, z: number, turn: number) => { const m = kitMesh(k, mats); if (!y) ground(m); m.position.set(x, y, z); m.rotation.y = turn; fixed.add(m); };
  /** Meubles et murs d'un étage : fondus ensemble, sauf ce qui vient d'être acheté et grandit encore. */
  let solid = new THREE.Group(), fixed = new THREE.Group(), sunny: { x: number; y: number; z: number }[] = []; const settleIn = (o: THREE.Group) => { if (fixed.children.length) o.add(fuse(fixed, 30, false)); fixed = new THREE.Group(); if (solid.children.length) o.add(fuse(solid, 16)); solid = new THREE.Group(); if (sunny.length) { const b = beams(sunny, ray); b.visible = !plain; b.userData.beam = true; o.add(b); } sunny = []; return o; };
  /** Tableau : un animal encadré. */
  const picture = (o: THREE.Group, i: string, x: number, z: number, turn: number, color: string) => { const m = own(new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), mat(0xffffff, board(192, 192, (c) => { c.fillStyle = "#b9793f"; c.fillRect(0, 0, 192, 192); c.fillStyle = "#e0a566"; c.fillRect(5, 5, 182, 182); c.fillStyle = color; c.fillRect(18, 18, 156, 156); c.beginPath(); c.arc(96, 104, 62, 0, 7); c.fillStyle = "#ffffff88"; c.fill(); c.drawImage(pics[i], 28, 28, 136, 136); })))); m.position.set(x, 2, z); m.rotation.y = turn; o.add(m); };
  /** Tapis à bordure, sous les vitrines et les tables. */
  const rug = (o: THREE.Group, x: number, z: number, w: number, d: number, color: string) => o.add(own(flat(w, d, x, z, 0.005, new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, map: board(512, Math.round((512 * d) / w), (c) => { const H2 = Math.round((512 * d) / w); pill(c, 2, 2, 508, H2 - 4, 46, tone(color, -0.12)); pill(c, 16, 16, 480, H2 - 32, 34, "#fff4e0"); pill(c, 30, 30, 452, H2 - 60, 26, "#ffe8c6"); c.setLineDash([14, 12]); c.lineWidth = 5; c.strokeStyle = color; c.beginPath(); c.roundRect(44, 44, 424, H2 - 88, 18); c.stroke(); }) }))));
  /** Un étage d'un lieu, meubles compris. */
  function room(p: Place, f: number, fresh: string[]) {
    if (p === "elevage") return garden(fresh);
    const o = new THREE.Group(), s = SITES[p], t = THEME[p], edge = roomEdge(g, p), x0 = s.x0, W = edge - x0, mid = (edge + x0) / 2, D = s.s - s.n, cz = (s.n + s.s) / 2, deck = p === "animalerie" && f === CAFE.f, end = deck ? CAFE.x : edge, W1 = end - x0, mid1 = (end + x0) / 2; o.position.y = f * H;
    const put = (m: THREE.Object3D, x: number, z: number, id?: string) => { ground(m); m.position.set(x, 0, z); if (id && fresh.includes(id)) { o.add(m); m.scale.setScalar(0.01); grow.push({ o: m, t: 0 }); } else solid.add(m); return m; };
    const check = tiles(t.tile), floor = planks(t.wood); floor.repeat.set(W / 4.2, 1.2);
    // plancher devant la caisse, carrelage ailleurs ; aux étages, le carrelage va jusqu'au bout
    const front = f ? 0 : 4.8, far = p === "salon"; check.repeat.set(W1 / 2.4, (D - front) / 2.4);
    o.add(own(flat(W1, D - front, mid1, cz + (far ? front : -front) / 2, 0, note(mat(0xffffff, check), { relief: [5, 0.3, 0.75], key: "carreaux-" + p, wax: 0.13, under: 2 })))); if (front) o.add(own(flat(W, front, mid, far ? s.n + front / 2 : s.s - front / 2, 0, note(mat(0xffffff, floor), { ...WAXED, key: "bois-" + p })))); else floor.dispose();
    // murs : hauts au fond et à gauche, bas devant et à droite pour voir l'intérieur
    const wall = (w: number, h: number, d: number, x: number, z: number, color: number) => { if (w <= 0) return; solid.add(kitMesh({ gloss: [], glass: [], matte: [box(w, h, d, color, x, h / 2, z), box(w + 0.06, 0.16, d + 0.06, t.band, x, h, z), box(w + 0.04, 0.3, d + 0.04, t.band, x, 0.15, z)] }, mats)); };
    const gate = (z: number, h: number, color: number) => { wall(s.door.x - 1.6 - x0, h, 0.3, (x0 + s.door.x - 1.6) / 2, z, color); wall(edge - s.door.x - 1.6, h, 0.3, (edge + s.door.x + 1.6) / 2, z, color); };
    if (far && !f) gate(s.n - 0.05, 3, t.wall); else wall(W1 + 0.4, 3, 0.3, mid1, s.n - 0.05, t.wall);
    wall(0.3, 3, D + 0.3, x0 - 0.05, cz, t.side); if (!deck) wall(0.3, 0.75, D + 0.3, edge + 0.05, cz, t.low);
    if (far || f) wall(W1 + 0.4, 0.75, 0.3, mid1, s.s, t.low); else gate(s.s, 0.75, t.low);
    if (deck) terrace(o);
    // l'habillage : papier peint, coins ombrés, fenêtres, tableaux, jardinières devant la vitrine
    const open = far && !f, back = open ? [[x0 + 0.1, s.door.x - 1.6], [s.door.x + 1.6, edge]] : [[x0 + 0.1, end]], sx = far ? (f ? 3 : 1.2) : f || edge < 20 ? -1 : 20;
    for (const [a, b] of back) { skin(o, b - a, 2.96, (a + b) / 2, s.n + 0.105, 0, paper(t.wall, t.band), "papier-" + p); corner(o, b - a, (a + b) / 2, s.n + 0.1, 0); }
    skin(o, D, 2.96, x0 + 0.105, cz, Math.PI / 2, paper(t.side, t.band), "papier-" + p); corner(o, D, x0 + 0.1, cz, Math.PI / 2);
    const busy: [number, number][] = [[sx, 3.8], ...(open ? [[s.door.x, 1.7] as [number, number]] : []), ...(floors(g, p) > 1 || hasLift(g, p) ? [[s.stairs!, 1], [s.lift!, 1.2]] as [number, number][] : [])], love = p === "salon" ? ["persan", "husky", "noeud", "siamois"] : ["belier", "perruche", "rouge", "cochon", "perroquet"]; let n = 0;
    for (let x = x0 + 2.1; x < end - 1; x += 0.5) if (!busy.some(([a, w]) => Math.abs(x - a) < w + 0.95)) { if (n % 2) picture(o, love[(n >> 1) % love.length], x, s.n + 0.125, 0, tone(t.band, 0.6)); else hang(windowKit(t.band), x, 1.98, s.n + 0.11, 0); busy.push([x, 1.35]); n++; }
    for (let z = s.n + (far ? 2.6 : 2.4), k = 0; z < s.s - 1.4; z += 3.1, k++) if (Math.abs(z - s.depot.z) > 0.4 || f) { if (k % 3 === 0) { hang(windowKit(t.band), x0 + 0.11, 1.98, z, Math.PI / 2); sunny.push({ x: x0 + 0.16, y: 1.98, z }); } else if (k % 3 === 1) hang(ledgeKit(t.band), x0 + 0.11, 1.75, z, Math.PI / 2); else picture(o, love[(k + f + 1) % love.length], x0 + 0.125, z, Math.PI / 2, tone(t.band, 0.6)); }
    if (!f) for (const [a, b] of far ? [[x0, edge]] : [[x0, s.door.x - 2.3], [s.door.x + 2.3, edge]]) { const m = Math.max(1, Math.round((b - a) / 4)), w = (b - a) / m; for (let i = 0; i < m; i++) hang(planterKit(w - 0.9, t.band), a + w * (i + 0.5), 0, s.s + 0.42, 0); }
    if (!f && !far) for (const k of [-1.95, 1.95]) hang(topiaryKit(t.band), s.door.x + k, 0, s.s + 0.42, 0);
    // aux étages : la façade des niveaux du dessous, avec ses fenêtres
    if (f) {
      const h = f * H, face = (w: number, turn: number, x: number, z: number) => { const m = own(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(0xffffff, board(1024, Math.round((1024 * h) / w), (c) => { const ch = (1024 * h) / w, u = 1024 / w; c.fillStyle = "#" + new THREE.Color(t.low).getHexString(); c.fillRect(0, 0, 1024, ch); for (let k = 0; k < f; k++) for (let i = 0; i < Math.floor(w / 4); i++) { pill(c, (i + 0.5) * (1024 / Math.floor(w / 4)) - u, (k * H + 0.9) * u, 2 * u, 1.7 * u, 0.15 * u, "#bfe6f7", "#ffffff"); } c.fillStyle = "#" + new THREE.Color(t.band).getHexString(); for (let k = 0; k < f; k++) c.fillRect(0, k * H * u, 1024, 0.22 * u); })))); m.rotation.y = turn; m.position.set(x, -h / 2, z); o.add(m); };
      face(W + 0.4, 0, mid, s.s + 0.16); face(D + 0.3, Math.PI / 2, edge + 0.21, cz);
    }
    if (!f) { const w = flat(3, 1.6, s.door.x, far ? s.n + 0.9 : s.s - 0.6, 0.012, new THREE.MeshLambertMaterial({ transparent: true, map: board(384, 200, (c) => { pill(c, 6, 6, 372, 188, 26, t.mat); write(c, en ? "WELCOME" : "BIENVENUE", 192, 104, 56, "#fff"); }) })); o.add(own(w)); }
    const title = f ? (en ? ["", "1ST FLOOR", "2ND FLOOR"] : ["", "1ER ÉTAGE", "2E ÉTAGE"])[f] : t.name[L]; const sign = own(new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.35), new THREE.MeshLambertMaterial({ transparent: true, map: board(1024, 188, (c) => { pill(c, 6, 6, 1012, 176, 60, t.sign, "#ffd56b"); write(c, title, 512, 100, 74, "#fff", 640); c.drawImage(pics[t.ends[0]], 20, 4, 176, 176); c.drawImage(pics[t.ends[1]], 828, 4, 176, 176); }) }))); sign.position.set(sx, 2.05, s.n + 0.17); o.add(sign);
    for (const { id, x, kind, w, d } of mySlots(g, p, f)) {
      const hue = "#" + new THREE.Color(t.band).getHexString();
      if (kind === "care") { rug(o, x, TABLE.z, w + 1.1, d + 1.2, hue); put(kitMesh(careKit(id), mats), x, TABLE.z, id); continue; }
      if (kind === "cafe") { put(kitMesh(barKit(id), mats), x, PEN.z, id); for (const z of CAFE.tables) put(kitMesh(cafeTableKit(id, CAFE.seat), mats), x, z, id); continue; }
      const k = put(kitMesh(penKit(id), mats), x, PEN.z, id), fam = SLOT[id].family; rug(o, x, SHELF.z, 4, 2.6, hue); put(kitMesh(shelfKit(id), mats), x, SHELF.z, id);
      if (kind === "goods") continue;
      const bowl = kitMesh(bowlKit(), mats), y = fam === "poisson" ? 0.5 : fam === "cochon" ? 0.34 : 0.12; bowl.position.set(-1.45, y, 1.05); k.add(bowl);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.matte), n = mound.geometry.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) new THREE.Color(0x9a5f2c).toArray(col, i * 3); mound.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3)); mound.position.set(x - 1.45, y + 0.15, PEN.z + 1.05); o.add(mound); mounds.set(id, mound);
    }
    put(kitMesh(depotKit(s.feed), mats), s.depot.x, s.depot.z); put(kitMesh(plantKit(), mats), edge - 0.8, s.s - 0.8); put(kitMesh(plantKit(), mats), x0 + 0.7, s.n + 0.8);
    if (floors(g, p) > 1 && f < 2) { const b = stairs(p).box; put(kitMesh(stairsKit(H, f === 1), mats), b.x, b.z, `${s.key}.etage1`); }
    if (hasLift(g, p)) { const b = lift(p).box; put(kitMesh(liftKit(), mats), b.x, b.z, `${s.key}.ascenseur`); }
    for (const d of desks(g, p)) if (d.f === f) { const k = `${s.key}.${f || ""}`; put(kitMesh(cashKit(), mats), d.x, d.z, d.i ? `${k}caisse${d.i + 1}` : undefined); if (!has(g, `${k}caissier${d.i ? d.i + 1 : ""}`)) spot(o, d.serve[0], d.serve[1], 0.85, "#2f8f83"); }
    for (const id in DECOR) if (has(g, id) && PAD[id].place === p && DECOR[id].f.includes(f)) put(kitMesh(decorKit(id), mats), DECOR[id].box.x, DECOR[id].box.z, id);
    if (f) return settleIn(o);
    put(kitMesh(plantKit(), mats), s.coins.x - 1.3, s.cash.z + 2);
    if (has(g, `${s.key}.fontaine`)) put(kitMesh(fountainKit(), mats), s.fountain.x, s.fountain.z, `${s.key}.fontaine`), BENCHES.forEach((b) => put(kitMesh(benchKit(), mats), b.x, b.z, `${s.key}.fontaine`));
    spot(o, s.coins.x, s.coins.z, 1.05, "#e8a013");
    return settleIn(o);
  }
  /** La terrasse du café, en plein air au bout du 2e étage. */
  function terrace(o: THREE.Group) {
    const s = SITES.animalerie, x1 = roomEdge(g, "animalerie"), w = x1 - CAFE.x, floor = planks(["#b9804c", "#c58d58", "#ad7443"]), add = (k: Parameters<typeof kitMesh>[0], x = 0, z = 0) => { const m = kitMesh(k, mats); m.position.set(x, 0, z); solid.add(m); return m; };
    floor.repeat.set(w / 4.2, 4); o.add(own(flat(w, s.s - s.n, CAFE.x + w / 2, (s.n + s.s) / 2, 0.004, note(mat(0xffffff, floor), { relief: [6, 0.6, 0.9], key: "bois-terrasse", under: 2 }))));
    add(terraceKit(CAFE.x + 0.2, s.n, x1, s.n)); add(terraceKit(x1, s.n, x1, s.s)); add(terraceKit(CAFE.x + 0.2, s.s, x1, s.s, false));
    for (const b of GLASS.slice(0, 2)) add(paneKit(b.w, b.d), b.x, b.z);
    const tree = add(catTreeKit(), GLASS[2].x, GLASS[2].z); ground(tree);
    for (const [x, a] of [[18.9, 3], [22, 2.4], [24.8, 2.2]]) hang(planterKit(a, 0xa8553d), x, 0, s.s - 0.35, 0);
    if (!has(g, "cafe")) for (const x of [19.5, 24.5]) rug(o, x, 3, 3.6, 5, "#c0603a");
  }
  /** L'étage qu'on montre : celui du joueur dans son bâtiment, le rez-de-chaussée ailleurs. En escalier, on reste en bas pour voir monter. */
  const level = (a: Agent) => (a.ride?.k === "stairs" ? 0 : a.f);
  let inside: Place | null = null, shown = 0;
  const seen = (p: Place | null, f: number) => (p && p === inside ? f === shown : f === 0);
  const yOf = (a: Agent) => (a.ride?.k === "stairs" ? (a.ride.from[2] + (a.ride.to[2] - a.ride.from[2]) * Math.min(1, a.ride.t / a.ride.long)) * H : a.f * H);

  /* --- zones à débloquer --- */
  const pads = new Map<string, { m: THREE.Mesh; cv: HTMLCanvasElement; map: THREE.CanvasTexture; key: string }>();
  function drawPads() {
    const open = openPads(g).filter((o) => seen(o.kind === "place" ? null : o.place, o.f));
    for (const [id, p] of pads) if (!open.some((o) => o.id === id)) { scene.remove(p.m); p.map.dispose(); p.m.geometry.dispose(); pads.delete(id); }
    for (const o of open) {
      let p = pads.get(o.id);
      if (!p) { const cv = document.createElement("canvas"); cv.width = cv.height = 256; const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const m = flat(2.3, 2.3, o.x, o.z, o.f * H + 0.02, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.receiveShadow = false; m.rotation.z = YAW; add(m); pads.set(o.id, (p = { m, cv, map, key: "" })); }
      const cost = padCost(g, o), done = (g.paid[o.id] ?? 0) / cost, rich = g.money >= cost * (1 - done), key = `${Math.round(done * 100)}/${rich}/${cost}`;
      if (key !== p.key) { p.key = key; paintPad(p.cv.getContext("2d")!, o, done, rich, cost); p.map.needsUpdate = true; }
    }
  }
  function paintPad(c: CanvasRenderingContext2D, o: Pad, done: number, rich: boolean, cost: number) {
    c.clearRect(0, 0, 256, 256); c.save(); c.beginPath(); c.roundRect(10, 10, 236, 236, 44); c.fillStyle = "#24406be0"; c.fill(); c.clip(); c.fillStyle = "#3fbf74"; c.fillRect(0, 256 * (1 - done), 256, 256); c.restore();
    c.beginPath(); c.roundRect(10, 10, 236, 236, 44); c.lineWidth = 9; c.setLineDash([26, 14]); c.strokeStyle = rich ? "#ffd93b" : "#ffffffaa"; c.stroke(); c.setLineDash([]);
    c.drawImage(pics[iconOf(o)], 60, 34, 136, 136); write(c, o.name[L], 128, 38, 32, "#fff", 210); pill(c, 48, 172, 160, 56, 28, "#0b1a38cc"); c.beginPath(); c.arc(78, 200, 17, 0, 7); c.fillStyle = "#ffd23b"; c.fill(); c.lineWidth = 5; c.strokeStyle = "#d18e10"; c.stroke(); write(c, short(Math.ceil(cost * (1 - done)), en), 146, 202, 40, rich ? "#ffe45e" : "#fff", 104);
  }

  /* --- animaux et sacs : un seul dessin par sorte --- */
  /** Montre les `n` premiers exemplaires, et n'envoie qu'eux à la carte graphique. */
  const show = (m: THREE.InstancedMesh, n: number) => { m.count = n; m.visible = n > 0; if (n) for (const a of [m.instanceMatrix, m.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };
  /** Trois listes de places à tour de rôle : on n'écrit jamais dans celle que la carte graphique est en train de lire (sinon elle attend, et l'image saccade). */
  const rings: { m: THREE.InstancedMesh; list: [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute | null][] }[] = []; let turnOf = 0;
  const lively = <T extends THREE.InstancedMesh>(m: T) => {
    rings.push({ m, list: [0, 1, 2].map((k) => (k ? [m.instanceMatrix.clone() as THREE.InstancedBufferAttribute, (m.instanceColor?.clone() ?? null) as THREE.InstancedBufferAttribute | null] : [m.instanceMatrix, m.instanceColor])) });
    for (const [a, b] of rings[rings.length - 1].list) { a.setUsage(THREE.DynamicDrawUsage); b?.setUsage(THREE.DynamicDrawUsage); } return m;
  };
  const rotate = () => { turnOf = (turnOf + 1) % 3; for (const { m, list } of rings) [m.instanceMatrix, m.instanceColor] = list[turnOf]; };
  const herd = Object.fromEntries(ITEMS.map((i) => { const m = new THREE.InstancedMesh(itemGeometry(i), mats.body, MAX); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.layers.set(1); add(lively(m)); return [i, m]; })) as Record<Item, THREE.InstancedMesh>;
  const water = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 14, 10), new THREE.MeshStandardMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.35, roughness: 0.1, envMap: (mats.gloss as THREE.MeshStandardMaterial).envMap, depthWrite: false }), MAX); water.frustumCulled = false; lively(water).layers.set(1); scene.add(water);
  const pile = new THREE.InstancedMesh(tube(0.24, 0.24, 0.09, 0xffc928, 0, 0.045, 0, 0, 0, 16), mats.gloss, 270); pile.frustumCulled = false; lively(pile).castShadow = true; add(pile);
  const mess = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 5).scale(0.34, 0.03, 0.26), new THREE.MeshLambertMaterial({ color: 0x8a6a48 }), 60); mess.frustumCulled = false; lively(mess).layers.set(1); add(mess);
  const under = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blot, 240); under.frustumCulled = false; under.renderOrder = -1; lively(under).layers.set(1); scene.add(under);
  const count = {} as Record<Item, number>; let bags = 0, dots = 0;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), MUD = new THREE.Color(0x6b4a2c);
  function place(i: Item, x: number, y: number, z: number, h: number, size: number, coat: number, roll = 0, bag = false, dirt = 0) {
    if (count[i] >= MAX) return;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, h, roll)), S.setScalar(size)); herd[i].setMatrixAt(count[i], M); C.setHex(coatOf(i, coat)); if (dirt > 0) C.lerp(MUD, dirt * 0.75); herd[i].setColorAt(count[i]++, C);
    if (bag && bags < MAX) { M.compose(P.set(x, y + 0.38 * size, z), Q.identity(), S.setScalar(size)); water.setMatrixAt(bags++, M); }
  }
  /** ombre de contact ronde, au ras du sol */
  const dot = (x: number, y: number, z: number, size: number) => { if (dots < 240) { M.compose(P.set(x, y + 0.026, z), Q.identity(), S.setScalar(size)); under.setMatrixAt(dots++, M); } };
  const TALL: Record<string, number> = { lapin: 0.44, cochon: 0.36, poisson: 0.44, oiseau: 0.5, chat: 0.5, chien: 0.52 }, isFish = (i: Item) => SLOT[i]?.family === "poisson";
  /** ce que quelqu'un porte : une pile devant lui, qui penche un peu quand il court */
  function stack(a: Agent, d: Doll, now: number) {
    let y = 0.82 + d.group.position.y; const n = a.carry.length, h = d.group.rotation.y; let lead = 0;
    a.carry.forEach((i, k) => {
      // chiens et chats de l'élevage : ils trottent à côté, chacun son tour
      if (SLOT[i]?.kind === "yard") { const side = lead % 2 ? -0.68 : 0.68, back = 0.15 + Math.floor(lead / 2) * 0.8; lead++; dot(a.x + Math.cos(h) * side - Math.sin(h) * back, d.group.position.y, a.z - Math.sin(h) * side - Math.cos(h) * back, 1.05); place(i, a.x + Math.cos(h) * side - Math.sin(h) * back, d.group.position.y + (a.moving ? Math.abs(Math.sin(now / 110 + k)) * 0.09 : 0), a.z - Math.sin(h) * side - Math.cos(h) * back, h, 0.9, k + n); return; }
      const lean = a.moving ? Math.sin(now / 130 + k * 0.4) * 0.012 * k : 0, f = 0.48 - (a.moving ? k * 0.02 : 0); place(i, a.x + Math.sin(h) * f + Math.cos(a.h) * lean, y, a.z + Math.cos(h) * f, h, 0.62, k + n, lean, isFish(i)); y += TALL[SLOT[i]?.family] ?? 0.42;
    });
  }

  /** Un client installé à sa place, au salon ou au café. */
  const seated = (c: { at: string; seat: number; x: number; z: number; f: number; moving: boolean; ride: unknown }) => { const s = SLOT[c.at]; if (c.ride || c.moving || c.f !== s.f) return false; const [x, z] = seatOf(s, c.seat); return Math.hypot(c.x - x, c.z - z) < 0.3; };
  /** Les animaux qui vivent dans les grandes décorations et sur la terrasse. */
  function alive(T: number) {
    const on = (id: string, p: Place, f: number) => has(g, id) && seen(p, f), at = (id: string) => DECOR[id].box;
    if (on("a.1voliere", "animalerie", 1)) { const { x, z } = at("a.1voliere"); for (let i = 0; i < 9; i++) { const kind = ["canari", "perruche", "perroquet"][i % 3]; if (i < 4) { place(kind, x + [-2.7, -1.7, 2, 2.9][i], H + (i < 2 ? 1.28 : 1.43), z + (i < 2 ? 0.9 : 0.8), Math.sin(T * 0.6 + i * 2) * 0.6, 0.66, i); continue; } const a = T * (0.5 + i * 0.03) + i * 1.3; place(kind, x + Math.sin(a) * 5, H + 1.6 + Math.sin(a * 2.3 + i) * 0.4, z + Math.cos(a) * 1.2, Math.atan2(Math.cos(a) * 5, -Math.sin(a) * 1.2), 0.62, i, Math.sin(T * 14 + i) * 0.22); } }
    if (on("a.2aquarium", "animalerie", 2)) { const { x, z } = at("a.2aquarium"); for (let i = 0; i < 12; i++) { const a = T * (0.22 + (i % 4) * 0.05) + i * 1.9; place(["rouge", "clown", "combattant", "chirurgien"][i % 4], x + Math.sin(a) * 3.1, 2 * H + 0.75 + (i % 3) * 0.3 + Math.sin(a * 2) * 0.08, z + Math.cos(a) * 0.9, Math.atan2(Math.cos(a) * 3.1, -Math.sin(a) * 0.9), 0.85, i); } }
    if (on("cafe", "animalerie", 2)) {
      const y = 2 * H, t = GLASS[2]; place("persan", t.x + 0.33, y + 2.08, t.z - 0.3, -0.6 + Math.sin(T * 0.4) * 0.3, 0.75, 0); place("tigre", t.x - 0.35, y + 1.18, t.z - 0.25, 0.5 + Math.sin(T * 0.3) * 0.3, 0.72, 1);
      // trois chats se promènent entre les tables et font des pauses
      for (let i = 0; i < 3; i++) { const a = T * 0.16 + i * 2.1 + Math.sin(T * 0.32 + i) * 0.5, x = 22 + Math.sin(a * 2) * 0.55, z = 2.9 + Math.cos(a) * 4.7, h = Math.atan2(Math.cos(a * 2) * 1.1, -Math.sin(a) * 4.7) + (0.16 + Math.cos(T * 0.32 + i) * 0.16 < 0 ? Math.PI : 0); dot(x, y, z, 0.85); place(["siamois", "tigre", "persan"][i], x, y + Math.abs(Math.sin(T * 6 + i)) * 0.03, z, h, 0.8, i); }
    }
    if (on("e.agilite", "elevage", 0)) { const { x, z } = at("e.agilite"); for (let i = 0; i < 2; i++) { const a = -T * 0.75 + i * Math.PI, px = Math.sin(a) * 4.3, pz = Math.cos(a) * 0.72, jump = pz > 0.2 ? Math.max(0, ...[-4, -2, 0.2].map((q) => 0.55 * (1 - ((px - q) / 0.75) ** 2))) : px > 1.6 && px < 4.3 ? 0.85 * (1 - Math.abs(px - 2.97) / 1.37) : 0; dot(x + px, 0.04, z + pz, 1); place(i ? "corgi" : "dalmatien", x + px, 0.07 + Math.max(0, jump) + Math.abs(Math.sin(T * 9 + i)) * 0.05, z + pz, Math.atan2(-Math.cos(a) * 4.3, Math.sin(a) * 0.72), 0.8, 0); } }
  }

  /* --- personnages --- */
  const me = doll(STAFF_LOOK.me, mats), crew = new Map<string, Doll>(), folk = new Map<number, Doll>(); add(me.group);
  const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
  function pose(d: Doll, a: Agent, dt: number, speed: number) {
    d.group.position.set(a.x, yOf(a), a.z); d.group.rotation.y = turn(d.group.rotation.y, a.h, dt * 14); d.phase += dt * speed * 2.6; if (d.group.visible) dot(a.x, d.group.position.y, a.z, 1.25);
    const w = a.moving ? Math.sin(d.phase) * 0.75 : 0; d.legs[0].rotation.x = w; d.legs[1].rotation.x = -w; d.body.position.y = a.moving ? Math.abs(Math.cos(d.phase)) * 0.06 : 0;
    const hold = a.carry.some((i) => SLOT[i]?.kind !== "yard") ? -1.25 : 0; d.arms.forEach((m, i) => { m.rotation.x = hold || (i ? w : -w); m.rotation.z = (i ? 1 : -1) * (hold ? -0.15 : 0.16); });
  }

  /* --- bulles des clients, textes qui montent, flèche d'aide --- */
  const cache = new Map<string, THREE.CanvasTexture>(), bubbles = new Map<number, THREE.Sprite>();
  const bubble = (want: string[]) => {
    const list = SLOTS.map(({ id: s }) => [s, want.filter((w) => w === s).length] as const).filter((x) => x[1]), key = list.flat().join();
    if (!cache.has(key)) { const w = list.length * 118 + 16; const t = board(w, 150, (c) => { pill(c, 5, 5, w - 10, 116, 40, "#fff", "#24406b"); c.beginPath(); c.moveTo(w / 2 - 14, 121); c.lineTo(w / 2, 146); c.lineTo(w / 2 + 14, 121); c.fillStyle = "#fff"; c.fill(); list.forEach(([s, n], i) => { c.drawImage(pics[s], 8 + i * 118, 10, 100, 100); if (n > 1) { c.beginPath(); c.arc(98 + i * 118, 90, 22, 0, 7); c.fillStyle = "#e8604c"; c.fill(); write(c, String(n), 98 + i * 118, 92, 32, "#fff"); } }); }); t.userData = { w }; cache.set(key, t); }
    return cache.get(key)!;
  };
  const labels: { s: THREE.Sprite; t: number }[] = [];
  function label(text: string, x: number, y: number, z: number, color = "#ffe45e") {
    if (labels.length > 14) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, map: board(256, 80, (c) => { c.font = '900 58px "Baloo 2", system-ui, sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 12; c.lineJoin = "round"; c.strokeStyle = "#3b2500"; c.strokeText(text, 128, 42, 240); c.fillStyle = color; c.fillText(text, 128, 42, 240); }) })); s.scale.set(1.9, 0.6, 1); s.position.set(x, y, z); s.renderOrder = 9; ui.add(s); labels.push({ s, t: 0 });
  }
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), new THREE.MeshLambertMaterial(), 70); bits.frustumCulled = false; bits.layers.set(1); add(bits);
  const confetti = Array.from({ length: 70 }, () => ({ x: 0, floor: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, life: 0 })); let next = 0;
  const burst = (x: number, z: number, n: number, gold = false, y = 0) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 2.6; Object.assign(confetti[next], { x, y: y + 0.8, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 3 + Math.random() * 3.5, life: 1.3, floor: y }); bits.setColorAt(next, C.setHex(gold ? 0xffc928 : [0xff5a5f, 0xffd23b, 0x3fbf74, 0x42a5f5, 0xab47bc][i % 5])); next = (next + 1) % 70; } if (bits.instanceColor) bits.instanceColor.needsUpdate = true; };
  const arrow = kitMesh({ matte: [], glass: [], gloss: [tube(0.16, 0.16, 0.5, 0xff5a3c, 0, 0.75, 0, 0, 0, 12), tube(0.42, 0.01, 0.5, 0xff5a3c, 0, 0.27, 0, 0, 0, 16)] }, mats); arrow.traverse((x) => x.layers.set(1)); add(arrow);
  const guide = kitMesh({ matte: [], glass: [], gloss: [tube(0.02, 0.2, 0.46, 0xff5a3c, 0, 0.06, 0, Math.PI / 2, 0, 3)] }, mats); guide.traverse((x) => x.layers.set(1)); add(guide);

  // cercle qui se remplit aux pieds du joueur quand il repose ce qu'il porte
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.98, 48), new THREE.MeshBasicMaterial({ color: 0xff7a2f, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.layers.set(1); scene.add(ring);

  /* --- dans l'air : poussière dorée, feuilles, gouttes, gaz des voitures --- */
  const air = createParticles(common.uGrain, SUN, touch ? 240 : 460); air.mesh.layers.set(1); air.uniforms.uFog.value.setHex(0xe2ecee); air.uniforms.uNear.value = 200; scene.add(air.mesh);
  const puff = (p: Puff) => air.add(p), chance = (n: number, dt: number) => { const k = n * dt; return Math.floor(k) + (Math.random() < k % 1 ? 1 : 0); };
  const LEAF = [0x7cc058, 0xf4a9c4, 0xe0b04a], spouts: Partial<Record<Place, string>> = { animalerie: "a.fontaine", elevage: "e.fontaine" };
  function breathe(dt: number) {
    const outside = !inside || inside === "elevage", y0 = shown * H, me = g.me;
    if (outside) for (let i = chance(3, dt); i > 0; i--) puff({ x: eye.x + (Math.random() - 0.6) * 22, z: eye.z + (Math.random() - 0.5) * 18, y: 3 + Math.random() * 3, vx: 0.7, vz: -0.3, vy: -0.75, color: LEAF[Math.floor(Math.random() * 3)], look: "leaf", size: 0.2, life: 7, floor: 0.04 });
    for (let i = chance(outside ? 5 : 9, dt); i > 0; i--) puff({ x: eye.x + (Math.random() - 0.5) * 18, z: eye.z + (Math.random() - 0.5) * 13, y: y0 + 0.4 + Math.random() * 2.6, vx: 0.12, vy: 0.08, vz: (Math.random() - 0.5) * 0.2, color: 0xffedc0, look: "drop", size: 0.055, life: 5, a: 0.55 });
    // la poussière des pas, sur le sable et le trottoir
    if (outside && me.moving && !me.ride) for (let i = chance(7, dt); i > 0; i--) puff({ x: me.x - Math.sin(me.h) * 0.2 + (Math.random() - 0.5) * 0.3, z: me.z - Math.cos(me.h) * 0.2, y: 0.08, vy: 0.35, color: inside ? 0xd9bd8a : 0xcfc4ae, look: "cloud", size: 0.22, grow: 0.7, life: 0.7, a: 0.3 });
    for (const v of traffic) { const { x, z } = v.rig.group.position, h = v.rig.group.rotation.y; if (v.now > 0.5 && Math.hypot(x - eye.x, z - eye.z) < 24) for (let i = chance(6, dt); i > 0; i--) puff({ x: x - Math.sin(h) * 2.4, z: z - Math.cos(h) * 2.4, y: 0.3, vy: 0.4, color: 0xc4c2bd, look: "cloud", size: 0.3, grow: 0.8, life: 0.9, a: 0.22 }); }
    for (const p of myPlaces(g)) { const id = spouts[p], at = SITES[p].fountain; if (!id || !has(g, id) || !seen(p, 0) || Math.hypot(at.x - eye.x, at.z - eye.z) > 16) continue; for (let i = chance(46, dt); i > 0; i--) { const a = Math.random() * 6.3, v = 0.55 + Math.random() * 0.4; puff({ x: at.x, z: at.z, y: 1.5, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 2.3 + Math.random() * 0.5, pull: 7, color: 0xd9f4ff, look: "drop", size: 0.085, life: 1.2, floor: 0.44, a: 0.85 }); } }
    air.update(dt, canvas.height, camera.fov);
  }

  const eye = new THREE.Vector3(g.me.x, g.me.f * H, g.me.z);
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, l = LEVELS[rank]; ratio = Math.min(window.devicePixelRatio || 1, l.ratio * (touch ? 1.3 : 1));
    gl.setPixelRatio(ratio); gl.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); post.setup(l, Math.round(w * ratio), Math.round(h * ratio));
  };
  /** Passe au niveau d'image `rank` : matières, lumière, ombres, effets, finesse. */
  function apply() {
    const l = LEVELS[rank], on = l.shadow > 0; plain = l.plain; air.keep = l.keep; slow = frames = 0; looks.dress(scene, plain); scene.traverse((o) => { if (o.userData.beam) o.visible = !plain; });
    sun.intensity = plain ? 2.75 : 3.5; hemi.intensity = plain ? 1.3 : 0.5; scene.environmentIntensity = 0.62; scene.environment = plain ? null : sky.env;
    if (gl.shadowMap.enabled !== on) { gl.shadowMap.enabled = sun.castShadow = on; scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && "needsUpdate" in m) m.needsUpdate = true; }); }
    if (on && sun.shadow.mapSize.x !== l.shadow) sun.shadow.mapSize.setScalar(l.shadow);
    resize();
  }
  const side = new THREE.Vector3(1, 0, 0).cross(SUN).normalize(), over = new THREE.Vector3().crossVectors(SUN, side), aim = new THREE.Vector3(), pool: Pool = { at: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), r: 1e3 };
  let fade = 0, mist = 1, flat0 = 0, odd = false;
  let last = 0, frames = 0, helpAt = 0, help: ReturnType<typeof hint> = null;
  apply(); const watch = new ResizeObserver(resize); watch.observe(canvas);

  return {
    icons: pics,
    cost: () => `${gl.info.render.calls} dessins, ${gl.info.render.triangles} triangles, niveau ${rank}, finesse ${ratio.toFixed(2)}`,
    quality(q: Quality) { quality = q; const r = first(q); if (r !== rank) { rank = r; apply(); } },
    zoom(k: number) { zoom = Math.max(0.7, Math.min(1.5, zoom * k)); },
    help: () => help,
    draw(now: number, still = false) {
      const raw = (now - last) / 1000 || 0.016, dt = Math.min(0.1, raw); last = now;
      // appareil lent : on baisse l'image d'un niveau, et l'affichage simple ne vient que si ça rame vraiment
      if (++frames > 40 && raw < 0.5 && quality === "auto") { slow = Math.max(0, slow + (raw > (rank < 3 ? 0.026 : 0.036) ? 1 : -0.6)); if (slow > 45 && rank < LEVELS.length - 1) { rank++; apply(); } }
      gl.info.reset(); common.uNow.value = now / 1000;
      if (g.built.length !== built) rebuild();
      inside = placeAt(g, g.me.x, g.me.z); shown = level(g.me);
      for (const [p, list] of rooms) list.forEach((o, f) => { o.visible = seen(p, f); });
      for (const e of g.events) {
        const fy = (e.f ?? 0) * H; if (e.f !== undefined && e.f !== shown) continue; if (e.k === "sale") burst(e.x, e.z - 0.6, 5, true); else if (e.k === "coin") { label("+" + short(e.v!, en), g.me.x, 2.4 + g.me.f * H, g.me.z); burst(e.x, e.z, 12, true); } else if (e.k === "clean") { label("+" + e.v, e.x, 1.4, e.z, "#9be7ff"); burst(e.x, e.z, 5); } else if (e.k === "build") burst(e.x, e.z, 40, false, fy); else if (e.k === "drop" && e.f !== undefined) burst(e.x, e.z, 14, false, fy + 0.6);
      }
      g.events.length = 0;
      for (const k of [...grow]) { k.t += dt * 1.8; const p = Math.min(1, k.t); k.o.scale.setScalar(Math.max(0.01, 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2)); if (p >= 1) grow.splice(grow.indexOf(k), 1); }
      drawPads();
      rotate(); for (const i of ITEMS) count[i] = 0; bags = dots = 0;
      const T = now / 1000;
      for (const { id: s, kind, x, z: z0, f, place: site, family } of mySlots(g)) {
        if (!seen(site, f) || Math.abs(x - eye.x) > 34) continue;
        const p = g.pens[s], y = f * H;
        if (kind === "care") {
          const slot = SLOT[s];
          for (let i = 0; i < Math.ceil(p.food / 4); i++) place("savon", x + slot.w / 2 - 0.3, y + 0.75, TABLE.z - 0.3 + i * 0.3, i, 0.75, 0);
          for (const c of g.shops.salon!.clients) {
          if (c.at !== s || !seated(c)) continue;
          const px = petX(slot, c.seat), top = topOf(s), k = c.busy / slot.time, wash = s === "bain" || s === "spa";
          place(c.pet, px, y + top + (k ? Math.abs(Math.sin(T * 9)) * 0.03 : 0), TABLE.z, Math.PI * 0.15 + Math.sin(T * 1.3) * 0.2, 0.95, c.id, 0, false, 1 - (c.clean + k) / (c.clean + c.want.length));
          if (k) for (let i = 0; i < (wash ? 11 : 4) && bags < MAX; i++) { const a = i * 2.4 + T, q = (T * 0.6 + i * 0.37) % 1; M.compose(P.set(px + Math.cos(a) * 0.55, y + top + 0.2 + q * 0.9, TABLE.z + Math.sin(a) * 0.4), Q.identity(), S.setScalar((wash ? 0.3 : 0.14) * (1 - q * 0.5))); water.setMatrixAt(bags++, M); }
          }
          continue;
        }
        const m = mounds.get(s); if (m) { m.visible = p.food >= 1; m.scale.set(1, 0.3 + p.food * 0.09, 1); }
        for (let i = 0; i < p.ready; i++) {
          if (kind === "cafe") { place(s, x - 1.6 + (i % 4) * 0.45, y + 0.95, PEN.z + 0.75 + Math.floor(i / 4) * 0.4, 0.5, 0.8, i); continue; }
          if (kind === "goods") { place(s, x - 1.4 + (i % 5) * 0.7, y + 0.24, PEN.z + 0.25 + Math.floor(i / 5) * 0.75, 0.2 * (i % 3) - 0.2, 0.85, i); continue; }
          if (family === "oiseau") { const top = i > 2; place(s, x - 1.1 + (i % 3) * 1.1 + Math.floor(i / 6) * 0.4, y + (top ? 1.38 : 0.78), PEN.z + (top ? -0.6 : 0.55), Math.sin(T * 0.7 + i * 2) * 0.5, s === "perroquet" ? 0.85 : 0.66, i, Math.sin(T * 2 + i) * 0.05); continue; }
          const wet = family === "poisson", hops = family === "lapin", v = wet ? 0.45 : family === "tortue" ? 0.07 : 0.2, a = T * v + i * 1.05, px = Math.sin(a) * 1.35 + Math.sin(i * 2.3) * 0.25, pz = Math.cos(a * 1.3 + i) * 0.6 + 0.35, dx = Math.cos(a) * 1.35, dz = -Math.sin(a * 1.3 + i) * 0.78, hop = wet ? 0.75 + Math.sin(a * 2 + i) * 0.2 : (family === "cochon" ? 0.34 : 0.13) + Math.abs(Math.sin(T * (hops ? 5 : 7) + i)) * (hops ? 0.13 : 0.03);
          if (!wet) dot(x + px, y + (family === "cochon" ? 0.35 : kind === "yard" ? 0.13 : 0.12), z0 + pz, 0.85); place(s, x + px, y + hop, z0 + pz, Math.atan2(dx, dz), kind === "yard" ? 0.95 : 0.8, i);
        }
        if (kind === "yard") continue;
        if (kind === "cafe") { for (let i = 0; i < g.shelf[s]; i++) place(s, x + (i % 2 ? 0.3 : -0.3), y + 0.82, CAFE.tables[i >> 1] + 0.42, i, 0.8, i); continue; }
        for (let i = 0; i < g.shelf[s]; i++) { const [a, b, c] = shelfSpot(i); place(s, x + a, y + b + (kind === "goods" ? 0 : Math.max(0, Math.sin(T * 3 + i * 1.7 + x)) * 0.03), SHELF.z + c, kind === "goods" ? 0 : Math.sin(T * 0.8 + i * 2.1) * 0.35, kind === "goods" ? 0.72 : 0.6, i, 0, isFish(s)); }
      }
      alive(T);
      pose(me, g.me, dt, 5.5); stack(g.me, me, now);
      if (g.me.ride?.k === "lift") { const k = g.me.ride.t / g.me.ride.long; me.group.position.z -= 1.6 * Math.min(1, 4 * Math.min(k, 1 - k)); }
      // on ne dessine que les gens proches, à l'étage montré
      const near = (a: Agent) => { const p = placeAt(g, a.x, a.z); return Math.hypot(a.x - eye.x, a.z - eye.z) < 32 && (a.ride ? a.ride.k === "stairs" && p === inside && shown === 0 : seen(p, a.f)); };
      for (const p of myPlaces(g)) g.shops[p]!.staff.forEach((s, i) => { const id = `${p}${i}`; let d = crew.get(id); if (!d) { d = doll(STAFF_LOOK[p === "salon" && s.kind === "soigneur" ? "toiletteur" : s.kind], mats); add(d.group); crew.set(id, d); } d.group.visible = near(s); if (!d.group.visible) return; pose(d, s, dt, 4); stack(s, d, now); if (!s.moving && (s.kind === "menage" || s.goal.startsWith("care"))) d.arms[1].rotation.x = -0.8 + Math.sin(now / 120) * 0.4; });
      const clients = myPlaces(g).flatMap((p) => g.shops[p]!.clients);
      for (const [id, d] of folk) if (!clients.some((c) => c.id === id)) { scene.remove(d.group); d.skin.skeleton.dispose(); folk.delete(id); const b = bubbles.get(id); if (b) { ui.remove(b); b.material.dispose(); bubbles.delete(id); } }
      for (const c of clients) {
        let d = folk.get(c.id); if (!d) { d = doll(lookOf(c.look % 24), mats); d.group.rotation.y = c.h; const k = 0.9 + (c.look % 5) * 0.035; d.group.scale.setScalar(k); add(d.group); folk.set(c.id, d); }
        d.group.visible = near(c); if (!d.group.visible) { const b = bubbles.get(c.id); if (b) b.visible = false; continue; }
        pose(d, c, dt, 3.2); stack(c, d, now);
        // assis à la terrasse, sa commande devant lui
        if (c.at && SLOT[c.at].kind === "cafe" && seated(c)) { for (const l of d.legs) l.rotation.x = -1.4; d.group.position.y += 0.05; if (c.busy) { const side = c.seat % 2 ? 1 : -1; place(c.at, SLOT[c.at].x + side * 0.55, c.f * H + 0.82, c.z, 0, 0.8, c.id); d.arms[1].rotation.x = -0.9 + Math.sin(T * 2 + c.id) * 0.35; } }
        // l'animal amené au salon trotte à côté de son maître, sauf quand il est sur la table
        if (c.pet && !(c.at && seated(c))) { const h = d.group.rotation.y; place(c.pet, c.x + Math.cos(h) * 0.62 - Math.sin(h) * 0.25, d.group.position.y + (c.moving ? Math.abs(Math.sin(now / 110 + c.id)) * 0.09 : 0), c.z - Math.sin(h) * 0.62 - Math.cos(h) * 0.25, h, 0.78, c.id, 0, false, c.state === "out" ? 0 : 1 - c.clean / (c.clean + c.want.length)); }
        let b = bubbles.get(c.id); const show = c.want.length > 0 && !!placeAt(g, c.x, c.z);
        if (show && !b) { b = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); b.renderOrder = 5; bubbles.set(c.id, b); ui.add(b); }
        if (b) { b.visible = show; if (show) { const t = bubble(c.want); if (b.material.map !== t) { b.material.map = t; b.material.needsUpdate = true; const w = (t.userData as { w: number }).w; b.scale.set(w * 0.0062, 0.93, 1); } b.position.set(c.x, d.group.position.y + 2.25 + (c.carry.length ? 0.2 : 0), c.z); } }
      }
      for (const i of ITEMS) show(herd[i], count[i]);
      show(under, dots); show(water, bags);
      let heap = 0, spots = 0;
      for (const p of myPlaces(g)) {
        const { coins, mess: dirt } = g.shops[p]!, at = SITES[p].coins; if (!seen(p, 0)) continue;
        for (let i = 0, n = coins ? Math.min(90, Math.ceil(Math.sqrt(coins) * 2)) : 0; i < n; i++) { M.compose(P.set(at.x - 0.55 + (i % 3) * 0.55, 0.02 + Math.floor(i / 9) * 0.1, at.z - 0.55 + (Math.floor(i / 3) % 3) * 0.55), Q.identity(), S.setScalar(1)); pile.setMatrixAt(heap++, M); }
        for (const m of dirt) for (let k = 0; k < 3; k++) { M.compose(P.set(m.x + (k - 1) * 0.3, 0.02, m.z + (k % 2) * 0.22), Q.identity(), S.setScalar((1 - m.t) * (k === 1 ? 1 : 0.6))); mess.setMatrixAt(spots++, M); }
      }
      show(pile, heap); show(mess, spots);
      bits.visible = confetti.some((b) => b.life > 0);
      if (bits.visible) confetti.forEach((b, i) => { b.life -= dt; b.vy -= dt * 9; b.x += b.vx * dt; b.y = Math.max(b.floor + 0.05, b.y + b.vy * dt); b.z += b.vz * dt; M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(T * 6 + i, T * 4, i)), S.setScalar(b.life > 0 ? Math.min(1, b.life * 2) : 0)); bits.setMatrixAt(i, M); }); if (bits.visible) bits.instanceMatrix.needsUpdate = true;
      for (const l of [...labels]) { l.t += dt; l.s.position.y += dt * 1.1; l.s.material.opacity = Math.min(1, 2.4 - l.t * 2); if (l.t > 1.2) { ui.remove(l.s); l.s.material.map?.dispose(); l.s.material.dispose(); labels.splice(labels.indexOf(l), 1); } }
      // les voitures s'arrêtent quand quelqu'un traverse
      const walks = (q: { x: number; z: number }) => (q.x === STREET.crossing ? g.me.z > 17 && g.me.z < 28 && Math.abs(g.me.x - q.x) < 3 : g.me.x > 30 && g.me.x < 40 && Math.abs(g.me.z - q.z) < 3);
      for (const v of traffic) {
        const stop = v.stops.some((q) => walks(q) && q.d - v.at > 1 && q.d - v.at < 9); v.now += ((stop ? 0 : v.v) - v.now) * Math.min(1, dt * (stop ? 5 : 2)); if (stop && v.stops.some((q) => walks(q) && q.d - v.at > 1 && q.d - v.at < 2.4)) v.now = 0;
        v.at = (v.at + v.now * dt) % v.long; const k = v.at / v.long, to = v.way.getTangentAt(k); v.way.getPointAt(k, v.rig.group.position); v.rig.group.rotation.y = Math.atan2(to.x, to.z); for (const w of v.rig.wheels) w.mesh.rotation.x += (v.now * dt) / w.r;
      }
      // aide : une flèche au-dessus de la prochaine chose à faire, une autre aux pieds du joueur
      if (T > helpAt) { helpAt = T + 0.3; help = hint(g); }
      ring.visible = g.back.t > 0.3; if (ring.visible) { ring.position.set(g.me.x, g.me.f * H + 0.05, g.me.z); ring.geometry.setDrawRange(0, 6 * Math.ceil((48 * g.back.t) / BACK)); }
      const far = help ? Math.hypot(help.x - g.me.x, help.z - g.me.z) : 0;
      arrow.visible = !!help && far > 0.05; guide.visible = far > 2.2;
      if (help) { const y0 = shown * H; arrow.position.set(help.x, y0 + 2.3 + Math.sin(T * 5) * 0.2, help.z); arrow.rotation.y = T * 2; const h = Math.atan2(help.x - g.me.x, help.z - g.me.z); guide.position.set(g.me.x + Math.sin(h) * 1.05, y0 + 0.06, g.me.z + Math.cos(h) * 1.05); guide.rotation.y = h; }
      // caméra : plus haute quand l'écran est étroit
      eye.x += (g.me.x - eye.x) * Math.min(1, dt * 5); eye.z += (g.me.z - eye.z) * Math.min(1, dt * 5); eye.y += (yOf(g.me) - eye.y) * Math.min(1, dt * 7); if (still) eye.set(g.me.x, yOf(g.me), g.me.z);
      const dist = Math.max(27, 17 / Math.max(0.42, camera.aspect)) * zoom, pitch = 0.86, lift = Math.cos(pitch) * dist;
      const ahead = 1.6; camera.position.set(eye.x + Math.sin(YAW) * lift, eye.y + Math.sin(pitch) * dist, eye.z - ahead + Math.cos(YAW) * lift); camera.lookAt(eye.x, eye.y + 0.6, eye.z - ahead); // un peu vers le fond : les enclos
      breathe(dt);
      // en Auto, les ombres et les reflets sont refaits une image sur deux, à tour de rôle
      odd = !odd; gl.shadowMap.autoUpdate = rank === 0; gl.shadowMap.needsUpdate = !odd || frames < 3;
      // l'ombre suit le joueur, calée sur sa grille pour ne pas trembler
      aim.copy(eye); const cell = 38 / sun.shadow.mapSize.x, u = aim.dot(side), v = aim.dot(over); aim.addScaledVector(side, Math.round(u / cell) * cell - u).addScaledVector(over, Math.round(v / cell) * cell - v);
      sun.target.position.copy(aim); sun.position.copy(aim).addScaledVector(SUN, 22);
      // sols cirés : le reflet s'installe en douceur quand on entre, et s'efface en changeant d'étage
      const h = SITES.elevage.house!, indoor = inside === "elevage" ? Math.abs(g.me.x - h.x) < h.w / 2 + 5 && g.me.z < h.z + h.d / 2 + 4 : !!inside;
      if (!indoor || flat0 !== shown) { fade -= dt * 4; if (fade <= 0) { fade = 0; flat0 = shown; } } else fade = Math.min(1, fade + dt * 3);
      pool.at.set(eye.x, flat0 * H + (inside === "elevage" ? 0.012 : 0), eye.z);
      mist += ((inside && inside !== "elevage" ? 0.55 : 1) - mist) * Math.min(1, dt * 2.5); post.tone(GRADES[inside ?? "rue"], still ? 1 : Math.min(1, dt * 2.5));
      const sharp = [me.group]; for (const d of [...crew.values(), ...folk.values()]) if (sharp.length < 6 && d.group.visible && Math.hypot(d.group.position.x - eye.x, d.group.position.z - eye.z) < 6) sharp.push(d.group);
      post.render(scene, camera, { karts: sharp, pool, fade, shut: calm ? 0 : Math.min(0.4, 1 / 150 / dt), mist, floor: shown * H, hold: rank > 0 && !odd });
      gl.autoClear = false; gl.setRenderTarget(null); gl.render(ui, camera); gl.autoClear = true;
    },
    dispose() { watch.disconnect(); toss(scene); toss(ui); air.dispose(); post.dispose(); looks.dispose(); sky.dispose(); ray.dispose(); common.uGrain.value?.dispose(); sun.shadow.map?.depthTexture?.dispose(); sun.shadow.dispose(); for (const t of cache.values()) t.dispose(); gl.dispose(); },
  };
}
