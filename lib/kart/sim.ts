/**
 * Grand Prix de la ferme : la conduite. Calcul pur, à pas fixe (60 fois par seconde), sans affichage :
 * les mêmes entrées donnent la même course (tests, vérification des temps, courses en ligne : lib/kart/live).
 */
import { cos, hypot, sin, atan2 } from "./math.ts";
import { angle, locate, type Track } from "./track.ts";

export const DT = 1 / 60;
export const COUNTDOWN = 3;
/** Notes de 1 à 5, celles du menu : vitesse, accroche dans les virages, force des turbos, variété des bonus, départ (reprise), poids. Chaque engin en a 18 à se partager. */
export type Marks = { speed: number; grip: number; boost: number; items: number; start: number; weight: number };
const of = (fr: string, en: string, speed: number, grip: number, boost: number, items: number, start: number, weight: number) => ({
  name: [fr, en] as [string, string], marks: { speed, grip, boost, items, start, weight } satisfies Marks,
  /** vitesse de pointe (m/s), reprise, braquage (rad/s), force des turbos, chance d'avoir les bons bonus (0 à 1), poids */
  top: 25.85 + speed * 0.18, accel: 8.5 + start * 1.8, turn: 1.56 + grip * 0.09, boost: 0.79 + boost * 0.07, luck: (items - 1) / 4, weight: 0.55 + weight * 0.25,
});
export const VEHICLES = {
  geometrie: of("Kart géométrie", "Geometry kart", 3, 5, 3, 3, 3, 1),
  minibus: of("Minibus scolaire", "School minibus", 4, 2, 3, 2, 2, 5),
  crayon: of("Crayon de course", "Racing pencil", 5, 1, 4, 2, 3, 3),
  cartable: of("Sac à dos", "Backpack", 2, 3, 3, 5, 2, 3),
  bureau: of("Bureau connecté", "Smart desk", 3, 3, 5, 4, 2, 1),
  traineau: of("Traîneau d'école", "School sled", 3, 4, 2, 2, 5, 2),
  canin: of("Pick-up canin", "Dog pickup", 3, 3, 1, 2, 4, 5),
  toutou: of("Kart toutou", "Doggy kart", 2, 4, 4, 3, 4, 1),
};
export type VehicleId = keyof typeof VEHICLES;
export const VEHICLE_IDS = Object.keys(VEHICLES) as VehicleId[];

/** gas : −1 (frein) à 1 ; steer : −1 (gauche) à 1 (droite) ; drift : bouton dérapage tenu */
export type Input = { gas: number; steer: number; drift: boolean; /** lancer son bonus */ use?: boolean };
/** bonus : turbo, flaque de boue et botte de foin lâchées derrière soi, bouclier */
export type ItemId = "turbo" | "mud" | "bale" | "shield";
export const ITEM_IDS: ItemId[] = ["turbo", "mud", "bale", "shield"];
export type Drop = { id: number; kind: "mud" | "bale"; x: number; z: number; at: number; side: number; life: number };
export const SHIELD = 8;
export type Kart = {
  id: number; name: string; vehicle: VehicleId; bot: null | { skill: number; lane: number };
  x: number; z: number; /** où pointe l'engin */ heading: number; /** où il glisse */ course: number; speed: number;
  steer: number; drift: -1 | 0 | 1; charge: number; boost: number; grass: boolean; mud: boolean; bump: number;
  /** hauteur au-dessus du sol pendant un saut, vitesse verticale, figure réussie en l'air */
  y: number; vy: number; trick: boolean;
  /** aspiration derrière un autre engin (0 à 1) ; dernier appui pendant le compte à rebours ; bouton dérapage déjà tenu */
  draft: number; rev: number | null; held: boolean; gasHeld: boolean; useHeld: boolean;
  /** bonus en main, depuis combien de temps ; bouclier et tête-à-queue : secondes restantes */
  item: ItemId | null; since: number; shield: number; spin: number;
  /** place sur la route et tours finis (−1 avant la ligne) */
  at: number; side: number; lap: number; finish: number | null; bestLap: number | null; lapStart: number;
};
export type Race = { track: Track; karts: Kart[]; time: number; /** caisses : secondes avant de réapparaître (0 : là) */ crates: { at: number; side: number; gone: number }[]; drops: Drop[]; seed: number; count: number };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** dérapage tenu assez longtemps : petit puis grand turbo */
export const CHARGE = [0.8, 1.7];
const BOOST = [0.8, 1.5];
/** départ canon : appuyer juste avant « Partez ! » (secondes avant le départ) */
export const LAUNCH = [0.05, 0.6];
const GRAVITY = 17;

