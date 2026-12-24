/**
 * Ma petite animalerie : les règles, sans affichage (testable). On marche, on porte, on sert, on agrandit.
 * croquettes (réserve) → enclos → petits animaux → vitrines → clients → caisse → pièces → nouvelles zones et employés.
 * Repère : x vers la droite, z vers la rue (la porte est en z = 9), en mètres.
 */
export const SPECIES = ["lapin", "hamster", "poisson", "perroquet", "chat", "chien"] as const;
export type Species = (typeof SPECIES)[number];
export type Item = Species | "food";
/** place, prix de vente, secondes pour un petit */
export const INFO: Record<Species, { x: number; price: number; time: number; name: [string, string]; icon: string }> = {
  lapin: { x: -6, price: 5, time: 2.6, name: ["Lapins", "Rabbits"], icon: "🐰" },
  hamster: { x: -1, price: 9, time: 3, name: ["Hamsters", "Hamsters"], icon: "🐹" },
  poisson: { x: 4, price: 15, time: 3.4, name: ["Poissons", "Fish"], icon: "🐠" },
  perroquet: { x: 12.5, price: 28, time: 4, name: ["Perroquets", "Parrots"], icon: "🦜" },
  chat: { x: 17.5, price: 48, time: 4.6, name: ["Chats", "Cats"], icon: "🐱" },
  chien: { x: 22.5, price: 80, time: 5.2, name: ["Chiens", "Dogs"], icon: "🐶" },
};
export const PEN = { z: -6.4, w: 4, d: 3, ready: 6, food: 12, sack: 4 }, SHELF = { z: 1, w: 3, d: 1.5, max: 8 };
export const DEPOT = { x: -8.6, z: -2.2, w: 1.8, d: 2.2 }, CASH = { x: -5, z: 6, w: 2.6, d: 1.1 }, SERVE = { x: -5, z: 7.4 }, COINS = { x: -7.9, z: 5.6 }, DOOR = { x: 7, z: 9 };

/** Zones à débloquer : on se place dessus et l'argent s'écoule. */
export type Pad = { id: string; cost: number; after: string[]; x: number; z: number; name: [string, string]; icon: string };
const pen = (s: Species, cost: number, after: string[]): Pad => ({ id: s, cost, after, x: INFO[s].x, z: -3, name: INFO[s].name, icon: INFO[s].icon });
export const PADS: Pad[] = [
  pen("hamster", 40, []),
  { id: "caissier", cost: 120, after: ["hamster"], x: -1.6, z: 7.2, name: ["Caissier", "Cashier"], icon: "🧾" },
  pen("poisson", 260, ["hamster"]),
  { id: "soigneur", cost: 450, after: ["caissier"], x: 8, z: -5.5, name: ["Soigneur", "Keeper"], icon: "🧑‍🌾" },
  { id: "agrandir", cost: 1100, after: ["poisson", "soigneur"], x: 8.4, z: 1, name: ["Agrandir", "Expand"], icon: "🏗️" },
  { id: "menage", cost: 1300, after: ["soigneur"], x: 1.8, z: 7.2, name: ["Agent d'entretien", "Cleaner"], icon: "🧹" },
  pen("perroquet", 1900, ["agrandir"]),
  { id: "soigneur2", cost: 3500, after: ["perroquet"], x: 13, z: 6.5, name: ["2e soigneur", "2nd keeper"], icon: "🧑‍🌾" },
  pen("chat", 5500, ["perroquet"]),
  { id: "fontaine", cost: 8000, after: ["chat"], x: 17.5, z: 6.3, name: ["Fontaine", "Fountain"], icon: "⛲" },
  pen("chien", 12000, ["chat"]),
  { id: "soigneur3", cost: 15000, after: ["chien"], x: 22, z: 6.5, name: ["3e soigneur", "3rd keeper"], icon: "🧑‍🌾" },
];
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

