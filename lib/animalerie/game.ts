/**
 * Ma petite animalerie : les règles, sans affichage (testable). On marche, on porte, on sert, on agrandit.
 * Animalerie et élevage : nourriture (réserve) → enclos → petits → vitrines → clients → caisse → pièces → nouvelles zones et employés.
 * Rayons : les cartons arrivent seuls, on les range. Salon : on remplit la table de shampoing et on soigne l'animal du client.
 * Les lieux, les étages, les variétés et les prix sont dans world.ts.
 */
import { FAME, FEEDS, GUESTS, LATER, OPENING, PAD, PADS, PEN, PLACES, SHELF, SITES, SLOT, SLOTS, STREET, TABLE, type Box, type Pad, type Place, type Slot } from "./world.ts";
export * from "./world.ts";

export type Up = "speed" | "cap" | "pen" | "staff" | "price";
export const UPS: Record<Up, { base: number; name: [string, string]; icon: string; what: [string, string] }> = {
  speed: { base: 50, icon: "👟", name: ["Baskets", "Trainers"], what: ["Tu marches plus vite", "You walk faster"] },
  cap: { base: 70, icon: "🎒", name: ["Gros bras", "Strong arms"], what: ["Tu portes un objet de plus", "You carry one more thing"] },
  pen: { base: 150, icon: "🥕", name: ["Bons soins", "Good care"], what: ["Les petits arrivent plus vite", "Babies arrive faster"] },
  price: { base: 180, icon: "🏷️", name: ["Belle vitrine", "Nice display"], what: ["Chaque animal rapporte plus", "Each animal earns more"] },
  staff: { base: 250, icon: "⚡", name: ["Formation", "Training"], what: ["Les employés vont plus vite et portent plus", "Staff are faster and carry more"] },
};
export const UP_MAX = 6;
export const upCost = (u: Up, level: number) => Math.round((UPS[u].base * 2.3 ** level) / 5) * 5;

/** Ce qu'on porte : l'identifiant d'une variété ou d'un article, « food » (croquettes) ou « savon ». */
export type Item = string;
/** Montée ou descente en cours, d'un point à un autre. */
export type Ride = { k: "stairs" | "lift"; t: number; long: number; from: [number, number, number]; to: [number, number, number] };
export type Agent = { x: number; z: number; /** étage */ f: number; h: number; moving: boolean; carry: Item[]; t: number; path: [number, number][]; to: string; ride: Ride | null };
export type Staff = Agent & { kind: "caissier" | "soigneur" | "menage"; goal: string; home: number };
export type Client = Agent & { id: number; look: number; want: string[]; state: "shop" | "queue" | "out"; wait: number; bill: number; /** animal amené au salon */ pet: string; /** soins reçus */ clean: number; /** table occupée */ at: string };
/** L'état d'un lieu ouvert ; `coins` : pièces posées près de la caisse. */
export type Shop = { coins: number; staff: Staff[]; clients: Client[]; queue: number[]; mess: { id: number; x: number; z: number; t: number }[]; spawn: number; pay: number };
/** Enclos, livraison ou table : `food` nourriture ou shampoing, `ready` prêts à prendre, `who` client installé à la table. */
export type Bay = { food: number; ready: number; t: number; who: number };
export type Game = {
  money: number; built: string[]; paid: Record<string, number>; up: Record<Up, number>;
  me: Agent; shops: Partial<Record<Place, Shop>>; pens: Record<string, Bay>; shelf: Record<string, number>;
  served: number; time: number; earned: number; /** gain par minute, lissé */ rate: number; count: number; seed: number;
  /** reposer ce qu'on porte : temps d'attente, lieu où l'on repose (on n'y reprend rien avant d'être parti), lieux à portée (vrai : arrivé en portant déjà) */ back: { t: number; lock: string; n: number; here: Record<string, boolean> };
  /** lieu que le joueur a demandé à rejoindre */ goto: Place | null;
  /** pour les sons et effets : vidé par l'affichage */ events: { k: "take" | "drop" | "coin" | "pay" | "build" | "clean" | "sale"; x: number; z: number; f?: number; v?: number }[];
};

const agent = (x: number, z: number, f = 0): Agent => ({ x, z, f, h: 0, moving: false, carry: [], t: 0, path: [], to: "", ride: null });
const bay = (s: Slot): Bay => ({ food: s.kind === "goods" ? 0 : 4, ready: s.kind === "care" ? 0 : 2, t: 0, who: 0 });
const NOBODY = (): Game => ({ money: 0, built: [], paid: {}, up: { speed: 0, cap: 0, pen: 0, staff: 0, price: 0 }, me: agent(0, 0), shops: {}, pens: {}, shelf: {}, served: 0, time: 0, earned: 0, rate: 0, count: 0, seed: 1, back: { t: 0, lock: "", n: 0, here: {} }, goto: null, events: [] });
export function newGame(seed = Math.floor(Math.random() * 1e9), start: Place = "animalerie"): Game {
  const g = { ...NOBODY(), seed };
  build(g, start); g.events = []; stand(g, start);
  return g;
}
/** Le joueur se retrouve derrière la caisse d'un lieu. */
const stand = (g: Game, p: Place) => { g.me = { ...agent(SITES[p].cash.x + 2, p === "salon" ? 39 : 4) }; };
const rnd = (g: Game) => (g.seed = (g.seed * 16807 + 11) % 2147483647) / 2147483647;
export const has = (g: Game, id: string) => g.built.includes(id);
const isPlace = (id: string): id is Place => (PLACES as readonly string[]).includes(id);
/** Lieux ouverts, dans l'ordre d'ouverture. */
export const myPlaces = (g: { built: string[] }) => g.built.filter(isPlace);
export const mySlots = (g: Game, p?: Place, f?: number) => SLOTS.filter((s) => (!p || s.place === p) && (f === undefined || s.f === f) && has(g, s.id));
const key = (p: Place, id: string) => `${SITES[p].key}.${id}`;
/** Étages ouverts d'un lieu, rez-de-chaussée compris. */
export const floors = (g: Game, p: Place) => 1 + (has(g, key(p, "etage1")) ? 1 : 0) + (has(g, key(p, "etage2")) ? 1 : 0);
export const hasLift = (g: Game, p: Place) => has(g, key(p, "ascenseur"));
export const roomEdge = (g: Game, p: Place) => SITES[p].edge[has(g, key(p, "agrandir")) ? 1 : 0];