export function createRace(track: Track, riders: { name: string; vehicle: VehicleId; skill?: number }[], seed = 1): Race {
  const n = track.samples.length;
  return {
    track, time: -COUNTDOWN, seed, count: 0, drops: [],
    crates: track.crates.flatMap((c) => { const at = Math.round(c * n) % n, w = track.samples[at].road * 0.6; return [-w, 0, w].map((side) => ({ at, side, gone: 0 })); }),
    karts: riders.map((r, id) => {
      const at = n - 5 - Math.floor(id / 2) * 4, side = id % 2 ? 3 : -3, s = track.samples[at];
      return {
        id, name: r.name, vehicle: r.vehicle, bot: r.skill === undefined ? null : { skill: r.skill, lane: ((id * 37) % 7) - 3 },
        x: s.x - cos(s.heading) * side, z: s.z + sin(s.heading) * side, heading: s.heading, course: s.heading, speed: 0,
        steer: 0, drift: 0, charge: 0, boost: 0, grass: false, mud: false, bump: 0, y: 0, vy: 0, trick: false, draft: 0, rev: null, held: false, gasHeld: false, useHeld: false, item: null, since: 0, shield: 0, spin: 0, at, side, lap: -1, finish: null, bestLap: null, lapStart: 0,
      };
    }),
  };
}

export const progress = (r: Race, k: Kart) => k.lap * r.track.samples.length + k.at;
/** Classement : les arrivés d'abord (par temps), puis les plus avancés. */
export const ranking = (r: Race) => [...r.karts].sort((a, b) => (a.finish ?? Infinity) - (b.finish ?? Infinity) || progress(r, b) - progress(r, a) || a.id - b.id);

const safe = (v: number) => v * v;
/** Vitesse tenable dans un virage sans déraper. */
const grip = (k: Kart, bend: number) => (VEHICLES[k.vehicle].turn * 0.76) / Math.max(0.001, Math.abs(bend));

/**
 * Le robot vise un point plus loin sur la route, dans sa file ; il contourne boue et bottes de foin, freine avant les
 * virages serrés, et les meilleurs dérapent.
 */
export function botInput(r: Race, k: Kart): Input {
  const { samples, step, mud, bales } = r.track, holes = k.shield > 0 ? [] : [...mud, ...bales, ...r.drops.filter((d) => (d.id + k.id) % 3).map((d) => ({ at: d.at / r.track.samples.length, side: d.side }))], n = samples.length, far = Math.round((6 + k.speed * 0.36) / step), s = samples[(k.at + far) % n];
  let side = clamp((k.bot?.lane ?? 0) * 0.6 + clamp(-s.bend * 70, -3, 3), -s.road + 1.8, s.road - 1.8);
  for (const o of holes) {
    const gap = (Math.round(o.at * n) - k.at + n) % n;
    if (gap < 34 / step && Math.abs(o.side - side) < 3.2) side = o.side > 0 ? o.side - 3.6 : o.side + 3.6;
  }
  const tx = s.x - cos(s.heading) * side, tz = s.z + sin(s.heading) * side, turn = angle(atan2(tx - k.x, tz - k.z) - k.heading);
  const drifter = (k.bot?.skill ?? 1) > 0.97;
  let gas = 1, tight = 0;
  for (let j = 0; j < 40 / step; j++) {
    const b = Math.abs(samples[(k.at + j) % n].bend);
    if (j * step < 14) tight = Math.max(tight, b);
    if (k.speed > Math.sqrt(safe(grip(k, b) * (drifter ? 1.35 : 1)) + 34 * j * step)) gas = -0.6;
  }
  const slide = drifter && (k.drift ? tight > 0.022 : tight > 0.045 && Math.abs(turn) > 0.18);
  return { gas, steer: clamp(-turn * (k.drift ? 3.2 : 2.8), -1, 1), drift: slide, use: k.since > 1.2 && botUse(r, k, tight) };
}