export type Agent = { x: number; z: number; h: number; moving: boolean; carry: Item[]; t: number; path: [number, number][]; to: string };
export type Staff = Agent & { kind: "caissier" | "soigneur" | "menage"; goal: string };
export type Client = Agent & { id: number; look: number; want: Species[]; state: "shop" | "queue" | "out"; wait: number };
export type Game = {
  money: number; /** pièces posées près de la caisse */ coins: number; built: string[]; paid: Record<string, number>; up: Record<Up, number>;
  me: Agent; staff: Staff[]; clients: Client[]; queue: number[]; pens: Partial<Record<Species, { food: number; ready: number; t: number }>>; shelf: Partial<Record<Species, number>>;
  mess: { id: number; x: number; z: number; t: number }[]; served: number; time: number; earned: number; /** gain par minute, lissé */ rate: number; spawn: number; count: number; pay: number; seed: number;
  /** reposer ce qu'on porte : temps d'attente, lieu où l'on repose (on n'y reprend rien avant d'être parti), lieux à portée (vrai : arrivé en portant déjà) */ back: { t: number; lock: string; n: number; here: Record<string, boolean> };
  /** pour les sons et effets : vidé par l'affichage */ events: { k: "take" | "drop" | "coin" | "pay" | "build" | "clean" | "sale"; x: number; z: number; v?: number }[];
};

const agent = (x: number, z: number): Agent => ({ x, z, h: 0, moving: false, carry: [], t: 0, path: [], to: "" });
export function newGame(seed = Math.floor(Math.random() * 1e9)): Game {
  return { money: 0, coins: 0, built: ["lapin"], paid: {}, up: { speed: 0, cap: 0, pen: 0, staff: 0, price: 0 }, me: agent(-3, 4), staff: [], clients: [], queue: [], pens: { lapin: { food: 4, ready: 2, t: 0 } }, shelf: { lapin: 0 }, mess: [], served: 0, time: 0, earned: 0, rate: 0, spawn: 2, count: 0, pay: 0, seed, back: { t: 0, lock: "", n: 0, here: {} }, events: [] };
}
const rnd = (g: Game) => (g.seed = (g.seed * 16807 + 11) % 2147483647) / 2147483647;
export const has = (g: Game, id: string) => g.built.includes(id);
export const mySpecies = (g: Game) => SPECIES.filter((s) => has(g, s));
export const openPads = (g: Game) => PADS.filter((p) => !has(g, p.id) && p.after.every((a) => has(g, a)));
export const myCap = (g: Game) => 3 + g.up.cap;
const staffCap = (g: Game) => 2 + g.up.staff;
export const mySpeed = (g: Game) => 4.8 + g.up.speed * 0.45;
const staffSpeed = (g: Game) => 3 + g.up.staff * 0.4;
export const priceOf = (g: Game, s: Species) => Math.round(INFO[s].price * (1 + g.up.price * 0.25));
export const roomEdge = (g: Game) => (has(g, "agrandir") ? 26 : 10);

/* --- murs, meubles et chemins --- */