/** Peut-on débloquer cette zone ? Un nouveau lieu demande un soigneur dans le dernier ouvert. */
function allowed(built: string[], p: Pad) {
  if (built.includes(p.id)) return false;
  if (p.kind === "place") { const mine = myPlaces({ built }); return built.includes(key(mine[mine.length - 1], "soigneur")); }
  return built.includes(p.place) && p.after.every((a) => built.includes(a));
}
const costIn = (built: string[], p: Pad) => { const mine = myPlaces({ built }); return p.kind === "place" ? OPENING[Math.max(1, mine.length)] : Math.round((p.cost * LATER[Math.max(0, mine.indexOf(p.place))]) / 10) * 10; };
export const padCost = (g: Game, p: Pad) => costIn(g.built, p);
export const openPads = (g: Game) => PADS.filter((p) => allowed(g.built, p));
export const myCap = (g: Game) => 3 + g.up.cap;
const staffCap = (g: Game) => 2 + g.up.staff;
export const mySpeed = (g: Game) => 4.8 + g.up.speed * 0.45;
const staffSpeed = (g: Game) => 3 + g.up.staff * 0.4;
export const priceOf = (g: Game, id: string) => Math.round(SLOT[id].price * (1 + g.up.price * 0.25) * FAME[myPlaces(g).length - 1]);

/* --- murs, meubles et chemins --- */

/** Le lieu ouvert où se trouve un point (null : dans la rue). */
export const placeAt = (g: Game, x: number, z: number): Place | null => myPlaces(g).find((p) => { const s = SITES[p]; return x > s.x0 && x < roomEdge(g, p) && z > s.n && z < s.s; }) ?? null;
export const penBox = (id: string): Box => ({ x: SLOT[id].x, z: PEN.z, w: PEN.w, d: PEN.d }), shelfBox = (id: string): Box => ({ x: SLOT[id].x, z: SHELF.z, w: SHELF.w, d: SHELF.d }), tableBox = (id: string): Box => ({ x: SLOT[id].x, z: TABLE.z, w: TABLE.w, d: TABLE.d });
/** Escalier (rez-de-chaussée ↔ 1er) et ascenseur (tous les étages) : meubles et points d'accès. */
export const stairs = (p: Place) => { const s = SITES[p], x = s.stairs!; return { box: { x, z: s.n + 3.2, w: 1.4, d: 3 } as Box, low: [x, s.n + 5.4] as const, high: [x, s.n + 1] as const }; };
export const lift = (p: Place) => { const s = SITES[p], x = s.lift!; return { box: { x, z: s.n + 1.2, w: 1.6, d: 1.7 } as Box, spot: [x, s.n + 3] as const }; };

type World = { n: number; lists: Box[][]; grids: Uint8Array[] };
const solids = new WeakMap<string[], World>();
const CELL = 0.5, GX = -12, GZ = -9, NX = 171, NZ = 114;
function world(g: Game) {
  const old = solids.get(g.built);
  if (old && old.n === g.built.length) return old;
  const lists: Box[][] = [[], [], []];
  for (const p of myPlaces(g)) {
    const s = SITES[p], n = floors(g, p);
    lists[0].push(s.cash, { x: s.coins.x - 1.3, z: s.cash.z + 1.9, w: 1, d: 1.6 });
    if (has(g, key(p, "fontaine"))) lists[0].push({ ...s.fountain, w: 2, d: 2 });
    if (n > 1) lists[0].push(stairs(p).box), lists[1].push(stairs(p).box);
    for (let f = 0; f < n; f++) { lists[f].push(s.depot); if (hasLift(g, p)) lists[f].push(lift(p).box); }
  }
  for (const s of mySlots(g)) lists[s.f].push(...(s.kind === "care" ? [tableBox(s.id)] : [penBox(s.id), shelfBox(s.id)]));
  const w: World = { n: g.built.length, lists, grids: lists.map((list, f) => { const grid = new Uint8Array(NX * NZ); if (list.length) for (let i = 0; i < NX * NZ; i++) grid[i] = blocked(g, list, GX + (i % NX) * CELL, GZ + Math.floor(i / NX) * CELL, f, 0.4) ? 1 : 0; return grid; }) };
  solids.set(g.built, w);
  return w;
}
function blocked(g: Game, list: Box[], x: number, z: number, f: number, r: number) {
  let room = false;
  for (const p of myPlaces(g)) {
    const s = SITES[p], edge = roomEdge(g, p);
    if (x < s.x0 - r || x > edge + r || z < s.n - r || z > s.s + r) continue;
    const gate = f === 0 && Math.abs(x - s.door.x) <= 1.3 && Math.abs(z - s.door.z) < r + 0.3;
    if (!gate && (x < s.x0 + 0.3 + r || x > edge - 0.3 - r || z < s.n + 0.3 + r || z > s.s - 0.3 - r)) return true;
    room = true;
  }
  if (!room) {
    if (f || x < STREET.left) return true;
    const north = z > 9 && z < STREET.north && x < STREET.right, south = z > STREET.south && z < 31 - r && x < STREET.lots, cross = z >= STREET.north && z <= STREET.south && Math.abs(x - STREET.crossing) < STREET.half;
    if (!north && !south && !cross) return true;
  }
  return list.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
}
/** Marche du joueur : on glisse le long des meubles. */
function push(g: Game, a: Agent, dx: number, dz: number) {
  const list = world(g).lists[a.f], r = 0.38, stuck = blocked(g, list, a.x, a.z, a.f, r);
  // coincé dans un meuble tout juste posé : on peut en sortir, sans quitter les murs
  const free = (x: number, z: number) => !blocked(g, stuck ? [] : list, x, z, a.f, r);
  if (free(a.x + dx, a.z)) a.x += dx;
  if (free(a.x, a.z + dz)) a.z += dz;
}
const cell = (x: number, z: number) => Math.max(0, Math.min(NX - 1, Math.round((x - GX) / CELL))) + NX * Math.max(0, Math.min(NZ - 1, Math.round((z - GZ) / CELL)));
const STEPS = [1, -1, NX, -NX];
export function route(g: Game, a: { x: number; z: number; f?: number }, x: number, z: number): [number, number][] {
  const grid = world(g).grids[a.f ?? 0], from = cell(a.x, a.z), to = cell(x, z), prev = new Int32Array(NX * NZ).fill(-1), list = [from];
  prev[from] = from;
  for (let i = 0; i < list.length && prev[to] < 0; i++) for (const s of STEPS) {
    const c = list[i], n = c + s;
    if (n < 0 || n >= NX * NZ || (Math.abs(s) === 1 && Math.floor(n / NX) !== Math.floor(c / NX)) || prev[n] >= 0 || (grid[n] && n !== to)) continue;
    prev[n] = c; list.push(n);
  }
  if (prev[to] < 0) return [[x, z]];
  const pts: [number, number][] = [[x, z]];
  for (let c = prev[to]; c !== from; c = prev[c]) pts.push([GX + (c % NX) * CELL, GZ + Math.floor(c / NX) * CELL]);
  pts.reverse();
  // chemin tendu : on saute les points quand la ligne droite est libre, avec les cases voisines pour ne pas frotter les coins
  const near = (x: number, z: number) => [Math.floor, Math.ceil].some((i) => [Math.floor, Math.ceil].some((j) => grid[cell(GX + i((x - GX) / CELL) * CELL, GZ + j((z - GZ) / CELL) * CELL)]));
  const clear = (p: [number, number], q: [number, number]) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(d / 0.3); for (let i = 1; i < n; i++) if (near(p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n)) return false; return true; };
  const out: [number, number][] = [];
  let at: [number, number] = [a.x, a.z];
  for (let i = 0; i < pts.length; ) { let j = i; for (let k = Math.min(pts.length - 1, i + 40); k > i; k--) if (clear(at, pts[k])) { j = k; break; } out.push(pts[j]); at = pts[j]; i = j + 1; }
  return out;
}