/** Le robot garde son bonus jusqu'au bon moment : turbo en ligne droite, piège si quelqu'un suit, bouclier dans le trafic. */
function botUse(r: Race, k: Kart, tight: number) {
  if (k.item === "turbo") return tight < 0.02 && k.boost <= 0;
  const n = r.track.samples.length, gaps = r.karts.filter((o) => o !== k).map((o) => (((o.at - k.at + n * 1.5) % n) - n / 2) * r.track.step);
  if (k.item === "shield") return k.since > 6 || gaps.some((g) => g > 0 && g < 25);
  return k.since > 14 || gaps.some((g) => g < -5 && g > -28);
}

/** Tirage d'un bonus : plus on est loin derrière, plus on a de chances d'avoir un turbo. Un engin peu varié tire surtout de la boue et du foin. */
function draw(r: Race, k: Kart): ItemId {
  r.seed = (Math.imul(r.seed, 1664525) + 1013904223) >>> 0;
  const late = (ranking(r).indexOf(k) + 1) / r.karts.length, good = 0.5 + VEHICLES[k.vehicle].luck, w = [(0.1 + 0.5 * late) * good, 0.3 - 0.16 * late, 0.3 - 0.16 * late, 0.25 * good];
  let x = (r.seed / 4294967296) * w.reduce((a, b) => a + b);
  return ITEM_IDS.find((_, i) => (x -= w[i]) < 0) ?? "shield";
}

function items(r: Race, k: Kart, use: boolean) {
  k.since += DT; k.shield = Math.max(0, k.shield - DT); k.spin = Math.max(0, k.spin - DT);
  if (use && !k.useHeld && k.item && k.spin <= 0) {
    if (k.item === "turbo") k.boost = Math.max(k.boost, 1.7);
    else if (k.item === "shield") k.shield = SHIELD;
    else { const x = k.x - sin(k.heading) * 4.4, z = k.z - cos(k.heading) * 4.4, s = locate(r.track, x, z, k.at); r.drops.push({ id: ++r.count, kind: k.item, x, z, at: s.i, side: s.side, life: 25 }); }
    k.item = null;
  }
  k.useHeld = use;
  if (k.y < 1.5 && k.finish === null) for (const c of r.crates) if (c.gone <= 0 && Math.abs(c.at - k.at) < 2 && Math.abs(c.side - k.side) < 2) { c.gone = 3; if (!k.item) { k.item = draw(r, k); k.since = 0; } }
}