type Box = { x: number; z: number; w: number; d: number };
const solids = new WeakMap<string[], { n: number; list: Box[]; grid: Uint8Array }>();
const CELL = 0.5, GX = -12, GZ = -9, NX = 78, NZ = 54;
function world(g: Game) {
  const old = solids.get(g.built);
  if (old && old.n === g.built.length) return old;
  const list: Box[] = [DEPOT, CASH, { x: COINS.x - 1.3, z: 7.9, w: 1, d: 1.6 }];
  for (const s of mySpecies(g)) list.push({ x: INFO[s].x, z: PEN.z, w: PEN.w, d: PEN.d }, { x: INFO[s].x, z: SHELF.z, w: SHELF.w, d: SHELF.d });
  if (has(g, "fontaine")) list.push({ x: 17.5, z: 5.6, w: 2, d: 2 });
  const grid = new Uint8Array(NX * NZ);
  const w = { n: g.built.length, list, grid };
  for (let i = 0; i < NX * NZ; i++) grid[i] = blocked(g, list, GX + (i % NX) * CELL, GZ + Math.floor(i / NX) * CELL, 0.4) ? 1 : 0;
  solids.set(g.built, w);
  return w;
}
function blocked(g: Game, list: Box[], x: number, z: number, r: number) {
  if (z > DOOR.z - r) { if (z < DOOR.z + r && Math.abs(x - DOOR.x) > 1.3) return true; if (z > 17.5 || x < -11.5 || x > 26) return true; }
  else if (x < -9.7 + r || x > roomEdge(g) - 0.3 - r || z < -8.7 + r) return true;
  return list.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
}
/** Marche du joueur : on glisse le long des meubles. */
function push(g: Game, a: Agent, dx: number, dz: number) {
  const { list } = world(g), r = 0.38;
  if (!blocked(g, list, a.x + dx, a.z, r) || blocked(g, list, a.x, a.z, r)) a.x += dx;
  if (!blocked(g, list, a.x, a.z + dz, r) || blocked(g, list, a.x, a.z, r)) a.z += dz;
}
const cell = (x: number, z: number) => Math.max(0, Math.min(NX - 1, Math.round((x - GX) / CELL))) + NX * Math.max(0, Math.min(NZ - 1, Math.round((z - GZ) / CELL)));
const STEPS = [1, -1, NX, -NX];
export function route(g: Game, a: { x: number; z: number }, x: number, z: number): [number, number][] {
  const { grid } = world(g), from = cell(a.x, a.z), to = cell(x, z), prev = new Int32Array(NX * NZ).fill(-1), list = [from];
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
  // chemin tendu : on saute les points quand la ligne droite est libre
  const clear = (p: [number, number], q: [number, number]) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(d / 0.3); for (let i = 1; i < n; i++) if (grid[cell(p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n)]) return false; return true; };
  const out: [number, number][] = [];
  let at: [number, number] = [a.x, a.z];
  for (let i = 0; i < pts.length; ) { let j = i; for (let k = Math.min(pts.length - 1, i + 40); k > i; k--) if (clear(at, pts[k])) { j = k; break; } out.push(pts[j]); at = pts[j]; i = j + 1; }
  return out;
}
/** Va vers un point ; vrai une fois arrivé. */
export function walk(g: Game, a: Agent, x: number, z: number, speed: number, dt: number) {
  const key = `${x.toFixed(1)},${z.toFixed(1)},${g.built.length}`;
  if (a.to !== key) { a.to = key; a.path = route(g, a, x, z); }
  let left = speed * dt; a.moving = false;
  while (a.path.length && left > 0) {
    const [px, pz] = a.path[0], dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz);
    if (d <= left) { a.x = px; a.z = pz; left -= d; a.path.shift(); } else { a.x += (dx / d) * left; a.z += (dz / d) * left; left = 0; }
    if (d > 0.01) { a.h = Math.atan2(dx, dz); a.moving = true; }
  }
  return !a.path.length;
}

/* --- gestes --- */

const reach = (a: Agent, b: Box, r = 1) => Math.abs(a.x - b.x) < b.w / 2 + r && Math.abs(a.z - b.z) < b.d / 2 + r;
const penBox = (s: Species) => ({ x: INFO[s].x, z: PEN.z, w: PEN.w, d: PEN.d }), shelfBox = (s: Species) => ({ x: INFO[s].x, z: SHELF.z, w: SHELF.w, d: SHELF.d });
/** Prend ou pose un objet à portée ; `only` : seulement à cet endroit (employés). */
function hands(g: Game, a: Agent, cap: number, dt: number, only?: string) {
  a.t -= dt;
  if (a.t > 0) return;
  if (a === g.me && g.back.lock) cap = 0; // on vient de reposer : on ne reprend rien
  const done = (k: "take" | "drop") => { a.t = 0.16; if (a === g.me) g.events.push({ k, x: a.x, z: a.z }); };
  const drop = (i: Item) => { a.carry.splice(a.carry.lastIndexOf(i), 1); done("drop"); };
  for (const s of mySpecies(g)) {
    if ((!only || only === "shelf:" + s) && a.carry.includes(s) && g.shelf[s]! < SHELF.max && reach(a, shelfBox(s))) { g.shelf[s]!++; return drop(s); }
    if (reach(a, penBox(s))) {
      const p = g.pens[s]!;
      if ((!only || only === "pen:" + s) && a.carry.includes("food") && p.food <= PEN.food - PEN.sack) { p.food += PEN.sack; return drop("food"); }
      if ((!only || only === "pick:" + s) && a.carry.length < cap && p.ready > 0) { p.ready--; a.carry.push(s); return done("take"); }
    }
  }
  if ((!only || only === "depot") && a.carry.length < cap && reach(a, DEPOT) && !a.carry.some((c) => c !== "food")) { a.carry.push("food"); a.t = 0.28; if (a === g.me) g.events.push({ k: "take", x: a.x, z: a.z }); }
}