/** Commence à changer d'étage : l'ascenseur va partout et vite, l'escalier relie le rez-de-chaussée et le 1er. */
function leaveFor(a: Agent, p: Place, f: number, k: Ride["k"]) {
  const up = f > a.f, st = k === "stairs" ? stairs(p) : null, end = st ? (up ? st.high : st.low) : lift(p).spot;
  a.ride = { k, t: 0, long: k === "stairs" ? (up ? 1.7 : 1.4) : 0.7 + Math.abs(f - a.f) * 0.35, from: [a.x, a.z, a.f], to: [end[0], end[1], f] };
  a.path = []; a.to = ""; a.moving = k === "stairs"; a.h = st ? (up ? Math.PI : 0) : 0;
}
/** Avance la montée ; vrai tant qu'elle dure. */
function riding(a: Agent, dt: number) {
  const r = a.ride;
  if (!r) return false;
  r.t += dt; const k = Math.min(1, r.t / r.long);
  a.x = r.from[0] + (r.to[0] - r.from[0]) * k; a.z = r.from[1] + (r.to[1] - r.from[1]) * k;
  if (k >= 0.5) a.f = r.to[2];
  if (k >= 1) { a.ride = null; a.moving = false; }
  return true;
}
/** Le premier pas vers un point d'un autre étage : l'ascenseur s'il y en a un, sinon l'escalier. */
export function access(g: Game, a: { x: number; z: number; f: number }, f: number): { p: Place; k: Ride["k"]; x: number; z: number } | null {
  const p = placeAt(g, a.x, a.z);
  if (!p || a.f === f) return null;
  if (hasLift(g, p)) { const [x, z] = lift(p).spot; return { p, k: "lift", x, z }; }
  const [x, z] = a.f ? stairs(p).high : stairs(p).low;
  return { p, k: "stairs", x, z };
}
/** Va vers un point, à pied et d'un étage à l'autre ; vrai une fois arrivé. */
export function walk(g: Game, a: Agent, x: number, z: number, f: number, speed: number, dt: number): boolean {
  if (riding(a, dt)) return false;
  // vers un autre lieu ou la rue : on redescend d'abord
  const level = placeAt(g, x, z) === placeAt(g, a.x, a.z) ? f : 0;
  if (a.f !== level) {
    const w = access(g, a, level);
    if (w) { if (go(g, a, w.x, w.z, speed, dt)) leaveFor(a, w.p, level, w.k); return false; }
  }
  return go(g, a, x, z, speed, dt) && a.f === f;
}
function go(g: Game, a: Agent, x: number, z: number, speed: number, dt: number) {
  const k = `${x.toFixed(1)},${z.toFixed(1)},${a.f},${g.built.length}`;
  if (a.to !== k) { a.to = k; a.path = route(g, a, x, z); }
  let left = speed * dt; a.moving = false;
  while (a.path.length && left > 0) {
    const [px, pz] = a.path[0], dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz);
    if (d <= left) { a.x = px; a.z = pz; left -= d; a.path.shift(); } else { a.x += (dx / d) * left; a.z += (dz / d) * left; left = 0; }
    if (d > 0.01) { a.h = Math.atan2(dx, dz); a.moving = true; }
  }
  return !a.path.length;
}
/** Le joueur est devant l'ascenseur : les étages où il peut aller. */
export function liftFloors(g: Game): number[] {
  const p = g.me.ride ? null : placeAt(g, g.me.x, g.me.z);
  if (!p || !hasLift(g, p) || Math.hypot(g.me.x - lift(p).spot[0], g.me.z - lift(p).spot[1]) > 1) return [];
  return Array.from({ length: floors(g, p) }, (_, f) => f);
}
export function takeLift(g: Game, f: number) {
  if (f === g.me.f || !liftFloors(g).includes(f)) return false;
  leaveFor(g.me, placeAt(g, g.me.x, g.me.z)!, f, "lift");
  return true;
}
/** Le joueur marche dans l'escalier, dans le bon sens (passer devant ne suffit pas). */
function climb(g: Game, move: { x: number; z: number }) {
  const p = placeAt(g, g.me.x, g.me.z);
  if (!p || floors(g, p) < 2 || g.me.f > 1 || !g.me.moving) return;
  const [x, z] = g.me.f ? stairs(p).high : stairs(p).low, into = (g.me.f ? move.z : -move.z) / Math.hypot(move.x, move.z);
  if (into > 0.6 && Math.hypot(g.me.x - x, g.me.z - z) < 0.7) leaveFor(g.me, p, g.me.f ? 0 : 1, "stairs");
}

