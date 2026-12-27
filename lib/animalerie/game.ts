/**
 * La rue des animaux : les règles, sans affichage (testable). On marche, on porte, on sert, on agrandit.
 * Animalerie et élevage : nourriture (réserve) → enclos → petits → vitrines → clients → caisse → pièces → nouvelles zones et employés.
 * Rayons : les cartons arrivent seuls, on les range. Salon : on remplit la table de shampoing et on soigne l'animal du client.
 * Les lieux, les étages, les variétés et les prix sont dans world.ts.
 */
import { CAFE, DECOR, FAME, FEEDS, GUESTS, LATER, OPENING, PAD, PADS, PEN, PLACES, SHELF, SITES, SLOT, SLOTS, STREET, TABLE, YARD, type Box, type Pad, type Place, type Slot } from "./world.ts";
export * from "./world.ts";

/** Trois améliorations pour toutes les boutiques, et trois propres à chacune (« a.soin »), à acheter sur place. */
export type Up = "speed" | "cap" | "staff" | `${"a" | "s" | "e"}.${"soin" | "prix" | "plus"}`;
export const UPS: Record<Up, { base: number; place?: Place; name: [string, string]; icon: string; what: [string, string] }> = {
  speed: { base: 50, icon: "👟", name: ["Baskets", "Trainers"], what: ["Tu marches plus vite", "You walk faster"] },
  cap: { base: 70, icon: "🎒", name: ["Gros bras", "Strong arms"], what: ["Tu portes un objet de plus", "You carry one more thing"] },
  staff: { base: 250, icon: "⚡", name: ["Formation", "Training"], what: ["Les employés vont plus vite et portent plus", "Staff are faster and carry more"] },
  "a.soin": { place: "animalerie", base: 150, icon: "🥕", name: ["Bons soins", "Good care"], what: ["Les petits et les livraisons arrivent plus vite", "Babies and deliveries arrive faster"] },
  "a.prix": { place: "animalerie", base: 180, icon: "🏷️", name: ["Belle vitrine", "Nice display"], what: ["Chaque article rapporte plus", "Each item earns more"] },
  "a.plus": { place: "animalerie", base: 200, icon: "🧺", name: ["Grands paniers", "Big baskets"], what: ["Les clients achètent plus de choses", "Customers buy more things"] },
  "s.soin": { place: "salon", base: 150, icon: "✂️", name: ["Gestes experts", "Expert hands"], what: ["Les soins sont plus rapides", "Treatments are faster"] },
  "s.prix": { place: "salon", base: 180, icon: "🧴", name: ["Produits de luxe", "Luxury products"], what: ["Chaque soin rapporte plus", "Each treatment earns more"] },
  "s.plus": { place: "salon", base: 200, icon: "💝", name: ["Pourboires", "Tips"], what: ["Les clients laissent un pourboire, plus gros si la notoriété est bonne", "Customers leave a tip, bigger with a good reputation"] },
  "e.soin": { place: "elevage", base: 150, icon: "🍼", name: ["Nurserie", "Nursery"], what: ["Chiots et chatons arrivent plus vite", "Puppies and kittens arrive faster"] },
  "e.prix": { place: "elevage", base: 180, icon: "🏅", name: ["Concours de beauté", "Pet shows"], what: ["Chaque animal se vend plus cher", "Each pet sells for more"] },
  "e.plus": { place: "elevage", base: 200, icon: "🎈", name: ["Portes ouvertes", "Open days"], what: ["Les clients viennent plus souvent", "Customers come more often"] },
};
export const UP_MAX = 6;
/** Niveau d'une amélioration propre à une boutique. */
const own = (g: Game, p: Place, k: "soin" | "prix" | "plus") => g.up[`${SITES[p].key}.${k}` as Up];
export const upCost = (u: Up, level: number) => Math.round((UPS[u].base * 2.3 ** level) / 5) * 5;

/** Ce qu'on porte : l'identifiant d'une variété ou d'un article, « food » (croquettes) ou « savon ». */
export type Item = string;
/** Montée ou descente en cours, d'un point à un autre. */
export type Ride = { k: "stairs" | "lift"; t: number; long: number; from: [number, number, number]; to: [number, number, number] };
export type Agent = { x: number; z: number; /** étage */ f: number; h: number; moving: boolean; carry: Item[]; t: number; path: [number, number][]; to: string; ride: Ride | null };
export type Staff = Agent & { kind: "caissier" | "soigneur" | "serveur" | "menage"; goal: string; /** étage : il n'en sort jamais */ home: number; /** rang dans son équipe ; pour un caissier, la caisse tenue */ desk: number };
export type Client = Agent & { id: number; look: number; want: string[]; state: "shop" | "follow" | "queue" | "out"; /** élevage : qui lui amène son animal */ by: Agent | null; wait: number; bill: number; /** animal amené au salon */ pet: string; /** soins reçus */ clean: number; /** table occupée (salon ou café), place à cette table, et temps de soin reçu ou de boisson restant */ at: string; seat: number; busy: number; /** caisse choisie */ desk: string; /** élevage : où il va en suivant */ dest?: [number, number]; /** secondes perdues à attendre */ lost: number; /** achats abandonnés */ missed: number };
/** L'état d'un lieu ouvert ; `coins` : pièces posées près de la caisse. */
export type Shop = { coins: number; staff: Staff[]; clients: Client[]; /** files et passage en caisse, par caisse (« étage:0 » ou « étage:1 ») */ queues: Record<string, number[]>; pay: Record<string, number>; mess: { id: number; x: number; z: number; t: number }[]; spawn: number; /** notoriété : propreté et rapidité, de 0 à 1 */ clean: number; quick: number };
/** Enclos, livraison ou table : `food` nourriture ou shampoing, `ready` prêts à prendre, `who` clients installés, un par place (0 : libre). */
export type Bay = { food: number; ready: number; t: number; who: number[] };
export type Game = {
  money: number; built: string[]; paid: Record<string, number>; up: Record<Up, number>;
  me: Agent; shops: Partial<Record<Place, Shop>>; pens: Record<string, Bay>; shelf: Record<string, number>;
  served: number; time: number; earned: number; /** gain par minute, lissé */ rate: number; count: number; seed: number;
  /** reposer ce qu'on porte : temps d'attente, lieu où l'on repose (on n'y reprend rien avant d'être parti), lieux à portée (vrai : arrivé en portant déjà) */ back: { t: number; lock: string; n: number; here: Record<string, boolean> };
  /** lieu que le joueur a demandé à rejoindre */ goto: Place | null;
  /** pour les sons et effets : vidé par l'affichage */ events: { k: "take" | "drop" | "coin" | "pay" | "build" | "clean" | "sale"; x: number; z: number; f?: number; v?: number }[];
};