/** Immobile 2 s là où on l'a pris : on repose ce qu'on porte. Attendre le prochain petit d'un enclos ne compte pas. */
export const BACK = 2;
function putBack(g: Game, dt: number) {
  const me = g.me, b = g.back, here: Record<string, boolean> = {};
  const item = (id: string) => (id === "depot" ? "food" : id) as Item, box = (id: string) => (id === "depot" ? DEPOT : penBox(id as Species));
  for (const id of ["depot", ...mySpecies(g)]) if (reach(me, box(id))) here[id] = b.here[id] ?? me.carry.includes(item(id));
  b.here = here;
  if (b.lock && !(b.lock in here)) b.lock = "";
  if (b.lock) {
    b.t = 0;
    if (me.t > 0 || !me.carry.includes(item(b.lock))) return;
    me.carry.splice(me.carry.lastIndexOf(item(b.lock)), 1); me.t = 0.12;
    if (b.lock !== "depot") g.pens[b.lock as Species]!.ready++;
    g.events.push({ k: "drop", x: me.x, z: me.z });
    return;
  }
  const far = (id: string) => Math.hypot(me.x - box(id).x, me.z - box(id).z), at = Object.keys(here).filter((id) => me.carry.includes(item(id))).sort((x, y) => far(x) - far(y))[0], p = g.pens[at as Species];
  const waits = !!p && !here[at] && me.carry.length < myCap(g) && (p.ready > 0 || p.food >= 1);
  if (!at || me.moving || waits || me.carry.length !== b.n) b.t = 0; else b.t += dt;
  b.n = me.carry.length;
  if (b.t >= BACK) { b.lock = at; b.t = 0; }
}

/** Le prochain trajet utile de quelqu'un qui porte : employés, et joueur automatique des essais. */
export function errand(g: Game, a: Agent, cap: number, others: string[] = []): string | null {
  const mine = mySpecies(g), free = (goal: string) => !others.includes(goal);
  const animal = a.carry.find((c): c is Species => c !== "food");
  if (animal) return "shelf:" + (mine.find((s) => a.carry.includes(s) && g.shelf[s]! < SHELF.max) ?? animal);
  if (a.carry.length) { const p = mine.filter((s) => g.pens[s]!.food <= PEN.food - PEN.sack).sort((x, y) => g.pens[x]!.food - g.pens[y]!.food); return p.length ? "pen:" + (p.find((s) => free("pen:" + s)) ?? p[0]) : (a.carry = [], null); }
  const wanted = (s: Species) => g.clients.reduce((n, c) => n + c.want.filter((w) => w === s).length, 0);
  const jobs = [
    ...mine.filter((s) => g.shelf[s]! < SHELF.max && g.pens[s]!.ready > 0).map((s) => ({ goal: "pick:" + s, v: (SHELF.max - g.shelf[s]!) * 0.5 + wanted(s) + Math.min(cap, g.pens[s]!.ready) })),
    ...mine.filter((s) => g.pens[s]!.food <= PEN.food - PEN.sack).map((s) => ({ goal: "depot", v: g.pens[s]!.food < 2 ? 9 : 2 })),
  ].filter((j) => j.goal === "depot" || free(j.goal)).sort((x, y) => y.v - x.v);
  return jobs[0]?.goal ?? null;
}
export function spotOf(goal: string): [number, number] {
  const [k, s] = goal.split(":") as [string, Species];
  return k === "depot" ? [DEPOT.x + 1.6, DEPOT.z] : k === "shelf" ? [INFO[s].x, SHELF.z - 1.4] : [INFO[s].x + (k === "pen" ? -0.8 : 0.6), PEN.z + 2.2];
}

function keeper(g: Game, a: Staff, dt: number) {
  const cap = staffCap(g), done = (goal: string) => { const [k, s] = goal.split(":") as [string, Species]; return k === "depot" ? a.carry.length >= cap : k === "pick" ? a.carry.length >= cap || !g.pens[s]!.ready : k === "pen" ? !a.carry.includes("food") || g.pens[s]!.food > PEN.food - PEN.sack : !a.carry.includes(s) || g.shelf[s]! >= SHELF.max; };
  if (!a.goal || done(a.goal)) a.goal = errand(g, a, cap, g.staff.filter((o) => o !== a).map((o) => o.goal)) ?? "";
  if (!a.goal) { a.moving = false; return; }
  if (walk(g, a, ...spotOf(a.goal), staffSpeed(g), dt)) { a.h = a.goal.startsWith("shelf") ? 0 : a.goal === "depot" ? -Math.PI / 2 : Math.PI; hands(g, a, cap, dt, a.goal); }
}