/* --- gestes --- */

const reach = (a: Agent, b: Box, r = 1) => Math.abs(a.x - b.x) < b.w / 2 + r && Math.abs(a.z - b.z) < b.d / 2 + r;
/** Prend ou pose un objet à portée ; `only` : seulement à cet endroit (employés). */
function hands(g: Game, a: Agent, p: Place, cap: number, dt: number, only?: string) {
  a.t -= dt;
  if (a.t > 0) return;
  if (a === g.me && g.back.lock) cap = 0; // on vient de reposer : on ne reprend rien
  const feed = SITES[p].feed, note = (k: "take" | "drop") => { if (a === g.me) g.events.push({ k, x: a.x, z: a.z }); };
  const done = (k: "take" | "drop") => { a.t = 0.16; note(k); };
  const drop = (i: Item) => { a.carry.splice(a.carry.lastIndexOf(i), 1); done("drop"); };
  for (const { id: s, kind } of mySlots(g, p, a.f)) {
    if (kind !== "care" && (!only || only === "shelf:" + s) && a.carry.includes(s) && g.shelf[s] < SHELF.max && reach(a, shelfBox(s))) { g.shelf[s]++; return drop(s); }
    if (reach(a, kind === "care" ? tableBox(s) : penBox(s))) {
      const b = g.pens[s];
      if (kind !== "goods" && (!only || only === "pen:" + s) && a.carry.includes(feed) && b.food <= PEN.food - PEN.sack) { b.food += PEN.sack; return drop(feed); }
      if ((!only || only === "pick:" + s) && a.carry.length < cap && b.ready > 0) { b.ready--; a.carry.push(s); return done("take"); }
    }
  }
  if ((!only || only.startsWith("depot")) && a.carry.length < cap && reach(a, SITES[p].depot) && !a.carry.some((c) => c !== feed)) { a.carry.push(feed); a.t = 0.28; note("take"); }
}

/** Immobile 2 s là où on l'a pris : on repose ce qu'on porte. Attendre le prochain petit d'un enclos ne compte pas. */
export const BACK = 2;
function putBack(g: Game, p: Place | null, dt: number) {
  const me = g.me, b = g.back, here: Record<string, boolean> = {};
  // la réserve reprend aussi ce qui vient d'un autre lieu (croquettes ou shampoing)
  const item = (id: string) => (id === "depot" ? me.carry.find((c) => FEEDS.includes(c)) ?? "" : id), box = (id: string) => (id === "depot" ? SITES[p!].depot : penBox(id));
  if (p) for (const id of ["depot", ...mySlots(g, p, me.f).filter((s) => s.kind !== "care").map((s) => s.id)]) if (reach(me, box(id))) here[id] = b.here[id] ?? me.carry.includes(item(id));
  b.here = here;
  if (b.lock && !(b.lock in here)) b.lock = "";
  if (b.lock) {
    b.t = 0;
    if (me.t > 0 || !me.carry.includes(item(b.lock))) return;
    me.carry.splice(me.carry.lastIndexOf(item(b.lock)), 1); me.t = 0.12;
    if (b.lock !== "depot") g.pens[b.lock].ready++;
    g.events.push({ k: "drop", x: me.x, z: me.z });
    return;
  }
  const far = (id: string) => Math.hypot(me.x - box(id).x, me.z - box(id).z), at = Object.keys(here).filter((id) => me.carry.includes(item(id))).sort((x, y) => far(x) - far(y))[0], q = g.pens[at];
  const waits = !!q && !here[at] && me.carry.length < myCap(g) && (q.ready > 0 || q.food >= 1 || SLOT[at].kind === "goods");
  if (!at || me.moving || waits || me.carry.length !== b.n) b.t = 0; else b.t += dt;
  b.n = me.carry.length;
  if (b.t >= BACK) { b.lock = at; b.t = 0; }
}