function drive(r: Race, k: Kart, input: Input) {
  const v = VEHICLES[k.vehicle], t = r.track, n = t.samples.length, here = t.samples[k.at];
  const press = input.drift && !k.held, throttle = input.gas > 0 && !k.gasHeld;
  k.held = input.drift; k.gasHeld = input.gas > 0;
  if (r.time < 0) { if (press || throttle) k.rev = -r.time; k.steer = 0; return; }
  if (k.rev !== null) { if (k.rev >= LAUNCH[0] && k.rev <= LAUNCH[1]) k.boost = 1.1; k.rev = null; }
  items(r, k, !!input.use);
  const gas = k.spin > 0 ? 0 : clamp(input.gas, -1, 1), air = k.y > 0, ice = t.slick === "ice";
  k.steer += (clamp(input.steer, -1, 1) - k.steer) * Math.min(1, DT * 11);
  // vitesse
  let top = v.top;
  if (k.bot) {
    // les robots attendent à peine un joueur en retard, et se pressent à peine s'il est devant : les écarts se gagnent
    const human = r.karts.reduce<Kart | null>((a, o) => (o.bot || (a && progress(r, a) >= progress(r, o)) ? a : o), null); // à plusieurs : le joueur en tête
    top *= k.bot.skill * (human ? clamp(1 + (progress(r, human) - progress(r, k)) * 0.0004, 0.96, 1.025) : 1);
  }
  k.grass = !air && Math.abs(k.side) > here.road;
  // flaques, ruisseaux, boue lâchée par un autre ; le bouclier protège de tout
  const patch = !air && k.shield <= 0 && t.mud.some((m) => near(t, k, m, 2.6)), icy = patch && ice;
  k.mud = (patch && !ice) || (!air && k.shield <= 0 && r.drops.some((d) => d.kind === "mud" && hypot(d.x - k.x, d.z - k.z) < 2.7)) || (!air && k.shield <= 0 && t.jumps.some((j) => { const d = ((k.at - Math.round(j.at * n) + n) % n) * t.step; return j.water > 0 && d > 2 && d < 2 + j.water; }));
  if ((k.grass || k.mud) && k.boost <= 0) top *= k.mud ? 0.33 + 0.08 * v.weight : 0.55;
  // aspiration : rester une seconde juste derrière quelqu'un
  const behind = r.karts.some((o) => { if (o === k) return false; const dx = o.x - k.x, dz = o.z - k.z, f = dx * sin(k.course) + dz * cos(k.course), w = dx * cos(k.course) - dz * sin(k.course); return f > 2.5 && f < 14 && Math.abs(w) < 1.7; });
  k.draft = clamp(k.draft + (behind && k.speed > 15 ? DT : -DT * 1.6), 0, 1);
  if (k.draft > 0.7) top *= 1.09;
  if (k.boost > 0) { k.boost -= DT; top *= 1 + 0.3 * v.boost; if (!air) k.speed += 26 * v.boost * DT; }
  if (!air) {
    if (k.speed > top) k.speed += (top - k.speed) * Math.min(1, DT * 2.4);
    else if (gas > 0) k.speed += v.accel * gas * (1 - (k.speed / top) * 0.72) * DT;
    if (gas < 0) k.speed = Math.max(-6, k.speed + (k.speed > 0 ? 30 : 9) * gas * DT);
    if (gas === 0) k.speed -= Math.sign(k.speed) * Math.min(Math.abs(k.speed), 6 * DT);
  }
  // tremplin, et figure en l'air (bouton dérapage) : turbo à l'atterrissage
  if (!air && k.speed > 11) for (const j of t.jumps) if (k.at === Math.round(j.at * n) % n) { k.vy = Math.min(8.5, 1.5 + k.speed * 0.25); k.y = 0.01; k.trick = false; }
  if (k.y > 0) {
    if (press && k.y > 0.15) k.trick = true;
    k.vy -= GRAVITY * DT; k.y += k.vy * DT;
    if (k.y <= 0) { k.y = 0; k.vy = 0; if (k.trick) k.boost = Math.max(k.boost, 0.9); k.trick = false; }
  }
  // dérapage : on le lance en tournant, il garde son sens, il charge un turbo rendu au lâcher
  const fast = k.speed > 12, can = fast && !k.grass && !air;
  if (!k.drift && input.drift && can && Math.abs(input.steer) > 0.3) { k.drift = input.steer > 0 ? 1 : -1; k.charge = 0; }
  if (k.drift && (!input.drift || !can)) {
    if (!input.drift && fast) k.boost = Math.max(k.boost, k.charge > CHARGE[1] ? BOOST[1] : k.charge > CHARGE[0] ? BOOST[0] : 0);
    k.drift = 0; k.charge = 0;
  }
  // direction
  const hold = clamp(Math.abs(k.speed) / 7, 0, 1) * (1 - 0.25 * clamp(k.speed / 30, 0, 1)) * Math.sign(k.speed || 1) * (air ? 0.4 : 1);
  const yaw = k.drift ? k.drift * (1.02 + 0.62 * k.steer * k.drift) : k.steer;
  if (k.drift) k.charge += DT * (0.75 + 0.5 * Math.max(0, k.steer * k.drift));
  if (k.spin <= 0) k.heading = angle(k.heading - yaw * v.turn * hold * DT);
  k.course = angle(k.course + angle(k.heading - k.course) * Math.min(1, DT * (air || icy ? 1.3 : k.mud ? 2.6 : (k.drift ? 3.4 : 9) * t.grip * (v.turn / 1.83))));
  k.x += sin(k.course) * k.speed * DT;
  k.z += cos(k.course) * k.speed * DT;
  place(r, k);
  if (k.y === 0) for (const p of t.pads) if (Math.abs(k.at - Math.round(p.at * n)) < 2 && Math.abs(k.side - p.side) < 2.2 && k.speed > 0) k.boost = Math.max(k.boost, 1);
  // botte de foin : choc, on rebondit dessus
  if (k.y < 1.4) for (const b of t.bales) {
    const s = t.samples[Math.round(b.at * n) % n], dx = k.x - (s.x - cos(s.heading) * b.side), dz = k.z - (s.z + sin(s.heading) * b.side), d = hypot(dx, dz);
    if (k.shield > 0 || d >= 2.3 || d === 0) continue;
    k.x += (dx / d) * (2.3 - d); k.z += (dz / d) * (2.3 - d);
    if (k.bump <= 0) { k.speed *= 0.27 + 0.11 * v.weight; k.bump = 0.6; k.boost = 0; k.drift = 0; k.charge = 0; }
    place(r, k);
  }
  // botte lâchée par un autre : tête-à-queue, et elle éclate ; le bouclier encaisse et disparaît
  if (k.y < 1.4) r.drops = r.drops.filter((d) => {
    if (d.kind !== "bale" || hypot(d.x - k.x, d.z - k.z) > 2.5) return true;
    if (k.shield > 0) k.shield = 0; else { k.spin = 0.9; k.speed *= 0.33 + 0.11 * v.weight; k.boost = 0; k.drift = 0; k.charge = 0; }
    return false;
  });
  k.bump = Math.max(0, k.bump - DT);
}