function client(g: Game, c: Client, dt: number) {
  const speed = 2.5;
  if (c.state === "shop") {
    const need = c.want.find((s) => g.shelf[s]! > 0) ?? c.want[0];
    if (!need) { c.state = "queue"; g.queue.push(c.id); return; }
    if (walk(g, c, INFO[need].x + ((c.id % 3) - 1) * 0.95, SHELF.z + 1.45, speed, dt)) {
      c.h = Math.PI; c.wait += dt; c.t -= dt;
      if (c.t <= 0 && g.shelf[need]! > 0) { g.shelf[need]!--; c.want.splice(c.want.indexOf(need), 1); c.carry.push(need); c.t = 0.45; c.wait = 0; }
    }
  } else if (c.state === "queue") {
    const i = g.queue.indexOf(c.id);
    if (walk(g, c, CASH.x + i * 1.15, CASH.z - 1.25, speed, dt)) { c.h = i ? -Math.PI / 2 : 0; if (i === 0) c.wait += dt; }
  } else if (walk(g, c, DOOR.x + (c.id % 2 ? -14 : 12), 15 + (c.id % 3) * 0.8, speed, dt)) g.clients.splice(g.clients.indexOf(c), 1);
}

const serving = (g: Game) => g.staff.some((s) => s.kind === "caissier" && !s.moving) || (Math.abs(g.me.x - SERVE.x) < 1.7 && Math.abs(g.me.z - SERVE.z) < 1);
function till(g: Game, dt: number) {
  const c = g.clients.find((x) => x.id === g.queue[0]);
  if (!c || c.path.length || c.moving || !serving(g)) return;
  g.pay += dt;
  if (g.pay < 0.7 + c.carry.length * 0.15) return;
  g.pay = 0; g.queue.shift(); c.state = "out"; g.served++;
  const v = Math.round(c.carry.reduce((n, i) => n + priceOf(g, i as Species), 0) * (g.mess.length >= 4 ? 0.8 : 1));
  g.coins += v; g.earned += v; g.rate += v * 0.5; g.events.push({ k: "sale", x: CASH.x, z: CASH.z, v });
}

export const maxClients = (g: Game) => 2 + mySpecies(g).length * 2 + (has(g, "fontaine") ? 4 : 0);
/** Ce qui arrive quand une zone est payée. */
export function build(g: Game, id: string) {
  g.built = [...g.built, id];
  delete g.paid[id];
  if ((SPECIES as readonly string[]).includes(id)) { g.pens[id as Species] = { food: 4, ready: 2, t: 0 }; g.shelf[id as Species] = 0; }
  hire(g, id);
  const p = PADS.find((x) => x.id === id);
  if (p) g.events.push({ k: "build", x: p.x, z: p.z });
}
export function hire(g: Game, id: string) {
  const kind = id === "caissier" ? "caissier" : id === "menage" ? "menage" : id.startsWith("soigneur") ? "soigneur" : null, p = PADS.find((x) => x.id === id);
  if (kind && p) g.staff.push({ ...agent(p.x, p.z), kind, goal: "" });
}
export function buyUp(g: Game, u: Up) {
  const c = upCost(u, g.up[u]);
  if (g.up[u] >= UP_MAX || g.money < c) return false;
  g.money -= c; g.up[u]++; g.events.push({ k: "build", x: g.me.x, z: g.me.z });
  return true;
}