/** Client installé à une table de soin, prêt pour le soin. */
const seated = (g: Game, id: string) => { const who = g.pens[id].who; return who ? g.shops[SLOT[id].place]!.clients.find((c) => c.id === who && !c.ride && c.f === SLOT[id].f && Math.hypot(c.x - SLOT[id].x, c.z - TABLE.z + 1.45) < 0.2) : undefined; };
/** Le prochain trajet utile de quelqu'un qui porte, dans un lieu (et à un étage) : employés, conseils au joueur, joueur automatique des essais. */
export function errand(g: Game, a: Agent, cap: number, p: Place, f?: number, others: string[] = []): string | null {
  const mine = mySlots(g, p, f), free = (goal: string) => !others.includes(goal), feed = SITES[p].feed;
  const thing = a.carry.find((c) => !FEEDS.includes(c)), hungry = mine.filter((s) => s.kind !== "goods" && g.pens[s.id].food <= PEN.food - PEN.sack).sort((x, y) => g.pens[x.id].food - g.pens[y.id].food);
  if (thing) return "shelf:" + (mine.find((s) => a.carry.includes(s.id) && g.shelf[s.id] < SHELF.max)?.id ?? thing);
  if (a.carry.length) return hungry.length && a.carry.includes(feed) ? "pen:" + (hungry.find((s) => free("pen:" + s.id)) ?? hungry[0]).id : (a.carry = [], null);
  const wanted = (id: string) => g.shops[p]!.clients.reduce((n, c) => n + c.want.filter((w) => w === id).length, 0);
  const jobs = [
    ...mine.filter((s) => s.kind === "care" && g.pens[s.id].food >= 1 && seated(g, s.id)).map((s) => ({ goal: "care:" + s.id, v: 6 + s.price / 20 })),
    ...mine.filter((s) => s.kind !== "care" && g.shelf[s.id] < SHELF.max && g.pens[s.id].ready > 0).map((s) => ({ goal: "pick:" + s.id, v: (SHELF.max - g.shelf[s.id]) * 0.5 + wanted(s.id) + Math.min(cap, g.pens[s.id].ready) })),
    ...hungry.map((s) => ({ goal: `depot:${p}:${s.f}`, v: g.pens[s.id].food < 2 ? 9 : 2 })),
  ].filter((j) => j.goal.startsWith("depot") || free(j.goal)).sort((x, y) => y.v - x.v);
  return jobs[0]?.goal ?? null;
}
/** Où se placer pour un trajet : x, z, étage. */
export function spotOf(goal: string): [number, number, number] {
  const [k, id, f] = goal.split(":");
  if (k === "depot") { const { depot } = SITES[id as Place]; return [depot.x + 1.6, depot.z, Number(f)]; }
  const s = SLOT[id];
  if (s.kind === "care") return [s.x + (k === "pen" ? -0.8 : 0.3), TABLE.z + 1.5, s.f];
  return k === "shelf" ? [s.x, SHELF.z - 1.4, s.f] : [s.x + (k === "pen" ? -0.8 : 0.6), PEN.z + 2.2, s.f];
}

function keeper(g: Game, p: Place, a: Staff, dt: number) {
  const cap = staffCap(g), feed = SITES[p].feed;
  const done = (goal: string) => { const [k, id] = goal.split(":"), b = g.pens[id]; return k === "depot" ? a.carry.length >= cap : k === "pick" ? a.carry.length >= cap || !b.ready : k === "care" ? !seated(g, id) || b.food < 1 : k === "pen" ? !a.carry.includes(feed) || b.food > PEN.food - PEN.sack : !a.carry.includes(id) || g.shelf[id] >= SHELF.max; };
  if (!a.ride && (!a.goal || done(a.goal))) {
    const others = g.shops[p]!.staff.filter((o) => o !== a).map((o) => o.goal);
    // son étage d'abord ; rien à y faire : il aide ailleurs, sauf s'il porte déjà quelque chose d'ici
    a.goal = errand(g, a, cap, p, a.carry.length ? a.f : a.home, others) ?? errand(g, a, cap, p, undefined, others) ?? "";
  }
  if (!a.goal) { a.moving = false; return; }
  if (walk(g, a, ...spotOf(a.goal), staffSpeed(g), dt)) { a.h = a.goal.startsWith("shelf") ? 0 : a.goal.startsWith("depot") ? -Math.PI / 2 : Math.PI; hands(g, a, p, cap, dt, a.goal); }
}

/** Après ce temps devant un rayon vide ou une table sans personne, le client renonce. */
const PATIENCE = 45;
function client(g: Game, p: Place, c: Client, dt: number) {
  const site = SITES[p], shop = g.shops[p]!, speed = 2.6;
  if (c.state === "shop") {
    if (!c.want.length) { if (c.bill) { c.state = "queue"; shop.queue.push(c.id); } else c.state = "out"; return; }
    if (p === "salon") {
      if (!c.at) { const id = c.want.find((w) => !g.pens[w].who); if (id) { c.at = id; g.pens[id].who = c.id; c.wait = 0; } }
      if (!c.at) { if (walk(g, c, site.cash.x + (c.id % 6) * 1.4, 39, 0, speed, dt)) { c.h = 0; c.wait += dt; } if (c.wait > PATIENCE) { c.want.pop(); c.wait = 0; } return; }
      if (walk(g, c, SLOT[c.at].x, TABLE.z - 1.45, SLOT[c.at].f, speed, dt)) { c.h = 0; if (g.pens[c.at].t === 0) c.wait += dt; }
      if (c.wait > PATIENCE) { c.want.splice(c.want.indexOf(c.at), 1); g.pens[c.at].who = 0; c.at = ""; c.wait = 0; }
      return;
    }
    const full = c.want.filter((s) => g.shelf[s] > 0), need = full.find((s) => SLOT[s].f === c.f) ?? full[0] ?? c.want.find((s) => SLOT[s].f === c.f) ?? c.want[0];
    if (walk(g, c, SLOT[need].x + ((c.id % 3) - 1) * 0.95, SHELF.z + 1.45, SLOT[need].f, speed, dt)) {
      c.h = Math.PI; c.wait += dt; c.t -= dt;
      if (c.t <= 0 && g.shelf[need] > 0) { g.shelf[need]--; c.want.splice(c.want.indexOf(need), 1); c.carry.push(need); c.bill += priceOf(g, need); c.t = 0.45; c.wait = 0; }
      else if (c.wait > PATIENCE) { c.want.splice(c.want.indexOf(need), 1); c.wait = 0; }
    }
  } else if (c.state === "queue") {
    const i = shop.queue.indexOf(c.id);
    if (walk(g, c, site.cash.x + i * 1.15, site.cash.z - 1.25, 0, speed, dt)) c.h = i ? -Math.PI / 2 : 0;
  } else if (walk(g, c, site.door.x + (c.id % 2 ? -14 : 12), site.out + (p === "salon" ? 0 : 0.5 + (c.id % 3) * 0.8), 0, speed, dt)) shop.clients.splice(shop.clients.indexOf(c), 1);
}
/** Les tables du salon : le soin avance quand quelqu'un s'en occupe et qu'il reste du shampoing. */
function care(g: Game, dt: number) {
  for (const s of mySlots(g, "salon")) {
    const b = g.pens[s.id], c = seated(g, s.id);
    if (!c) { b.t = 0; continue; }
    const worked = (g.me.f === s.f && !g.me.ride && reach(g.me, tableBox(s.id))) || g.shops.salon!.staff.some((w) => w.goal === "care:" + s.id && !w.moving && !w.ride && w.f === s.f);
    if (!worked || b.food < 1) continue;
    b.t += dt * (1 + g.up.pen * 0.3);
    if (b.t < s.time) continue;
    b.t = 0; b.food--; b.who = 0; c.at = ""; c.wait = 0; c.clean++; c.bill += priceOf(g, s.id); c.want.splice(c.want.indexOf(s.id), 1);
    g.events.push({ k: "drop", x: s.x, z: TABLE.z, f: s.f });
  }
}