const agent = (x: number, z: number, f = 0): Agent => ({ x, z, f, h: 0, moving: false, carry: [], t: 0, path: [], to: "", ride: null });
/** Se remplit tout seul, sans croquettes ni shampoing. */
const auto = (s: Slot) => s.kind === "goods" || s.kind === "cafe";
/** Combien une vitrine, un rayon ou les tables du café peuvent recevoir. */
export const shelfMax = (id: string) => (SLOT[id].kind === "cafe" ? CAFE.max : SHELF.max);
const bay = (s: Slot): Bay => ({ food: auto(s) ? 0 : 4, ready: s.kind === "care" ? 0 : 2, t: 0, who: Array(s.seats).fill(0) });
const NOBODY = (): Game => ({ money: 0, built: [], paid: {}, up: Object.fromEntries(Object.keys(UPS).map((u) => [u, 0])) as Record<Up, number>, me: agent(0, 0), shops: {}, pens: {}, shelf: {}, served: 0, time: 0, earned: 0, rate: 0, count: 0, seed: 1, back: { t: 0, lock: "", n: 0, here: {} }, goto: null, events: [] });
export function newGame(seed = Math.floor(Math.random() * 1e9), start: Place = "animalerie"): Game {
  const g = { ...NOBODY(), seed };
  build(g, start); g.events = []; stand(g, start);
  return g;
}
/** Le joueur se retrouve derrière la caisse d'un lieu. */
const stand = (g: Game, p: Place) => { g.me = { ...agent(SITES[p].cash.x + 2, p === "salon" ? 39 : p === "elevage" ? 13.5 : 4) }; };
const rnd = (g: Game) => (g.seed = (g.seed * 16807 + 11) % 2147483647) / 2147483647;
export const has = (g: Game, id: string) => g.built.includes(id);
/** Les articles qui passent par une vitrine. */
const shown = (s: Slot) => s.kind === "pen" || auto(s);
const isPlace = (id: string): id is Place => (PLACES as readonly string[]).includes(id);
/** Lieux ouverts, dans l'ordre d'ouverture. */
export const myPlaces = (g: { built: string[] }) => g.built.filter(isPlace);
export const mySlots = (g: Game, p?: Place, f?: number) => SLOTS.filter((s) => (!p || s.place === p) && (f === undefined || s.f === f) && has(g, s.id));
const key = (p: Place, id: string) => `${SITES[p].key}.${id}`;
/** Étages ouverts d'un lieu, rez-de-chaussée compris. */
export const floors = (g: Game, p: Place) => 1 + (has(g, key(p, "etage1")) ? 1 : 0) + (has(g, key(p, "etage2")) ? 1 : 0);
export const hasLift = (g: Game, p: Place) => has(g, key(p, "ascenseur"));
export const roomEdge = (g: Game, p: Place) => SITES[p].edge[has(g, key(p, "agrandir")) ? 1 : 0];

/* --- caisses --- */