/** Un pas de jeu (dt ≤ 0,05 s) ; `move` : direction du joueur, longueur 0 à 1. */
export function step(g: Game, dt: number, move: { x: number; z: number }) {
  g.time += dt; g.rate *= Math.exp(-dt / 120);
  const me = g.me, l = Math.hypot(move.x, move.z);
  me.moving = l > 0.1;
  if (me.moving) { const k = (Math.min(1, l) / l) * mySpeed(g) * dt; push(g, me, move.x * k, move.z * k); me.h = Math.atan2(move.x, move.z); }
  putBack(g, dt); hands(g, me, myCap(g), dt);
  // enclos
  for (const s of mySpecies(g)) { const p = g.pens[s]!; if (p.food >= 1 && p.ready < PEN.ready) { p.t += dt * (1 + g.up.pen * 0.3); if (p.t >= INFO[s].time) { p.t = 0; p.food--; p.ready++; } } }
  // clients
  g.spawn -= dt;
  if (g.spawn <= 0 && g.clients.length < maxClients(g)) {
    g.spawn = (4.5 + rnd(g) * 3) / (1 + mySpecies(g).length * 0.22 + (has(g, "fontaine") ? 0.4 : 0));
    const mine = mySpecies(g), n = 1 + Math.floor(rnd(g) * Math.min(3, 1 + mine.length * 0.7)), id = ++g.count;
    g.clients.push({ ...agent(id % 2 ? DOOR.x - 13 : DOOR.x + 12, 14.5), id, look: Math.floor(rnd(g) * 1000), want: Array.from({ length: n }, () => mine[Math.floor(rnd(g) * mine.length)]), state: "shop", wait: 0 });
  }
  for (const c of [...g.clients]) client(g, c, dt);
  till(g, dt);
  // saletés : de temps en temps après un client
  if (g.served >= 6 && g.mess.length < 6 && rnd(g) < dt * 0.02 * Math.min(4, g.clients.length)) g.mess.push({ id: ++g.count, x: -7 + rnd(g) * (roomEdge(g) - 5), z: 2.9 + rnd(g) * 0.8, t: 0 });
  const clean = (a: Agent) => { for (const m of g.mess) if (Math.hypot(m.x - a.x, m.z - a.z) < 1.1) { m.t += dt; if (m.t > 0.45) { g.mess.splice(g.mess.indexOf(m), 1); g.coins += 0; if (a === me) { const v = 2 + mySpecies(g).length * 2; g.money += v; g.events.push({ k: "clean", x: m.x, z: m.z, v }); } return; } } };
  clean(me);
  for (const s of g.staff) {
    if (s.kind === "caissier") { if (walk(g, s, SERVE.x, SERVE.z, 3, dt)) s.h = Math.PI; }
    else if (s.kind === "soigneur") keeper(g, s, dt);
    else { const m = g.mess[0]; if (walk(g, s, m?.x ?? 5, m?.z ?? 6.8, staffSpeed(g), dt)) s.h = Math.PI; clean(s); }
  }
  // pièces, puis zones à débloquer
  if (g.coins > 0 && Math.hypot(me.x - COINS.x, me.z - COINS.z) < 1.5) { g.money += g.coins; g.events.push({ k: "coin", x: COINS.x, z: COINS.z, v: g.coins }); g.coins = 0; }
  if (!me.moving) for (const p of openPads(g)) if (Math.hypot(me.x - p.x, me.z - p.z) < 1.15 && g.money > 0) {
    const v = Math.min(g.money, p.cost - (g.paid[p.id] ?? 0), Math.max(1, Math.ceil((p.cost / 1.3) * dt)));
    g.money -= v; g.paid[p.id] = (g.paid[p.id] ?? 0) + v; if (g.events.length < 20) g.events.push({ k: "pay", x: p.x, z: p.z });
    if (g.paid[p.id] >= p.cost) build(g, p.id);
    break;
  }
}

/** Où aller maintenant : pour guider les premiers pas (null : le joueur se débrouille). */
export function hint(g: Game): { x: number; z: number; text: [string, string] } | null {
  if (g.back.t > 0.5) return { x: g.me.x, z: g.me.z, text: ["Reste là pour reposer ce que tu portes", "Stay here to put back what you carry"] };
  if (g.back.lock) return { x: g.me.x, z: g.me.z, text: ["C'est reposé ! Éloigne-toi avant d'en reprendre", "Put back! Step away before taking more"] };
  const pad = openPads(g).find((p) => g.money + 0.01 >= p.cost - (g.paid[p.id] ?? 0));
  if (pad) return { x: pad.x, z: pad.z, text: [`Tu peux débloquer : ${pad.name[0]} !`, `You can unlock: ${pad.name[1]}!`] };
  if (g.served >= 5) return null;
  if (g.coins >= 10) return { ...COINS, text: ["Ramasse les pièces !", "Pick up the coins!"] };
  const c = g.clients.find((x) => x.id === g.queue[0]);
  if (c && !c.moving && !has(g, "caissier")) return { ...SERVE, text: ["Encaisse les clients derrière la caisse", "Serve customers behind the till"] };
  const goal = errand(g, { ...g.me, carry: [...g.me.carry] }, myCap(g));
  if (!goal) return null;
  const [k, s] = goal.split(":") as [string, Species], [x, z] = spotOf(goal);
  return { x, z, text: k === "depot" ? ["Prends des croquettes à la réserve", "Take pet food from the store"] : k === "pen" ? ["Remplis la gamelle de l'enclos", "Fill the pen's bowl"] : k === "pick" ? [`Prends les petits : ${INFO[s].name[0].toLowerCase()}`, `Pick up the ${INFO[s].name[1].toLowerCase()}`] : ["Installe-les dans la vitrine", "Put them on display"] };
}