const atTill = (g: Game, p: Place) => g.me.f === 0 && !g.me.ride && Math.abs(g.me.x - SITES[p].serve.x) < 1.7 && Math.abs(g.me.z - SITES[p].serve.z) < 1;
function till(g: Game, p: Place, dt: number) {
  const shop = g.shops[p]!, c = shop.clients.find((x) => x.id === shop.queue[0]);
  if (!c || c.f || c.moving || Math.hypot(c.x - SITES[p].cash.x, c.z - SITES[p].cash.z + 1.25) > 0.2 || !(shop.staff.some((s) => s.kind === "caissier" && !s.moving) || atTill(g, p))) return;
  shop.pay += dt;
  if (shop.pay < 0.7 + Math.max(c.carry.length, c.clean) * 0.15) return;
  shop.pay = 0; shop.queue.shift(); c.state = "out"; g.served++;
  const v = Math.round(c.bill * (shop.mess.length >= 4 ? 0.8 : 1));
  shop.coins += v; g.earned += v; g.rate += v * 0.5; g.events.push({ k: "sale", x: SITES[p].cash.x, z: SITES[p].cash.z, v });
}

export const maxClients = (g: Game, p: Place) => { const n = mySlots(g, p).length; return p === "salon" ? Math.min(14, 3 + n * 2) : Math.min(20, 2 + n * 2) + (has(g, key(p, "fontaine")) ? 4 : 0); };
/** Ce qui arrive quand une zone est payée. */
export function build(g: Game, id: string) {
  const p = PAD[id], fresh = p.kind === "place" ? SITES[p.place].first : p.kind === "slot" ? id : "";
  g.built = [...g.built, ...(p.kind === "place" ? [id, fresh] : [id])];
  delete g.paid[id];
  if (p.kind === "place") g.shops[p.place] = { coins: 0, staff: [], clients: [], queue: [], mess: [], spawn: 2, pay: 0 };
  if (fresh) { g.pens[fresh] = bay(SLOT[fresh]); if (SLOT[fresh].kind !== "care") g.shelf[fresh] = 0; }
  hire(g, id);
  if (g.goto === id) g.goto = null;
  g.events.push({ k: "build", x: p.x, z: p.z, f: p.f });
}
function hire(g: Game, id: string) {
  const p = PAD[id];
  if (p && (p.kind === "caissier" || p.kind === "soigneur" || p.kind === "menage")) g.shops[p.place]!.staff.push({ ...agent(p.x, p.z, p.f), kind: p.kind, goal: "", home: p.f });
}
export function buyUp(g: Game, u: Up) {
  const c = upCost(u, g.up[u]);
  if (g.up[u] >= UP_MAX || g.money < c) return false;
  g.money -= c; g.up[u]++; g.events.push({ k: "build", x: g.me.x, z: g.me.z, f: g.me.f });
  return true;
}

function run(g: Game, p: Place, dt: number) {
  const site = SITES[p], shop = g.shops[p]!, me = g.me, mine = mySlots(g, p);
  shop.spawn -= dt;
  if (shop.spawn <= 0 && shop.clients.length < maxClients(g, p)) {
    shop.spawn = (4.5 + rnd(g) * 3) / (1 + mine.length * 0.22 + (has(g, key(p, "fontaine")) ? 0.4 : 0));
    const n = 1 + Math.floor(rnd(g) * Math.min(3, 1 + mine.length * 0.7)), id = ++g.count, want = Array.from({ length: n }, () => mine[Math.floor(rnd(g) * mine.length)].id);
    shop.clients.push({ ...agent(site.door.x + (id % 2 ? -13 : 12), site.out), id, look: Math.floor(rnd(g) * 1000), want: p === "salon" ? [...new Set(want)] : want, state: "shop", wait: 0, bill: 0, pet: p === "salon" ? GUESTS[Math.floor(rnd(g) * GUESTS.length)] : "", clean: 0, at: "" });
  }
  for (const c of [...shop.clients]) client(g, p, c, dt);
  till(g, p, dt);
  // saletés : de temps en temps après un client, au rez-de-chaussée
  if (g.served >= 6 && shop.mess.length < 6 && rnd(g) < dt * 0.02 * Math.min(4, shop.clients.length)) shop.mess.push({ id: ++g.count, x: site.x0 + 3 + rnd(g) * (roomEdge(g, p) - site.x0 - 5), z: (p === "salon" ? 39.4 : 2.9) + rnd(g) * 0.8, t: 0 });
  const clean = (a: Agent) => { if (a.f === 0) for (const m of shop.mess) if (Math.hypot(m.x - a.x, m.z - a.z) < 1.1) { m.t += dt; if (m.t > 0.45) { shop.mess.splice(shop.mess.indexOf(m), 1); if (a === me) { const v = 2 + mine.length * 2; g.money += v; g.events.push({ k: "clean", x: m.x, z: m.z, v }); } } return; } };
  clean(me);
  for (const s of shop.staff) {
    if (s.kind === "caissier") { if (walk(g, s, site.serve.x, site.serve.z, 0, 3, dt)) s.h = Math.PI; }
    else if (s.kind === "soigneur") keeper(g, p, s, dt);
    else { const m = shop.mess[0]; if (walk(g, s, m?.x ?? site.cash.x + 10, m?.z ?? site.cash.z + 0.8, 0, staffSpeed(g), dt)) s.h = Math.PI; clean(s); }
  }
  if (shop.coins > 0 && me.f === 0 && Math.hypot(me.x - site.coins.x, me.z - site.coins.z) < 1.5) { g.money += shop.coins; g.events.push({ k: "coin", x: site.coins.x, z: site.coins.z, v: shop.coins }); shop.coins = 0; }
}