export type Desk = { id: string; f: number; i: number; x: number; z: number; serve: [number, number] };
/** Les caisses d'un lieu : une par étage, plus celles qu'on a achetées. */
export function desks(g: { built: string[] }, p: Place): Desk[] {
  const s = SITES[p], out: Desk[] = [];
  for (let f = 0; f < 3; f++) if (!f || g.built.includes(key(p, `etage${f}`))) s.tills.forEach((x, i) => { if (!i || g.built.includes(key(p, `${f || ""}caisse${i + 1}`))) out.push({ id: `${f}:${i}`, f, i, x, z: s.cash.z, serve: [x, s.cash.z + 1.4] }); });
  return out;
}
const byMe = (g: Game, d: Desk) => g.me.f === d.f && !g.me.ride && Math.abs(g.me.x - d.serve[0]) < 1.7 && Math.abs(g.me.z - d.serve[1]) < 1;
const kept = (g: Game, p: Place, d: Desk) => g.shops[p]!.staff.some((s) => s.kind === "caissier" && s.home === d.f && s.desk === d.i) || byMe(g, d);
/** Où payer : une caisse tenue, avec peu de monde et pas trop loin ; si aucune n'est tenue, celle du rez-de-chaussée. */
function pickDesk(g: Game, p: Place, f: number) {
  const all = desks(g, p), open = all.filter((d) => kept(g, p, d)), cost = (d: Desk) => (g.shops[p]!.queues[d.id]?.length ?? 0) + Math.abs(d.f - f) * 4;
  return (open.length ? open : all.slice(0, 1)).reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

/* --- notoriété --- */

/** Note de départ, et note la plus basse : on peut toujours remonter. */
const NOTE = 0.6, LOW = 0.15;
/** Notoriété d'un lieu, de 0 à 1 : surtout la rapidité, puis la propreté. */
export const note = (s: { clean: number; quick: number }) => s.quick * 0.65 + s.clean * 0.35;
/** En étoiles, de 1 à 5, au demi près. */
export const stars = (s: { clean: number; quick: number }) => Math.round((1 + note(s) * 4) * 2) / 2;
/** Les clients viennent plus ou moins vite : de la moitié du rythme normal à 1,4 fois. */
export const crowd = (s: { clean: number; quick: number }) => 0.4 + note(s);
/** Un client s'en va : son avis fait bouger la note, plus vite vers le haut que vers le bas. */
function rate(shop: Shop, c: Client, p: Place) {
  const quick = c.bill ? Math.max(0, Math.min(1, 1 - (c.lost - (p === "animalerie" ? 10 : p === "salon" ? 25 : 35)) / 40) - c.missed * 0.25) : 0, clean = 1 - Math.min(1, shop.mess.length / 5);
  const go = (now: number, to: number) => Math.max(LOW, now + (to - now) * (to > now ? 0.09 : 0.05));
  shop.quick = go(shop.quick, quick); shop.clean = go(shop.clean, clean);
}
/** Ce qu'il manque pour qu'un lieu tourne tout seul : un caissier, un soigneur par étage occupé, un agent d'entretien. */
export function missing(g: Game, p: Place): Pad[] {
  const need = ["caissier", "menage", ...[0, 1, 2].filter((f) => mySlots(g, p, f).length).map((f) => `${f || ""}soigneur`)];
  return need.map((x) => key(p, x)).filter((id) => !has(g, id)).map((id) => PAD[id]);
}

/** Peut-on débloquer cette zone ? Un nouveau lieu demande un caissier dans le dernier ouvert ; mieux vaut attendre qu'il tourne tout seul. */
function allowed(built: string[], p: Pad) {
  if (built.includes(p.id)) return false;
  if (p.kind === "place") { const mine = myPlaces({ built }); return built.includes(key(mine[mine.length - 1], "caissier")); }
  return built.includes(p.place) && p.after.every((a) => built.includes(a));
}
const costIn = (built: string[], p: Pad) => { const mine = myPlaces({ built }); return p.kind === "place" ? OPENING[Math.max(1, mine.length)] : Math.round((p.cost * LATER[Math.max(0, mine.indexOf(p.place))]) / 10) * 10; };
export const padCost = (g: Game, p: Pad) => costIn(g.built, p);
export const openPads = (g: Game) => PADS.filter((p) => allowed(g.built, p));
export const myCap = (g: Game) => 3 + g.up.cap;
const staffCap = (g: Game) => 2 + g.up.staff;
export const mySpeed = (g: Game) => 4.8 + g.up.speed * 0.45;
const staffSpeed = (g: Game) => 3 + g.up.staff * 0.4;
/** Le lieu tourne sans le joueur : caissier, soigneur et agent d'entretien au rez-de-chaussée. Seuls ces lieux font monter les prix. */
export const alone = (g: Game, p: Place) => ["caissier", "soigneur", "menage"].every((x) => has(g, key(p, x)));
export const priceOf = (g: Game, id: string) => Math.round(SLOT[id].price * (1 + own(g, SLOT[id].place, "prix") * 0.25) * FAME[Math.max(0, myPlaces(g).filter((p) => alone(g, p)).length - 1)]);

/* --- murs, meubles et chemins --- */

/** Le lieu ouvert où se trouve un point (null : dans la rue). */
export const placeAt = (g: Game, x: number, z: number): Place | null => myPlaces(g).find((p) => { const s = SITES[p]; return x > s.x0 && x < roomEdge(g, p) && z > s.n && z < s.s; }) ?? null;
export const penBox = (id: string): Box => (SLOT[id].kind === "yard" ? { x: SLOT[id].x, z: SLOT[id].z, w: YARD.w, d: YARD.d } : { x: SLOT[id].x, z: PEN.z, w: PEN.w, d: PEN.d }), shelfBox = (id: string): Box => (SLOT[id].kind === "cafe" ? { x: SLOT[id].x, z: 3, w: CAFE.size, d: 5.6 } : { x: SLOT[id].x, z: SHELF.z, w: SHELF.w, d: SHELF.d }), tableBox = (id: string): Box => ({ x: SLOT[id].x, z: TABLE.z, w: SLOT[id].w, d: SLOT[id].d });
/** Ce qui bloque le passage. */
const boxes = (s: Slot): Box[] => (s.kind === "care" ? [tableBox(s.id)] : s.kind === "yard" ? [penBox(s.id)] : s.kind === "cafe" ? [penBox(s.id), ...CAFE.tables.map((z) => ({ x: s.x, z, w: CAFE.size, d: CAFE.size }))] : [penBox(s.id), shelfBox(s.id)]);
/** Place `i` d'une table de soin (x, z du maître) ou du café. */
export const seatOf = (s: Slot, i: number): [number, number] => (s.kind === "cafe" ? [s.x + (i % 2 ? CAFE.seat : -CAFE.seat), CAFE.tables[i >> 1]] : [petX(s, i), TABLE.z - s.d / 2 - 0.7]);
/** Où l'animal est installé, sur une table à plusieurs places. */
export const petX = (s: Slot, i: number) => s.x + (i - (s.seats - 1) / 2) * 2.6;
/** Escalier (rez-de-chaussée ↔ 1er) et ascenseur (tous les étages) : meubles et points d'accès. */
export const stairs = (p: Place) => { const s = SITES[p], x = s.stairs!; return { box: { x, z: s.n + 3.2, w: 1.4, d: 3 } as Box, low: [x, s.n + 5.4] as const, high: [x, s.n + 1] as const }; };
export const lift = (p: Place) => { const s = SITES[p], x = s.lift!; return { box: { x, z: s.n + 1.2, w: 1.6, d: 1.7 } as Box, spot: [x, s.n + 3] as const }; };

/** Bancs autour de la fontaine de l'animalerie ; vitres entre la salle du 2e étage et la terrasse, puis arbre à chat. */
export const BENCHES: Box[] = [15, 24].map((x) => ({ x, z: 6.4, w: 2.8, d: 0.9 })), GLASS: Box[] = [{ x: CAFE.x, z: -5.9, w: 0.3, d: 6 }, { x: CAFE.x, z: 7, w: 0.3, d: 3.8 }, { x: 27, z: 7.9, w: 1.4, d: 1.4 }];
type World = { n: number; lists: Box[][]; grids: Uint8Array[] };
const solids = new WeakMap<string[], World>();
const CELL = 0.5, GX = -12, GZ = -9, NX = 180, NZ = 114;
function world(g: Game) {
  const old = solids.get(g.built);
  if (old && old.n === g.built.length) return old;
  const lists: Box[][] = [[], [], []];
  for (const p of myPlaces(g)) {
    const s = SITES[p], n = floors(g, p);
    for (const d of desks(g, p)) lists[d.f].push({ ...s.cash, x: d.x });
    lists[0].push({ x: s.coins.x - 1.3, z: s.cash.z + 1.9, w: 1, d: 1.6 });
    if (has(g, key(p, "fontaine"))) { lists[0].push({ ...s.fountain, w: 2, d: 2 }); if (p === "animalerie") lists[0].push(...BENCHES); }
    for (const id in DECOR) if (has(g, id) && PAD[id].place === p) for (const f of DECOR[id].f) if (f < n) lists[f].push(DECOR[id].box);
    if (p === "animalerie" && n > CAFE.f) lists[CAFE.f].push(...GLASS);
    if (s.house) {
      const h = s.house, x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, gap = h.x + DOORWAY, wall = (a: number, b: number) => ({ x: (a + b) / 2, z: h.z + h.d / 2, w: b - a, d: 0.3 });
      lists[0].push({ x: x0, z: h.z, w: 0.3, d: h.d }, { x: x1, z: h.z, w: 0.3, d: h.d }, wall(x0, gap - 1.3), wall(gap + 1.3, x1));
    }
    if (n > 1) lists[0].push(stairs(p).box), lists[1].push(stairs(p).box);
    for (let f = 0; f < n; f++) { lists[f].push(s.depot); if (hasLift(g, p)) lists[f].push(lift(p).box); }
  }
  for (const s of mySlots(g)) lists[s.f].push(...boxes(s));
  const w: World = { n: g.built.length, lists, grids: lists.map((list, f) => { const grid = new Uint8Array(NX * NZ); if (list.length) for (let i = 0; i < NX * NZ; i++) grid[i] = blocked(g, list, GX + (i % NX) * CELL, GZ + Math.floor(i / NX) * CELL, f, 0.4) ? 1 : 0; return grid; }) };
  solids.set(g.built, w);
  return w;
}
function blocked(g: Game, list: Box[], x: number, z: number, f: number, r: number) {
  let room = false;
  for (const p of myPlaces(g)) {
    const s = SITES[p], edge = roomEdge(g, p);
    if (x < s.x0 - r || x > edge + r || z < s.n - r || z > s.s + r) continue;
    const west = s.door.x === s.x0, gate = f === 0 && Math.abs(west ? z - s.door.z : x - s.door.x) <= 1.3 && Math.abs(west ? x - s.door.x : z - s.door.z) < r + 0.3;
    if (!gate && (x < s.x0 + 0.3 + r || x > edge - 0.3 - r || z < s.n + 0.3 + r || z > s.s - 0.3 - r)) return true;
    room = true;
  }
  if (!room) {
    if (f || x < STREET.left) return true;
    const north = z > 9 && z < STREET.north && x < STREET.right, south = z > STREET.south && z < 31 - r && x < STREET.right, cross = z >= STREET.north && z <= STREET.south && Math.abs(x - STREET.crossing) < STREET.half;
    const over = x >= STREET.right && x <= STREET.far && Math.abs(z - STREET.gate) < STREET.half, east = x > STREET.far && x < 43 - r && z > STREET.top && z < STREET.bottom;
    if (!north && !south && !cross && !over && !east) return true;
  }
  return list.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
}
/** L'entrée de la maison de l'élevage est entre les deux caisses. */
export const DOORWAY = -0.8;
/** Dans la maison, près des caisses : c'est là qu'on remet l'animal au client. */
const indoors = (p: Place, a: Agent) => { const h = SITES[p].house; return !!h && Math.abs(a.x - h.x) < h.w / 2 && a.z > h.z - h.d / 2 && a.z < h.z + 2; };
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
/** Clients de l'élevage arrivés devant un box, dont personne ne s'occupe. */
const callers = (g: Game, id: string) => g.shops[SLOT[id].place]!.clients.filter((c) => c.state === "shop" && c.want[0] === id && !c.moving && !c.path.length && Math.hypot(c.x - SLOT[id].x, c.z - SLOT[id].z) < 5);
/** Animaux de l'élevage qu'on est en train d'amener à la caisse. */
const leading = (a: Agent) => a.carry.filter((c) => SLOT[c]?.kind === "yard");
/** Combien on peut encore prendre : la place dans la vitrine, moins ce que le joueur et les employés ont déjà en main. */
export function roomFor(g: Game, id: string) {
  if (SLOT[id].kind === "yard") return callers(g, id).length;
  const held = [g.me, ...g.shops[SLOT[id].place]!.staff].reduce((n, a) => n + a.carry.filter((c) => c === id).length, 0);
  return Math.max(0, shelfMax(id) - g.shelf[id] - held);
}
/** Pareil pour les sacs de croquettes ou le shampoing : ce que les gamelles (ou les tables) de l'étage peuvent recevoir. */
export function sacksFor(g: Game, p: Place, f: number) {
  const feed = SITES[p].feed, who: Agent[] = [...g.shops[p]!.staff, ...(placeAt(g, g.me.x, g.me.z) === p ? [g.me] : [])];
  const held = who.reduce((n, a) => n + (a.f === f ? a.carry.filter((c) => c === feed).length : 0), 0);
  return Math.max(0, mySlots(g, p, f).reduce((n, s) => n + (auto(s) ? 0 : Math.floor((PEN.food - g.pens[s.id].food) / PEN.sack)), 0) - held);
}
/** Prend ou pose un objet à portée ; `only` : seulement à cet endroit (employés). */
function hands(g: Game, a: Agent, p: Place, cap: number, dt: number, only?: string) {
  a.t -= dt;
  if (a.t > 0) return;
  if (a === g.me && g.back.lock) cap = 0; // on vient de reposer : on ne reprend rien
  const feed = SITES[p].feed, note = (k: "take" | "drop") => { if (a === g.me) g.events.push({ k, x: a.x, z: a.z }); };
  const done = (k: "take" | "drop") => { a.t = 0.16; note(k); };
  const drop = (i: Item) => { a.carry.splice(a.carry.lastIndexOf(i), 1); done("drop"); };
  for (const slot of mySlots(g, p, a.f)) {
    const { id: s, kind } = slot;
    if (kind === "yard") {
      const b = g.pens[s]; if (!reach(a, penBox(s), 1.4)) continue;
      if ((!only || only === "pen:" + s) && a.carry.includes(feed) && b.food <= PEN.food - PEN.sack) { b.food += PEN.sack; return drop(feed); }
      // un animal à la fois et par client : un employé n'en amène qu'un
      const c = callers(g, s)[0];
      if (c && (!only || only === "sell:" + s) && a.carry.length < (a === g.me ? cap : 1) && b.ready > 0) { b.ready--; a.carry.push(s); c.state = "follow"; c.by = a; c.wait = 0; return done("take"); }
      continue;
    }
    if (kind !== "care" && (!only || only === "shelf:" + s) && a.carry.includes(s) && g.shelf[s] < shelfMax(s) && reach(a, shelfBox(s))) { g.shelf[s]++; return drop(s); }
    if (reach(a, kind === "care" ? tableBox(s) : penBox(s))) {
      const b = g.pens[s];
      if (!auto(slot) && (!only || only === "pen:" + s) && a.carry.includes(feed) && b.food <= PEN.food - PEN.sack) { b.food += PEN.sack; return drop(feed); }
      if ((!only || only === "pick:" + s) && a.carry.length < cap && b.ready > 0 && roomFor(g, s) > 0) { b.ready--; a.carry.push(s); return done("take"); }
    }
  }
  if ((!only || only.startsWith("depot")) && a.carry.length < cap && reach(a, SITES[p].depot) && !a.carry.some((c) => c !== feed) && sacksFor(g, p, a.f) > 0) { a.carry.push(feed); a.t = 0.28; note("take"); }
}

/** Immobile 2 s là où on l'a pris : on repose ce qu'on porte. Attendre le prochain petit d'un enclos ne compte pas. */
export const BACK = 2;
function putBack(g: Game, p: Place | null, dt: number) {
  const me = g.me, b = g.back, here: Record<string, boolean> = {};
  // la réserve reprend aussi ce qui vient d'un autre lieu (croquettes ou shampoing)
  const item = (id: string) => (id === "depot" ? me.carry.find((c) => FEEDS.includes(c)) ?? "" : id), box = (id: string) => (id === "depot" ? SITES[p!].depot : penBox(id));
  if (p) for (const id of ["depot", ...mySlots(g, p, me.f).filter(shown).map((s) => s.id)]) if (reach(me, box(id))) here[id] = b.here[id] ?? me.carry.includes(item(id));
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
  const waits = !!q && !here[at] && me.carry.length < myCap(g) && roomFor(g, at) > 0 && (q.ready > 0 || q.food >= 1 || auto(SLOT[at]));
  if (!at || me.moving || waits || me.carry.length !== b.n) b.t = 0; else b.t += dt;
  b.n = me.carry.length;
  if (b.t >= BACK) { b.lock = at; b.t = 0; }
}

/** Clients installés à une table de soin, prêts pour le soin. */
const seated = (g: Game, id: string) => { const s = SLOT[id]; return g.shops[s.place]!.clients.filter((c) => { if (c.at !== id || c.ride || c.f !== s.f) return false; const [x, z] = seatOf(s, c.seat); return Math.hypot(c.x - x, c.z - z) < 0.2; }); };
/** Le prochain trajet utile de quelqu'un qui porte, dans un lieu (et à un étage) : employés, conseils au joueur, joueur automatique des essais. */
export function errand(g: Game, a: Agent, cap: number, p: Place, f?: number, others: string[] = [], only?: Slot["kind"]): string | null {
  const post = (goal: string) => goal.replace(/^(pen|pick|care|sell):/, "post:"), taken = others.map(post);
  // un poste, c'est un enclos ou une table, quoi qu'on y fasse : une seule personne à la fois
  const mine = mySlots(g, p, f).filter((s) => !only || s.kind === only), free = (goal: string) => !taken.includes(post(goal)), feed = SITES[p].feed;
  const thing = a.carry.find((c) => !FEEDS.includes(c)), hungry = mine.filter((s) => !auto(s) && g.pens[s.id].food <= PEN.food - PEN.sack).sort((x, y) => g.pens[x.id].food - g.pens[y.id].food);
  if (thing && SLOT[thing].kind === "yard") return "till:" + SLOT[thing].place;
  if (thing) { const goal = "shelf:" + (mine.find((s) => a.carry.includes(s.id) && g.shelf[s.id] < shelfMax(s.id))?.id ?? thing); return free(goal) ? goal : null; }
  if (a.carry.length) { if (!hungry.length || !a.carry.includes(feed)) { a.carry = []; return null; } const s = hungry.find((s) => free("pen:" + s.id)); return s ? "pen:" + s.id : null; }
  const wanted = (id: string) => g.shops[p]!.clients.reduce((n, c) => n + c.want.filter((w) => w === id).length, 0);
  const jobs = [
    ...mine.filter((s) => s.kind === "care" && g.pens[s.id].food >= 1 && seated(g, s.id).length).map((s) => ({ goal: "care:" + s.id, v: 5 + seated(g, s.id).length + s.price / 20 })),
    ...mine.filter((s) => s.kind === "yard" && g.pens[s.id].ready > 0 && callers(g, s.id).length).map((s) => ({ goal: "sell:" + s.id, v: 5 + callers(g, s.id).length + s.price / 100 })),
    ...mine.filter((s) => shown(s) && g.pens[s.id].ready > 0 && roomFor(g, s.id) > 0).map((s) => ({ goal: "pick:" + s.id, v: (shelfMax(s.id) - g.shelf[s.id]) * 0.5 + wanted(s.id) + Math.min(cap, g.pens[s.id].ready, roomFor(g, s.id)) })),
    // à la réserve, un seul à la fois : ils se relaient au lieu de marcher ensemble
    ...hungry.filter((s) => sacksFor(g, p, s.f) > 0).map((s) => ({ goal: `depot:${p}:${s.f}`, v: g.pens[s.id].food < 2 ? 9 : 2 })),
  ].filter((j) => free(j.goal)).sort((x, y) => y.v - x.v);
  return jobs[0]?.goal ?? null;
}
/** Où se placer pour un trajet : x, z, étage. */
export function spotOf(goal: string): [number, number, number] {
  const [k, id, f] = goal.split(":");
  if (k === "depot") { const { depot } = SITES[id as Place]; return [depot.x + 1.6, depot.z, Number(f)]; }
  if (k === "till") { const h = SITES[id as Place].house!; return [h.x + DOORWAY, h.z, 0]; }
  const s = SLOT[id];
  if (s.kind === "yard") return [s.x + (k === "pen" ? -1.8 : 1.6), s.z + 2.6, s.f];
  if (s.kind === "care") return [s.x + (k === "pen" ? -0.8 : 0.3), TABLE.z + s.d / 2 + 0.75, s.f];
  if (s.kind === "cafe" && k === "shelf") return [s.x, 3, s.f];
  return k === "shelf" ? [s.x, SHELF.z - 1.4, s.f] : [s.x + (k === "pen" ? -0.8 : 0.6), PEN.z + 2.2, s.f];
}

/** Où attend un employé sans travail, loin des postes et des autres. */
export function restOf(p: Place, a: { kind: string; home: number; desk: number }): [number, number] {
  if (a.kind === "serveur") return [22.1, -1.6];
  if (p === "elevage") return [51.2 + a.desk * 2.3, 17.6];
  return p === "salon" ? [[[2.7, 7.7], [7.4, 12.8], [3, 10.4]][a.home][a.desk], 46.1] : [[1.5, 9.2][a.desk], -1.6];
}
function keeper(g: Game, p: Place, a: Staff, dt: number) {
  const cap = staffCap(g), feed = SITES[p].feed;
  const done = (goal: string) => { const [k, id] = goal.split(":"), b = g.pens[id]; return k === "till" ? !leading(a).length : k === "sell" ? !b.ready || !callers(g, id).length || a.carry.length > 0 : k === "depot" ? a.carry.length >= cap || !sacksFor(g, p, Number(goal.split(":")[2])) : k === "pick" ? a.carry.length >= cap || !b.ready || !roomFor(g, id) : k === "care" ? !seated(g, id).length || b.food < 1 : k === "pen" ? !a.carry.includes(feed) || b.food > PEN.food - PEN.sack : !a.carry.includes(id) || g.shelf[id] >= shelfMax(id); };
  if (!a.ride && (!a.goal || done(a.goal))) {
    const others = g.shops[p]!.staff.filter((o) => o !== a).map((o) => o.goal);
    // toujours à son étage ; le serveur ne s'occupe que du café
    a.goal = errand(g, a, cap, p, a.home, others, a.kind === "serveur" ? "cafe" : undefined) ?? "";
  }
  // rien à faire : il attend à l'écart, chacun à sa place, au lieu de gêner devant un poste
  if (!a.goal) { const [x, z] = restOf(p, a); if (walk(g, a, x, z, a.home, staffSpeed(g), dt)) a.h = 0; return; }
  // côte à côte plutôt que l'un sur l'autre
  const [x, z, f] = spotOf(a.goal), side = a.desk * 0.7 - 0.35;
  if (walk(g, a, a.goal.startsWith("depot") || a.goal.startsWith("till") ? x : x + side, a.goal.startsWith("depot") ? z + side : z, f, staffSpeed(g), dt)) { a.h = a.goal.startsWith("shelf") || a.goal.startsWith("till") ? 0 : a.goal.startsWith("depot") ? -Math.PI / 2 : Math.PI; hands(g, a, p, cap, dt, a.goal); }
}

/** Après ce temps devant un rayon vide ou une table sans personne, le client renonce. */
const PATIENCE = 45, QUEUE = 75;
const unline = (shop: Shop, c: Client) => { const q = shop.queues[c.desk]; if (q?.includes(c.id)) q.splice(q.indexOf(c.id), 1); c.desk = ""; };
function line(g: Game, p: Place, c: Client) { const shop = g.shops[p]!; unline(shop, c); c.desk = pickDesk(g, p, c.f).id; (shop.queues[c.desk] ??= []).push(c.id); }
function client(g: Game, p: Place, c: Client, dt: number) {
  const site = SITES[p], shop = g.shops[p]!, speed = 2.6;
  if (c.state === "follow") {
    // il suit la personne qui amène son animal, jusque dans la maison
    const a = c.by!; c.wait += dt; c.t -= dt;
    if (indoors(p, a)) { a.carry.splice(a.carry.indexOf(c.want[0]), 1); c.carry = [c.want[0]]; c.bill = priceOf(g, c.want[0]); c.want = []; c.by = null; c.wait = 0; c.state = "queue"; line(g, p, c); if (a === g.me) g.events.push({ k: "drop", x: a.x, z: a.z }); return; }
    if (c.wait > 90) { a.carry.splice(a.carry.indexOf(c.want[0]), 1); g.pens[c.want[0]].ready++; c.by = null; c.missed++; c.state = "out"; rate(shop, c, p); return; }
    if (c.t <= 0 && placeAt(g, a.x, a.z) === p && Math.hypot(a.x - c.x, a.z - c.z) > 1.7) { c.t = 0.4; c.dest = [a.x, a.z]; }
    if (c.dest && Math.hypot(a.x - c.x, a.z - c.z) > 1.4) walk(g, c, c.dest[0], c.dest[1], 0, mySpeed(g), dt); else c.moving = false;
    return;
  }
  if (c.state === "shop" && site.house && c.want.length) {
    const s = SLOT[c.want[0]];
    if (walk(g, c, s.x + ((c.id % 3) - 1.4) * 1.3, s.z + 3.3, 0, speed, dt)) { c.h = Math.PI; c.wait += dt; c.lost += dt; }
    if (c.wait > PATIENCE + 20) { c.want = []; c.missed++; }
    return;
  }
  if (c.state === "shop") {
    if (!c.want.length) { if (c.bill) { c.state = "queue"; c.wait = 0; line(g, p, c); } else { c.state = "out"; rate(shop, c, p); } return; }
    const waited = c.wait;
    if (p === "salon") {
      if (!c.at) { const id = c.want.find((w) => g.pens[w].who.includes(0)); if (id) { c.at = id; c.seat = g.pens[id].who.indexOf(0); g.pens[id].who[c.seat] = c.id; c.busy = c.wait = 0; } }
      if (!c.at) { if (walk(g, c, site.cash.x + (c.id % 6) * 1.4, 39, 0, speed, dt)) { c.h = 0; c.wait += dt; } c.lost += Math.max(0, c.wait - waited); if (c.wait > PATIENCE) { c.want.pop(); c.missed++; c.wait = 0; } return; }
      if (walk(g, c, ...seatOf(SLOT[c.at], c.seat), SLOT[c.at].f, speed, dt)) { c.h = 0; if (!c.busy) c.wait += dt; }
      c.lost += Math.max(0, c.wait - waited);
      if (c.wait > PATIENCE) { c.want.splice(c.want.indexOf(c.at), 1); g.pens[c.at].who[c.seat] = 0; c.at = ""; c.wait = 0; c.missed++; }
      return;
    }
    if (c.at) return sip(g, c, speed, dt);
    const full = c.want.filter((s) => g.shelf[s] > 0), need = full.find((s) => SLOT[s].f === c.f) ?? full[0] ?? c.want.find((s) => SLOT[s].f === c.f) ?? c.want[0];
    if (SLOT[need].kind === "cafe") {
      const taken = shop.clients.filter((o) => o.at === need).map((o) => o.seat), seat = [0, 1, 2, 3].find((i) => !taken.includes(i));
      if (seat !== undefined) { c.at = need; c.seat = seat; c.busy = c.wait = 0; return; }
      if (walk(g, c, SLOT[need].x + ((c.id % 3) - 1) * 0.9, -2.6, CAFE.f, speed, dt)) { c.wait += dt; c.lost += dt; }
      if (c.wait > PATIENCE) { c.want.splice(c.want.indexOf(need), 1); c.wait = 0; c.missed++; }
      return;
    }
    if (walk(g, c, SLOT[need].x + ((c.id % 3) - 1) * 0.95, SHELF.z + 1.45, SLOT[need].f, speed, dt)) {
      c.h = Math.PI; c.wait += dt; c.lost += dt; c.t -= dt;
      if (c.t <= 0 && g.shelf[need] > 0) { g.shelf[need]--; c.want.splice(c.want.indexOf(need), 1); c.carry.push(need); c.bill += priceOf(g, need); c.t = 0.45; c.wait = 0; }
      else if (c.wait > PATIENCE) { c.want.splice(c.want.indexOf(need), 1); c.wait = 0; c.missed++; }
    }
  } else if (c.state === "queue") {
    const all = desks(g, p), d = all.find((x) => x.id === c.desk)!;
    // plus personne à cette caisse et une autre est tenue : on y va
    if (!kept(g, p, d) && all.some((x) => x !== d && kept(g, p, x))) return line(g, p, c);
    const i = shop.queues[d.id].indexOf(c.id), row = Math.floor(i / site.row);
    if (walk(g, c, d.x + (i % site.row) * 1.15, d.z - 1.25 - row * 1.1, d.f, speed, dt)) { c.h = i ? -Math.PI / 2 : 0; c.wait += dt; c.lost += dt; }
    // trop d'attente : il repose tout et s'en va sans payer (jamais pendant les premiers pas)
    if (c.wait > QUEUE && g.served >= 5) { unline(shop, c); for (const x of c.carry) if (SLOT[x].kind === "yard") g.pens[x].ready++; else if (g.shelf[x] < shelfMax(x)) g.shelf[x]++; c.carry = []; c.bill = 0; c.state = "out"; rate(shop, c, p); }
  } else if (walk(g, c, ...site.ends[c.id % 2], 0, speed, dt)) shop.clients.splice(shop.clients.indexOf(c), 1);
}
/** Au café : il s'assoit, attend sa commande, la savoure, puis libère la place. */
function sip(g: Game, c: Client, speed: number, dt: number) {
  const id = c.at, [x, z] = seatOf(SLOT[id], c.seat);
  if (!walk(g, c, x, z, SLOT[id].f, speed, dt)) return;
  c.h = c.seat % 2 ? -Math.PI / 2 : Math.PI / 2;
  const leave = () => { c.want.splice(c.want.indexOf(id), 1); c.at = ""; c.wait = 0; };
  if (c.busy > 0) { c.busy -= dt; if (c.busy <= 0) { c.busy = 0; leave(); } }
  else if (g.shelf[id] > 0) { g.shelf[id]--; c.bill += priceOf(g, id); c.busy = CAFE.sip; c.wait = 0; }
  else { c.wait += dt; c.lost += dt; if (c.wait > PATIENCE) { c.missed++; leave(); } }
}
/** Les tables du salon : le soin avance quand quelqu'un s'en occupe et qu'il reste du shampoing. */
function care(g: Game, dt: number) {
  for (const s of mySlots(g, "salon")) {
    const b = g.pens[s.id], on = seated(g, s.id);
    if (!on.length) continue;
    const worked = (g.me.f === s.f && !g.me.ride && reach(g.me, tableBox(s.id))) || g.shops.salon!.staff.some((w) => w.goal === "care:" + s.id && !w.moving && !w.ride && w.f === s.f);
    if (!worked || b.food < 1) continue;
    // grande table : tous ceux qui y sont avancent en même temps
    for (const c of on) {
      c.busy += dt * (1 + own(g, "salon", "soin") * 0.3);
      if (c.busy < s.time || b.food < 1) continue;
      g.events.push({ k: "drop", x: petX(s, c.seat), z: TABLE.z, f: s.f });
      b.food--; b.who[c.seat] = 0; c.at = ""; c.busy = c.wait = 0; c.clean++; c.bill += priceOf(g, s.id); c.want.splice(c.want.indexOf(s.id), 1);
    }
  }
}

function till(g: Game, p: Place, dt: number) {
  const shop = g.shops[p]!;
  for (const d of desks(g, p)) {
    const q = shop.queues[d.id], c = q?.length ? shop.clients.find((x) => x.id === q[0]) : undefined;
    if (!c || c.f !== d.f || c.moving || Math.hypot(c.x - d.x, c.z - d.z + 1.25) > 0.2 || !(shop.staff.some((s) => s.kind === "caissier" && s.home === d.f && s.desk === d.i && !s.moving && !s.ride) || byMe(g, d))) continue;
    shop.pay[d.id] = (shop.pay[d.id] ?? 0) + dt;
    if (shop.pay[d.id] < 0.7 + Math.max(c.carry.length, c.clean) * 0.15) continue;
    shop.pay[d.id] = 0; q.shift(); c.state = "out"; g.served++;
    rate(shop, c, p); const v = Math.round(c.bill * (1 + (p === "salon" ? own(g, p, "plus") * 0.08 * note(shop) : 0)));
    shop.coins += v; g.earned += v; g.rate += v * 0.5; g.events.push({ k: "sale", x: d.x, z: d.z, f: d.f, v });
  }
}

export const maxClients = (g: Game, p: Place) => { const n = mySlots(g, p).reduce((k, s) => k + s.seats, 0); return p === "salon" ? Math.min(16, 2 + Math.round(n * 1.5)) : p === "elevage" ? 3 + n + own(g, p, "plus") : Math.min(26, 2 + n * 2) + (has(g, key(p, "fontaine")) ? 4 : 0); };
/** Fontaine et grandes décorations : elles attirent du monde. */
const charm = (g: Game, p: Place) => (has(g, key(p, "fontaine")) ? 0.4 : 0) + Object.keys(DECOR).filter((id) => PAD[id].place === p && has(g, id)).length * 0.2;
/** Ce qui arrive quand une zone est payée. */
export function build(g: Game, id: string) {
  const p = PAD[id], fresh = p.kind === "place" ? SITES[p.place].first : p.kind === "slot" ? id : "";
  g.built = [...g.built, ...(p.kind === "place" ? [id, fresh] : [id])];
  delete g.paid[id];
  if (p.kind === "place") g.shops[p.place] = { coins: 0, staff: [], clients: [], queues: {}, pay: {}, mess: [], spawn: 2, clean: NOTE, quick: NOTE };
  if (fresh) { g.pens[fresh] = bay(SLOT[fresh]); if (shown(SLOT[fresh])) g.shelf[fresh] = 0; }
  hire(g, id);
  if (g.goto === id) g.goto = null;
  g.events.push({ k: "build", x: p.x, z: p.z, f: p.f });
}
function hire(g: Game, id: string) {
  const p = PAD[id];
  if (p && (p.kind === "caissier" || p.kind === "soigneur" || p.kind === "serveur" || p.kind === "menage")) g.shops[p.place]!.staff.push({ ...agent(p.x, p.z, p.f), kind: p.kind, goal: "", home: p.f, desk: Number(/\d$/.exec(id)?.[0] ?? 1) - 1 });
}
/** Celles d'une boutique ne s'achètent que dedans. */
export const upHere = (g: Game, u: Up) => !UPS[u].place || placeAt(g, g.me.x, g.me.z) === UPS[u].place;
export function buyUp(g: Game, u: Up) {
  const c = upCost(u, g.up[u]);
  if (g.up[u] >= UP_MAX || g.money < c || !upHere(g, u)) return false;
  g.money -= c; g.up[u]++; g.events.push({ k: "build", x: g.me.x, z: g.me.z, f: g.me.f });
  return true;
}

function run(g: Game, p: Place, dt: number) {
  const site = SITES[p], shop = g.shops[p]!, me = g.me, mine = mySlots(g, p);
  shop.spawn -= dt;
  if (shop.spawn <= 0 && shop.clients.length < maxClients(g, p)) {
    shop.spawn = (4.5 + rnd(g) * 3) / (1 + mine.length * 0.22 + charm(g, p)) / crowd(shop) * (p === "elevage" ? 1.4 : 1) / (p === "elevage" ? 1 + own(g, p, "plus") * 0.12 : 1);
    const n = p === "elevage" ? 1 : 1 + Math.floor(rnd(g) * Math.min(3, 1 + mine.length * 0.7) + (p === "animalerie" ? own(g, p, "plus") * 0.4 : 0)), id = ++g.count, want = Array.from({ length: n }, () => mine[Math.floor(rnd(g) * mine.length)].id);
    shop.clients.push({ ...agent(...site.ends[1 - (id % 2)]), id, look: Math.floor(rnd(g) * 1000), want: p === "salon" ? [...new Set(want)] : want, state: "shop", wait: 0, bill: 0, pet: p === "salon" ? GUESTS[Math.floor(rnd(g) * GUESTS.length)] : "", clean: 0, at: "", seat: 0, busy: 0, desk: "", by: null, lost: 0, missed: 0 });
  }
  for (const c of [...shop.clients]) client(g, p, c, dt);
  till(g, p, dt);
  // saletés : de temps en temps après un client, au rez-de-chaussée
  if (g.served >= 6 && shop.mess.length < 6 && rnd(g) < dt * 0.02 * Math.min(4, shop.clients.length)) shop.mess.push({ id: ++g.count, x: site.x0 + 3 + rnd(g) * (roomEdge(g, p) - site.x0 - 5), z: (p === "salon" ? 39.4 : p === "elevage" ? 16.2 : 2.9) + rnd(g) * 0.8, t: 0 });
  const clean = (a: Agent) => { if (a.f === 0) for (const m of shop.mess) if (Math.hypot(m.x - a.x, m.z - a.z) < 1.1) { m.t += dt; if (m.t > 0.45) { shop.mess.splice(shop.mess.indexOf(m), 1); if (a === me) { const v = 2 + mine.length * 2; g.money += v; g.events.push({ k: "clean", x: m.x, z: m.z, v }); } } return; } };
  clean(me);
  for (const s of shop.staff) {
    if (s.kind === "caissier") { if (walk(g, s, site.tills[s.desk], site.cash.z + 1.4, s.home, 3, dt)) s.h = Math.PI; }
    else if (s.kind !== "menage") keeper(g, p, s, dt);
    else { const m = shop.mess[0]; if (walk(g, s, m?.x ?? (p === "salon" ? 12.8 : p === "elevage" ? 57 : site.cash.x + 15), m?.z ?? (p === "salon" ? 46.1 : p === "elevage" ? 15 : 7), 0, staffSpeed(g), dt)) s.h = Math.PI; clean(s); }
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
  for (const s of mySlots(g)) { const b = g.pens[s.id]; if (s.kind !== "care" && b.ready < (s.kind === "yard" ? YARD.ready : PEN.ready) && (auto(s) || b.food >= 1)) { b.t += dt * (1 + own(g, s.place, "soin") * 0.3); if (b.t >= s.time) { b.t = 0; b.ready++; if (!auto(s)) b.food--; } } }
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
  if (here && !me.moving && !me.carry.length) {
    if (reach(me, SITES[here].depot) && !sacksFor(g, here, me.f)) return { x: me.x, z: me.z, text: here === "salon" ? ["Il y a déjà assez de shampoing partout", "There is already enough shampoo everywhere"] : ["Les gamelles sont déjà bien remplies", "The bowls are already full enough"] };
    const full = mySlots(g, here, me.f).find((s) => shown(s) && g.pens[s.id].ready > 0 && reach(me, penBox(s.id)) && !roomFor(g, s.id));
    if (full) return { x: me.x, z: me.z, text: ["Plus de place dans la vitrine pour l'instant", "No room left on display for now"] };
  }
  if (g.goto) { const { door, name } = SITES[g.goto]; return to(door.x, door.z, 0, [`Suis la flèche : ${name[0]}`, `Follow the arrow: ${name[1]}`]); }
  const rich = openPads(g).sort((a, b) => Number(a.kind === "place") - Number(b.kind === "place")).filter((p) => g.money + 0.01 >= padCost(g, p) - (g.paid[p.id] ?? 0)), pad = rich.find((p) => p.place === here && p.f === me.f) ?? rich.find((p) => p.place === here) ?? rich[0];
  const shaky = myPlaces(g).find((p) => missing(g, p).length);
  if (pad) return to(pad.x, pad.z, pad.f, pad.kind === "place" ? (shaky ? [`Attention : ${SITES[shaky].name[0]} ne tourne pas encore sans toi`, `Careful: ${SITES[shaky].name[1]} can't run without you yet`] : [`Tu peux ouvrir : ${pad.name[0]} !`, `You can open: ${pad.name[1]}!`]) : [`Tu peux débloquer : ${pad.name[0]} !`, `You can unlock: ${pad.name[1]}!`]);
  if (g.served >= 5 || !here) return null;
  const shop = g.shops[here]!, site = SITES[here];
  if (shop.coins >= 10) return to(site.coins.x, site.coins.z, 0, ["Ramasse les pièces !", "Pick up the coins!"]);
  const c = shop.clients.find((x) => x.id === shop.queues["0:0"]?.[0]);
  if (c && !c.moving && !has(g, key(here, "caissier"))) return to(site.cash.x, site.cash.z + 1.4, 0, ["Encaisse les clients derrière la caisse", "Serve customers behind the till"]);
  const goal = errand(g, { ...me, carry: [...me.carry] }, myCap(g), here);
  if (!goal) return null;
  const [k, id] = goal.split(":"), name = SLOT[id]?.name, wash = here === "salon";
  return to(...spotOf(goal), k === "sell" ? [`Un client attend. Va chercher : ${name[0].toLowerCase()}`, `A customer is waiting. Go and get: ${name[1].toLowerCase()}`] : k === "till" ? ["Amène l'animal à la caisse, dans la maison", "Bring the pet to the till, in the house"] : k === "care" ? ["Reste près de la table pour t'occuper de l'animal", "Stay by the table to look after the pet"] : k === "depot" ? (wash ? ["Prends du shampoing à la réserve", "Take shampoo from the store room"] : ["Prends des croquettes à la réserve", "Take pet food from the store room"]) : k === "pen" ? (wash ? ["Remplis la table de shampoing", "Refill the table with shampoo"] : ["Remplis la gamelle de l'enclos", "Fill the pen's bowl"]) : k === "pick" ? [`Va chercher : ${name[0].toLowerCase()}`, `Go and get: ${name[1].toLowerCase()}`] : SLOT[id]?.kind === "cafe" ? ["Pose-les sur les tables de la terrasse", "Put them on the terrace tables"] : ["Range-les dans la vitrine", "Put them on display"]);
}

/* --- sauvegarde --- */

export type Save = { v: 3; at: number; money: number; /** dans l'ordre des achats */ built: string[]; paid: Record<string, number>; up: Record<Up, number>; pens: Record<string, [number, number]>; shelf: Record<string, number>; served: number; time: number; earned: number; rate: number; here: Place; /** propreté et rapidité de chaque lieu */ notes: Partial<Record<Place, [number, number]>> };
/** Part des zones débloquées ; le premier lieu, offert, ne compte pas. */
export const progress = (built: string[]) => Math.max(0, Math.round(((built.filter((id) => PAD[id]).length - 1) / (PADS.length - 1)) * 100));
export function toSave(g: Game, at = Date.now()): Save {
  const coins = myPlaces(g).reduce((n, p) => n + g.shops[p]!.coins, 0);
  return { v: 3, at, money: Math.floor(g.money + coins), built: g.built, paid: g.paid, up: g.up, pens: Object.fromEntries(mySlots(g).map((s) => [s.id, [g.pens[s.id].food, g.pens[s.id].ready]])), shelf: g.shelf, served: g.served, time: Math.round(g.time), earned: Math.round(g.earned), rate: Math.round(g.rate), here: placeAt(g, g.me.x, g.me.z) ?? myPlaces(g)[0], notes: Object.fromEntries(myPlaces(g).map((p) => [p, [Math.round(g.shops[p]!.clean * 100) / 100, Math.round(g.shops[p]!.quick * 100) / 100]])) };
}
/** Avant les étages et les trois lieux (v1) : chaque achat devient son équivalent ; chats et chiens déménagent à l'élevage, ouvert d'office. */
const OLD: Record<string, string[]> = { hamster: ["nourriture"], caissier: ["a.caissier"], poisson: ["rouge"], soigneur: ["a.soigneur"], agrandir: ["a.agrandir"], menage: ["a.menage"], perroquet: ["cochon"], soigneur2: ["accessoire"], chat: ["elevage", "tigre"], fontaine: ["belier"], chien: ["husky", "e.caissier", "e.soigneur"], soigneur3: ["a.etage1", "canari", "a.1soigneur"] };
function upgrade(r: Record<string, unknown>) {
  const built = Array.isArray(r.built) ? r.built : [], paid = Object.values((r.paid ?? {}) as Record<string, unknown>).reduce((n: number, v) => n + num(v, 2e4), 0);
  return { ...r, built: ["animalerie", ...Object.keys(OLD).flatMap((id) => (built.includes(id) ? OLD[id] : []))], paid: {}, money: num(r.money, 1e9) + paid, pens: {}, shelf: {}, here: "animalerie" };
}
/** Avant les deux caisses et les deux soigneurs par étage (v2) : chaque employé garde son étage. */
const MOVED: Record<string, string[]> = { "a.soigneur2": ["a.1soigneur"], "a.soigneur3": ["a.2soigneur"], "s.soigneur2": ["s.1soigneur"], "s.soigneur3": ["s.2soigneur"], "e.soigneur3": ["e.caisse2", "e.caissier2"] };
function settle(r: Record<string, unknown>) {
  const paid = { ...(r.paid as object) } as Record<string, unknown>; let back = 0; for (const id of Object.keys(MOVED)) { back += num(paid[id], 2e5); delete paid[id]; }
  return { ...r, paid, money: num(r.money, 1e9) + back, built: (r.built as unknown[]).flatMap((id) => (typeof id === "string" && Object.hasOwn(MOVED, id) ? MOVED[id] : [id])) };
}
const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
/** Remet d'aplomb une sauvegarde reçue (navigateur ou stockage) ; null si ce n'en est pas une. */
export function cleanSave(raw: unknown): Save | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || (o.v !== 1 && o.v !== 2 && o.v !== 3) || !Array.isArray(o.built)) return null;
  const r = (o.v === 1 ? upgrade(o) : o.v === 2 ? settle(o) : o) as Partial<Save> & { built: unknown[] }, wish = r.built.filter((x): x is string => typeof x === "string" && Object.hasOwn(PAD, x)), start = wish.find(isPlace);
  if (!start) return null;
  // une zone ne compte que si celles d'avant sont là
  const built: string[] = [start, SITES[start].first];
  for (let again = true; again; ) { again = false; for (const id of wish) if (allowed(built, PAD[id])) { built.push(id, ...(isPlace(id) ? [SITES[id].first] : [])); again = true; } }
  const paid: Save["paid"] = {}, up = {} as Save["up"], pens: Save["pens"] = {}, shelf: Save["shelf"] = {};
  for (const p of PADS) if (!built.includes(p.id)) { const v = num(r.paid?.[p.id], costIn(built, p) - 1); if (v) paid[p.id] = v; }
  // avant les améliorations par boutique, « soins » et « prix » valaient partout : chaque boutique garde le niveau
  const was = (r.up ?? {}) as Record<string, unknown>; for (const u of Object.keys(UPS) as Up[]) up[u] = Math.floor(num(was[u] ?? (u.endsWith(".soin") ? was.pen : u.endsWith(".prix") ? was.price : 0), UP_MAX));
  for (const s of SLOTS) if (built.includes(s.id)) { const q = r.pens?.[s.id], b = bay(s); pens[s.id] = Array.isArray(q) ? [Math.floor(num(q[0], PEN.food)), Math.floor(num(q[1], PEN.ready + 3 + UP_MAX))] : [b.food, b.ready]; if (shown(s)) shelf[s.id] = Math.floor(num(r.shelf?.[s.id], shelfMax(s.id))); }
  const notes: Save["notes"] = {};
  for (const p of myPlaces({ built })) { const q = r.notes?.[p]; notes[p] = Array.isArray(q) ? [Math.max(LOW, num(q[0], 1)), Math.max(LOW, num(q[1], 1))] : [NOTE, NOTE]; }
  return { v: 3, at: num(r.at, 1e14), money: Math.floor(num(r.money, 1e9)), built, paid, up, pens, shelf, served: Math.floor(num(r.served, 1e7)), time: num(r.time, 1e8), earned: num(r.earned, 1e10), rate: num(r.rate, 1e5), here: myPlaces({ built }).find((p) => p === r.here) ?? start, notes };
}
/** Prix complet du prochain achat : la zone la moins chère à débloquer, sinon l'amélioration la moins chère (0 : tout est acheté). */
export function nextPrice(s: { built: string[]; up: Record<Up, number> }) {
  const zones = PADS.filter((p) => allowed(s.built, p)).map((p) => costIn(s.built, p)), ups = (Object.keys(UPS) as Up[]).filter((u) => s.up[u] < UP_MAX && (!UPS[u].place || s.built.includes(UPS[u].place))).map((u) => upCost(u, s.up[u])), list = zones.length ? zones : ups;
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
  for (const x of mySlots(g)) { const [food, ready] = s.pens[x.id] ?? [4, 2]; g.pens[x.id] = { ...bay(x), food, ready }; if (shown(x)) g.shelf[x.id] = s.shelf[x.id] ?? 0; }
  Object.assign(g, { money: s.money, paid: { ...s.paid }, up: { ...s.up }, served: s.served, time: s.time, earned: s.earned, rate: s.rate, events: [] });
  for (const p of myPlaces(g)) [g.shops[p]!.clean, g.shops[p]!.quick] = s.notes[p] ?? [NOTE, NOTE];
  stand(g, s.here);
  return g;
}
/** 12345 → « 12,3 k » */
export const short = (v: number, en = false) => { const f = (x: number, u: string) => `${(Math.floor(x * 10) / 10).toString().replace(".", en ? "." : ",")} ${u}`; return v < 10000 ? String(Math.floor(v)) : v < 1e6 ? f(v / 1e3, "k") : f(v / 1e6, "M"); };