/* --- sauvegarde --- */

export type Save = { v: 1; at: number; money: number; built: string[]; paid: Record<string, number>; up: Record<Up, number>; pens: Partial<Record<Species, [number, number]>>; shelf: Partial<Record<Species, number>>; served: number; time: number; earned: number; rate: number };
export const progress = (built: string[]) => Math.round(((built.length - 1) / PADS.length) * 100);
export function toSave(g: Game, at = Date.now()): Save {
  const pens: Save["pens"] = {};
  for (const s of mySpecies(g)) pens[s] = [g.pens[s]!.food, g.pens[s]!.ready];
  return { v: 1, at, money: Math.floor(g.money + g.coins), built: g.built, paid: g.paid, up: g.up, pens, shelf: g.shelf, served: g.served, time: Math.round(g.time), earned: Math.round(g.earned), rate: Math.round(g.rate) };
}
const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
/** Remet d'aplomb une sauvegarde reçue (navigateur ou stockage) ; null si ce n'en est pas une. */
export function cleanSave(raw: unknown): Save | null {
  const r = raw as Partial<Save> | null;
  if (!r || typeof r !== "object" || r.v !== 1 || !Array.isArray(r.built)) return null;
  // une zone ne compte que si celles d'avant sont là
  const built = ["lapin"];
  for (let again = true; again; ) { again = false; for (const p of PADS) if (r.built.includes(p.id) && !built.includes(p.id) && p.after.every((a) => built.includes(a))) { built.push(p.id); again = true; } }
  const paid: Save["paid"] = {}, up = {} as Save["up"], pens: Save["pens"] = {}, shelf: Save["shelf"] = {};
  for (const p of PADS) if (!built.includes(p.id) && num(r.paid?.[p.id], p.cost - 1)) paid[p.id] = num(r.paid?.[p.id], p.cost - 1);
  for (const u of Object.keys(UPS) as Up[]) up[u] = Math.floor(num(r.up?.[u], UP_MAX));
  for (const s of SPECIES) if (built.includes(s)) { pens[s] = [Math.floor(num(r.pens?.[s]?.[0], PEN.food)), Math.floor(num(r.pens?.[s]?.[1], PEN.ready + 3 + UP_MAX))]; shelf[s] = Math.floor(num(r.shelf?.[s], SHELF.max)); }
  return { v: 1, at: num(r.at, 1e14), money: Math.floor(num(r.money, 1e9)), built, paid, up, pens, shelf, served: Math.floor(num(r.served, 1e7)), time: num(r.time, 1e8), earned: num(r.earned, 1e10), rate: num(r.rate, 1e5) };
}
/** Gain pendant l'absence : la moitié du rythme habituel, 2 h au plus, avec un caissier et un soigneur. */
export function awayGain(s: Save, now = Date.now()) {
  const min = Math.min(120, (now - s.at) / 60000);
  return min < 3 || !s.built.includes("caissier") || !s.built.includes("soigneur") ? 0 : Math.round(s.rate * min * 0.5);
}
export function fromSave(s: Save): Game {
  const g = newGame();
  Object.assign(g, { money: s.money, built: [...s.built], paid: { ...s.paid }, up: { ...s.up }, served: s.served, time: s.time, earned: s.earned, rate: s.rate });
  g.pens = {}; g.shelf = {};
  for (const x of SPECIES) if (s.built.includes(x)) { const [food, ready] = s.pens[x] ?? [4, 2]; g.pens[x] = { food, ready, t: 0 }; g.shelf[x] = s.shelf[x] ?? 0; }
  for (const id of s.built) hire(g, id);
  return g;
}
/** 12345 → « 12,3 k » */
export const short = (v: number, en = false) => { const f = (x: number, u: string) => `${(Math.floor(x * 10) / 10).toString().replace(".", en ? "." : ",")} ${u}`; return v < 10000 ? String(Math.floor(v)) : v < 1e6 ? f(v / 1e3, "k") : f(v / 1e6, "M"); };