/** Un pas de jeu (dt ≤ 0,05 s) ; `move` : direction du joueur, longueur 0 à 1. */
export function step(g: Game, dt: number, move: { x: number; z: number }) {
  g.time += dt; g.rate *= Math.exp(-dt / 120);
  const me = g.me, l = Math.hypot(move.x, move.z);
  if (!riding(me, dt)) {
    me.moving = l > 0.1;
    if (me.moving) { const k = (Math.min(1, l) / l) * mySpeed(g) * dt; push(g, me, move.x * k, move.z * k); me.h = Math.atan2(move.x, move.z); }
    const here = placeAt(g, me.x, me.z);
    if (g.goto && here === g.goto) g.goto = null;
    putBack(g, here, dt); if (here) hands(g, me, here, myCap(g), dt);
    climb(g, move);
  }
  // enclos et livraisons
  for (const s of mySlots(g)) { const b = g.pens[s.id]; if (s.kind !== "care" && b.ready < PEN.ready && (s.kind === "goods" || b.food >= 1)) { b.t += dt * (1 + g.up.pen * 0.3); if (b.t >= s.time) { b.t = 0; b.ready++; if (s.kind === "pen") b.food--; } } }
  if (g.shops.salon) care(g, dt);
  for (const p of myPlaces(g)) run(g, p, dt);
  if (!me.moving && !me.ride) for (const p of openPads(g)) if (p.f === me.f && Math.hypot(me.x - p.x, me.z - p.z) < 1.15 && g.money > 0) {
    const cost = padCost(g, p), v = Math.min(g.money, cost - (g.paid[p.id] ?? 0), Math.max(1, Math.ceil((cost / 1.3) * dt)));
    g.money -= v; g.paid[p.id] = (g.paid[p.id] ?? 0) + v; if (g.events.length < 20) g.events.push({ k: "pay", x: p.x, z: p.z });
    if (g.paid[p.id] >= cost) build(g, p.id);
    break;
  }
}

/** Où aller maintenant (null : le joueur se débrouille). Un but à un autre étage est remplacé par l'escalier ou l'ascenseur. */
export function hint(g: Game): { x: number; z: number; text: [string, string] } | null {
  const me = g.me;
  if (me.ride) return null;
  if (g.back.t > 0.5) return { x: me.x, z: me.z, text: ["Reste là pour reposer ce que tu portes", "Stay here to put back what you carry"] };
  if (g.back.lock) return { x: me.x, z: me.z, text: ["C'est reposé ! Éloigne-toi avant d'en reprendre", "Put back! Step away before taking more"] };
  const here = placeAt(g, me.x, me.z);
  const to = (x: number, z: number, f: number, text: [string, string]) => { const w = access(g, me, me.f && placeAt(g, x, z) !== here ? 0 : placeAt(g, x, z) === here ? f : 0); return { x: w?.x ?? x, z: w?.z ?? z, text }; };
  if (g.goto) { const { door, name } = SITES[g.goto]; return to(door.x, door.z, 0, [`Suis la flèche : ${name[0]}`, `Follow the arrow: ${name[1]}`]); }
  const rich = openPads(g).filter((p) => g.money + 0.01 >= padCost(g, p) - (g.paid[p.id] ?? 0)), pad = rich.find((p) => p.place === here && p.f === me.f) ?? rich.find((p) => p.place === here) ?? rich[0];
  if (pad) return to(pad.x, pad.z, pad.f, pad.kind === "place" ? [`Tu peux ouvrir : ${pad.name[0]} !`, `You can open: ${pad.name[1]}!`] : [`Tu peux débloquer : ${pad.name[0]} !`, `You can unlock: ${pad.name[1]}!`]);
  if (g.served >= 5 || !here) return null;
  const shop = g.shops[here]!, site = SITES[here];
  if (shop.coins >= 10) return to(site.coins.x, site.coins.z, 0, ["Ramasse les pièces !", "Pick up the coins!"]);
  const c = shop.clients.find((x) => x.id === shop.queue[0]);
  if (c && !c.moving && !has(g, key(here, "caissier"))) return to(site.serve.x, site.serve.z, 0, ["Encaisse les clients derrière la caisse", "Serve customers behind the till"]);
  const goal = errand(g, { ...me, carry: [...me.carry] }, myCap(g), here);
  if (!goal) return null;
  const [k, id] = goal.split(":"), name = SLOT[id]?.name, wash = here === "salon";
  return to(...spotOf(goal), k === "care" ? ["Reste près de la table pour t'occuper de l'animal", "Stay by the table to look after the pet"] : k === "depot" ? (wash ? ["Prends du shampoing à la réserve", "Take shampoo from the store room"] : ["Prends des croquettes à la réserve", "Take pet food from the store room"]) : k === "pen" ? (wash ? ["Remplis la table de shampoing", "Refill the table with shampoo"] : ["Remplis la gamelle de l'enclos", "Fill the pen's bowl"]) : k === "pick" ? [`Va chercher : ${name[0].toLowerCase()}`, `Go and get: ${name[1].toLowerCase()}`] : ["Range-les dans la vitrine", "Put them on display"]);
}

/* --- sauvegarde --- */