/** L'engin est-il à moins de `reach` mètres (de large) d'un point posé sur la route ? */
const near = (t: Track, k: Kart, p: { at: number; side: number }, reach: number) => Math.abs(k.at - Math.round(p.at * t.samples.length)) * t.step < reach + 0.6 && Math.abs(k.side - p.side) < reach;

/** Place sur la route, tours, et barrière : on glisse le long en perdant de la vitesse. */
function place(r: Race, k: Kart) {
  const t = r.track, n = t.samples.length, before = k.at, spot = locate(t, k.x, k.z, k.at);
  k.at = spot.i; k.side = spot.side;
  if (before > n * 0.8 && k.at < n * 0.2) {
    k.lap++;
    if (k.lap > 0) { const lap = r.time - k.lapStart; k.bestLap = Math.min(k.bestLap ?? Infinity, lap); }
    k.lapStart = r.time;
    if (k.lap >= t.laps && k.finish === null) k.finish = r.time;
  } else if (before < n * 0.2 && k.at > n * 0.8) k.lap--;
  const s = t.samples[k.at], sign = Math.sign(k.side), limit = k.side > 0 ? s.right : s.left, over = Math.abs(k.side) - limit;
  if (over <= 0) return;
  k.x += cos(s.heading) * sign * over; k.z -= sin(s.heading) * sign * over; k.side = sign * limit;
  const off = angle(k.course - s.heading), out = -sin(off) * sign * Math.sign(k.speed || 1); // > 0 : va vers la barrière
  if (out > 0) {
    if (out > 0.35 && k.bump <= 0) { k.speed *= 1 - 0.5 * out; k.bump = 0.4; }
    k.speed *= 1 - 0.5 * DT;
    const along = cos(off) >= 0 ? s.heading : s.heading + Math.PI;
    k.course = angle(k.course + angle(along - k.course) * 0.35);
    k.heading = angle(k.heading + angle(along - k.heading) * 0.06);
    k.drift = 0; k.charge = 0;
  }
}

/** Un soixantième de seconde. `inputs` : commandes des joueurs, par numéro d'engin ; un arrivé continue tout seul. */
export function step(r: Race, inputs: Record<number, Input> = {}) {
  r.time += DT;
  for (const c of r.crates) c.gone = Math.max(0, c.gone - DT);
  r.drops = r.drops.filter((d) => (d.life -= DT) > 0);
  for (const k of r.karts) drive(r, k, k.bot || k.finish !== null ? botInput(r, k) : inputs[k.id] ?? { gas: 0, steer: 0, drift: false });
  // engins qui se touchent : le plus lourd bouge moins
  for (let i = 0; i < r.karts.length; i++) for (let j = i + 1; j < r.karts.length; j++) {
    const a = r.karts[i], b = r.karts[j], dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz), min = 2.7;
    if (d >= min || d === 0 || Math.abs(a.y - b.y) > 1.5) continue;
    const wa = VEHICLES[a.vehicle].weight, wb = VEHICLES[b.vehicle].weight, push = min - d, ux = dx / d, uz = dz / d, sa = wb / (wa + wb);
    a.x -= ux * push * sa; a.z -= uz * push * sa; b.x += ux * push * (1 - sa); b.z += uz * push * (1 - sa);
    place(r, a); place(r, b);
  }
}