export type Save = { v: 2; at: number; money: number; /** dans l'ordre des achats */ built: string[]; paid: Record<string, number>; up: Record<Up, number>; pens: Record<string, [number, number]>; shelf: Record<string, number>; served: number; time: number; earned: number; rate: number; here: Place };
/** Part des zones débloquées ; le premier lieu, offert, ne compte pas. */
export const progress = (built: string[]) => Math.max(0, Math.round(((built.filter((id) => PAD[id]).length - 1) / (PADS.length - 1)) * 100));
export function toSave(g: Game, at = Date.now()): Save {
  const coins = myPlaces(g).reduce((n, p) => n + g.shops[p]!.coins, 0);
  return { v: 2, at, money: Math.floor(g.money + coins), built: g.built, paid: g.paid, up: g.up, pens: Object.fromEntries(mySlots(g).map((s) => [s.id, [g.pens[s.id].food, g.pens[s.id].ready]])), shelf: g.shelf, served: g.served, time: Math.round(g.time), earned: Math.round(g.earned), rate: Math.round(g.rate), here: placeAt(g, g.me.x, g.me.z) ?? myPlaces(g)[0] };
}
/** Avant les étages et les trois lieux (v1) : chaque achat devient son équivalent ; chats et chiens déménagent à l'élevage, ouvert d'office. */
const OLD: Record<string, string[]> = { hamster: ["nourriture"], caissier: ["a.caissier"], poisson: ["rouge"], soigneur: ["a.soigneur"], agrandir: ["a.agrandir"], menage: ["a.menage"], perroquet: ["cochon"], soigneur2: ["accessoire"], chat: ["elevage", "tigre"], fontaine: ["belier"], chien: ["husky", "e.caissier", "e.soigneur"], soigneur3: ["a.etage1", "canari", "a.soigneur2"] };
function upgrade(r: Record<string, unknown>) {
  const built = Array.isArray(r.built) ? r.built : [], paid = Object.values((r.paid ?? {}) as Record<string, unknown>).reduce((n: number, v) => n + num(v, 2e4), 0);
  return { ...r, built: ["animalerie", ...Object.keys(OLD).flatMap((id) => (built.includes(id) ? OLD[id] : []))], paid: {}, money: num(r.money, 1e9) + paid, pens: {}, shelf: {}, here: "animalerie" };
}
const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
/** Remet d'aplomb une sauvegarde reçue (navigateur ou stockage) ; null si ce n'en est pas une. */
export function cleanSave(raw: unknown): Save | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || (o.v !== 1 && o.v !== 2) || !Array.isArray(o.built)) return null;
  const r = (o.v === 1 ? upgrade(o) : o) as Partial<Save> & { built: unknown[] }, wish = r.built.filter((x): x is string => typeof x === "string" && Object.hasOwn(PAD, x)), start = wish.find(isPlace);
  if (!start) return null;
  // une zone ne compte que si celles d'avant sont là
  const built: string[] = [start, SITES[start].first];
  for (let again = true; again; ) { again = false; for (const id of wish) if (allowed(built, PAD[id])) { built.push(id, ...(isPlace(id) ? [SITES[id].first] : [])); again = true; } }
  const paid: Save["paid"] = {}, up = {} as Save["up"], pens: Save["pens"] = {}, shelf: Save["shelf"] = {};
  for (const p of PADS) if (!built.includes(p.id)) { const v = num(r.paid?.[p.id], costIn(built, p) - 1); if (v) paid[p.id] = v; }
  for (const u of Object.keys(UPS) as Up[]) up[u] = Math.floor(num(r.up?.[u], UP_MAX));
  for (const s of SLOTS) if (built.includes(s.id)) { const q = r.pens?.[s.id], b = bay(s); pens[s.id] = Array.isArray(q) ? [Math.floor(num(q[0], PEN.food)), Math.floor(num(q[1], PEN.ready + 3 + UP_MAX))] : [b.food, b.ready]; if (s.kind !== "care") shelf[s.id] = Math.floor(num(r.shelf?.[s.id], SHELF.max)); }
  return { v: 2, at: num(r.at, 1e14), money: Math.floor(num(r.money, 1e9)), built, paid, up, pens, shelf, served: Math.floor(num(r.served, 1e7)), time: num(r.time, 1e8), earned: num(r.earned, 1e10), rate: num(r.rate, 1e5), here: myPlaces({ built }).find((p) => p === r.here) ?? start };
}
/** Prix complet du prochain achat : la zone la moins chère à débloquer, sinon l'amélioration la moins chère (0 : tout est acheté). */
export function nextPrice(s: { built: string[]; up: Record<Up, number> }) {
  const zones = PADS.filter((p) => allowed(s.built, p)).map((p) => costIn(s.built, p)), ups = (Object.keys(UPS) as Up[]).filter((u) => s.up[u] < UP_MAX).map((u) => upCost(u, s.up[u])), list = zones.length ? zones : ups;
  return list.length ? Math.min(...list) : 0;
}
/** Gain pendant l'absence : la moitié du rythme habituel, 2 h au plus, avec un caissier et un soigneur, et jamais plus que le prix du prochain achat. */
export function awayGain(s: Save, now = Date.now()) {
  const min = Math.min(120, (now - s.at) / 60000), run = myPlaces(s).some((p) => s.built.includes(key(p, "caissier")) && s.built.includes(key(p, "soigneur")));
  return min < 3 || !run ? 0 : Math.min(nextPrice(s), Math.round(s.rate * min * 0.5));
}
export function fromSave(s: Save): Game {
  const g = NOBODY(); g.seed = Math.floor(Math.random() * 1e9);
  for (const id of s.built) if (PAD[id]) build(g, id);
  for (const x of mySlots(g)) { const [food, ready] = s.pens[x.id] ?? [4, 2]; g.pens[x.id] = { food, ready, t: 0, who: 0 }; if (x.kind !== "care") g.shelf[x.id] = s.shelf[x.id] ?? 0; }
  Object.assign(g, { money: s.money, paid: { ...s.paid }, up: { ...s.up }, served: s.served, time: s.time, earned: s.earned, rate: s.rate, events: [] });
  stand(g, s.here);
  return g;
}
/** 12345 → « 12,3 k » */
export const short = (v: number, en = false) => { const f = (x: number, u: string) => `${(Math.floor(x * 10) / 10).toString().replace(".", en ? "." : ",")} ${u}`; return v < 10000 ? String(Math.floor(v)) : v < 1e6 ? f(v / 1e3, "k") : f(v / 1e6, "M"); };
