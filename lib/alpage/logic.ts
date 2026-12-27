/**
 * « Terres d'Alpage » — jeu de plateau : récolter, échanger, construire chemins, hameaux et villages.
 * Mécaniques classiques du genre (dés, terrains à 6 côtés, échanges) ; nom, textes et dessins originaux.
 *
 *  - Les numéros des terrains restent cachés pendant la mise en place (jamais envoyés, et les robots ne les regardent pas).
 *  - Mise en place : chacun pose un hameau et un chemin, puis un second dans l'ordre inverse (qui donne ses premières ressources).
 *  - À son tour : lancer les dés (chaque terrain du numéro tiré produit), puis échanger et construire librement.
 *  - Un 7 : ceux qui ont plus de 7 ressources en rendent la moitié, puis on déplace le loup (il bloque un terrain) et on vole une ressource.
 *  - Le premier qui atteint `target` points pendant son tour gagne. Limite de temps facultative : au bout de `minutes`,
 *    on finit le tour de table et le plus de points gagne.
 */
import { alone, speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";
import { EDGES, HEX_ADJ, HEXES, PORT_EDGES, VERTS } from "./board.ts";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const SOLO_PLAYERS = 3;
export const TARGETS = [8, 10] as const;
export const DEFAULT_TARGET = 10;
export const DEFAULT_MINUTES = 60;
/** temps d'un tour */
export const TURN_MS = 120_000;
/** temps minimum laissé après un 7 ou une défausse */
export const EXTRA_MS = 40_000;
export const BOT_DELAY_MS = 1600;
/** temps laissé à l'animation des dés et des ressources avant le coup suivant d'un robot */
export const ROLL_SHOW_MS = 3600;
const BOT_NAMES = ["Robot Ada", "Robot Max", "Robot Lia"];

/** ressources : 0 bois, 1 argile, 2 laine, 3 blé, 4 fer ; terrain 5 : l'éboulis, qui ne produit rien */
export const RES = [
  { key: "bois", fr: "bois", en: "wood" },
  { key: "argile", fr: "argile", en: "clay" },
  { key: "laine", fr: "laine", en: "wool" },
  { key: "ble", fr: "blé", en: "wheat" },
  { key: "fer", fr: "fer", en: "iron" },
] as const;
export const BARE = 5;
const TERRAINS = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, BARE];
const NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
/** pontons : 4 à 3 contre 1 (-1), et un à 2 contre 1 pour chaque ressource */
const PORTS = [-1, -1, -1, -1, 0, 1, 2, 3, 4];
export const BANK_EACH = 19;

export type Build = "road" | "house" | "city" | "card";
export const COST: Record<Build, number[]> = { road: [1, 1, 0, 0, 0], house: [1, 1, 1, 1, 0], city: [0, 0, 0, 2, 3], card: [0, 0, 1, 1, 1] };
export const LIMIT = { road: 15, house: 5, city: 4 };

/** cartes Alpage : chien de berger, fête au village (1 point), deux chemins, bonne récolte, grande foire */
export type Card = "dog" | "feast" | "paths" | "harvest" | "fair";
const CARDS: Card[] = [...Array(14).fill("dog"), ...Array(5).fill("feast"), "paths", "paths", "harvest", "harvest", "fair", "fair"];

export type Player = {
  look?: AvatarConfig | null;
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  res: number[];
  /** `turn` : tour d'achat (une carte ne se joue pas le tour où on l'achète) */
  cards: { c: Card; turn: number }[];
  dogs: number;
  houses: number[];
  cities: number[];
  roads: number[];
  away?: boolean;
  wins: number;
  bot?: boolean;
  staff?: boolean;
};

export type Phase = "lobby" | "setupHouse" | "setupRoad" | "roll" | "discard" | "wolf" | "steal" | "main" | "end";
export type Offer = { give: number[]; get: number[]; yes: string[]; no: string[] };

export type Flow = { h: number; id: string; n: number };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  target: number;
  /** durée maximale (0 : sans limite) */
  minutes: number;
  /** compléter la table avec des robots au lancement */
  fill: boolean;
  phase: Phase;
  players: Player[];
  /** tempo choisi à la création (lib/timer.ts) */
  speed?: Speed;
  order: string[];
  turnIdx: number;
  turn: number;
  /** mise en place : nombre de hameaux déjà posés */
  setup: number;
  tiles: { t: number; n: number }[];
  ports: { e: number; kind: number }[];
  wolf: number;
  bank: number[];
  deck: Card[];
  dice: [number, number] | null;
  /** ressources reçues au dernier lancer : joueur → ressources */
  gains: Record<string, number[]>;
  /** même lancer, terrain par terrain : le terrain h donne n ressources au joueur id (animation) */
  flows?: Flow[];
  /** nombre de lancers depuis la création de la salle ; tour et heure du dernier */
  rolls?: number;
  rolledTurn?: number;
  rolledAt?: number;
  /** défausse : nombre de ressources que chacun doit encore rendre */
  owe: Record<string, number>;
  /** phase où revenir après le loup */
  after: "roll" | "main";
  freeRoads: number;
  cardPlayed: boolean;
  offer: Offer | null;
  longest: string | null;
  pack: string | null;
  /** fin du temps pour agir */
  actBy: number | null;
  deadline: number | null;
  timeUp?: boolean;
  botSteps: number;
  lastActionAt: number;
  log: [string, string][];
  winners: string[];
  gamesPlayed: number;
  solo?: boolean;
  chat?: import("../chat.ts").ChatMessage[];
  createdAt: number;
  updatedAt: number;
};

type Rng = () => number;
const zero = () => [0, 0, 0, 0, 0];
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const has = (res: number[], cost: number[]) => cost.every((n, i) => res[i] >= n);

export function createRoom(o: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; target?: number; minutes?: number; fill?: boolean }): Room {
  const name = o.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(o.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS)) throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const minutes = Number.isFinite(o.minutes) ? Math.min(180, Math.max(0, Math.floor(o.minutes!))) : DEFAULT_MINUTES;
  const now = Date.now();
  return {
    id: randomId(8), name, maxPlayers, autoStart: o.autoStart ?? true, target: o.target === 8 ? 8 : DEFAULT_TARGET, minutes, fill: !!o.fill,
    speed: speedOf(o.speed), phase: "lobby", players: [], order: [], turnIdx: 0, turn: 0, setup: 0, tiles: [], ports: [], wolf: 0, bank: zero(), deck: [], dice: null,
    gains: {}, owe: {}, after: "main", freeRoads: 0, cardPlayed: false, offer: null, longest: null, pack: null, actBy: null, deadline: null,
    botSteps: 0, lastActionAt: now, log: [], winners: [], gamesPlayed: 0, createdAt: now, updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const must = (r: Room, id: string) => find(r, id)!;
export const playing = (r: Pick<Room, "phase">) => r.phase !== "lobby" && r.phase !== "end";
export const currentId = (r: Room) => (playing(r) ? (r.order[r.turnIdx] ?? null) : null);
const say = (r: Room, fr: string, en: string) => {
  r.log.push([fr, en]);
  if (r.log.length > 80) r.log.shift();
};
export const listRes = (a: number[], lang: "fr" | "en") => a.map((n, i) => (n ? `${n} ${RES[i][lang]}` : "")).filter(Boolean).join(", ");

const newPlayer = (name: string, rng: Rng, bot?: boolean): Player => ({
  id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(), res: zero(), cards: [], dogs: 0, houses: [], cities: [], roads: [], wins: 0, ...(bot ? { bot } : {}),
});

export function join(r: Room, rawName: string, rng: Rng = Math.random) {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) throw new GameError("Ton nom doit contenir au moins 2 caractères.");
  const existing = r.players.find((p) => !p.bot && p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length >= r.maxPlayers) throw new GameError("Cette salle est complète.");
  const p = newPlayer(name, rng);
  r.players.push(p);
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, rng);
  return p;
}

export function leave(r: Room, id: string) {
  if (r.phase !== "lobby") throw new GameError("Tu ne peux pas quitter une partie en cours.");
  r.players = r.players.filter((p) => p.id !== id);
}

/** Plateau au hasard, sans deux gros numéros (6 et 8) côte à côte. */
export function makeBoard(rng: Rng) {
  const terr = shuffle(TERRAINS, rng);
  for (;;) {
    const nums = shuffle(NUMBERS, rng);
    let k = 0;
    const tiles = terr.map((t) => ({ t, n: t === BARE ? 0 : nums[k++] }));
    const big = (h: number) => tiles[h].n === 6 || tiles[h].n === 8;
    if (tiles.every((_, h) => !big(h) || !HEX_ADJ[h].some(big))) {
      const kinds = shuffle(PORTS, rng);
      return { tiles, ports: PORT_EDGES.map((e, i) => ({ e, kind: kinds[i] })) };
    }
  }
}

export function startGame(r: Room, rng: Rng = Math.random, now = Date.now()) {
  if (playing(r)) throw new GameError("La partie est déjà en cours.");
  // salle : les robots d'une partie précédente laissent la place (ils sont remis si `fill`)
  if (!r.solo) r.players = r.players.filter((p) => !p.bot);
  if (r.players.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  if (r.fill) for (const n of BOT_NAMES) if (r.players.length < r.maxPlayers) r.players.push(newPlayer(n, rng, true));
  Object.assign(r, makeBoard(rng));
  r.wolf = r.tiles.findIndex((t) => t.t === BARE);
  r.order = shuffle(r.players.map((p) => p.id), rng);
  for (const p of r.players) Object.assign(p, { res: zero(), cards: [], dogs: 0, houses: [], cities: [], roads: [], away: false });
  r.bank = Array(5).fill(BANK_EACH);
  r.deck = shuffle(CARDS, rng);
  Object.assign(r, { turnIdx: 0, turn: 0, setup: 0, dice: null, gains: {}, flows: [], rolledTurn: -1, rolledAt: 0, owe: {}, freeRoads: 0, cardPlayed: false, offer: null, longest: null, pack: null, timeUp: false, botSteps: 0, log: [], winners: [] });
  r.gamesPlayed += 1;
  r.deadline = r.minutes ? now + r.minutes * 60_000 : null;
  r.phase = "setupHouse";
  clock(r, now);
  say(r, "🏔️ La partie commence : chacun pose un hameau et un chemin, deux fois.", "🏔️ The game begins: everyone places a hamlet and a path, twice.");
}

/** Un nouveau joueur doit agir : son temps repart. */
function clock(r: Room, now: number) {
  const p = find(r, r.order[r.turnIdx]);
  r.actBy = now + turnMs(r, TURN_MS);
  r.lastActionAt = now;
  r.botSteps = 0;
}
const extra = (r: Room, now: number) => {
  if (!find(r, currentId(r))?.away) r.actBy = Math.max(r.actBy ?? 0, now + EXTRA_MS);
};

/* ------------------------------- plateau ------------------------------- */

export const ownerAt = (r: Room, v: number) => r.players.find((p) => p.houses.includes(v) || p.cities.includes(v)) ?? null;
const roadOwner = (r: Room, e: number) => r.players.find((p) => p.roads.includes(e)) ?? null;
/** règle de distance : carrefour libre, et aucun bâtiment sur les carrefours voisins */
const freeVert = (r: Room, v: number) => !ownerAt(r, v) && VERTS[v].adj.every((w) => !ownerAt(r, w));

export function houseSpots(r: Room, p: Player, setup = false): number[] {
  if (p.houses.length >= LIMIT.house) return [];
  return VERTS.map((_, v) => v).filter((v) => freeVert(r, v) && (setup || VERTS[v].edges.some((e) => p.roads.includes(e))));
}
export function roadSpots(r: Room, p: Player, from?: number): number[] {
  if (p.roads.length >= LIMIT.road) return [];
  const joins = (v: number) => {
    if (from !== undefined) return v === from;
    const o = ownerAt(r, v);
    return o ? o.id === p.id : VERTS[v].edges.some((e) => p.roads.includes(e));
  };
  return EDGES.map((_, e) => e).filter((e) => !roadOwner(r, e) && (joins(EDGES[e].a) || joins(EDGES[e].b)));
}

/** Taux d'échange avec la réserve pour chaque ressource : 4, 3 avec un ponton, 2 avec le ponton de la ressource. */
export function rates(r: Room, p: Player): number[] {
  const mine = [...p.houses, ...p.cities];
  const out = Array(5).fill(4);
  for (const { e, kind } of r.ports) {
    if (!mine.includes(EDGES[e].a) && !mine.includes(EDGES[e].b)) continue;
    if (kind < 0) for (let i = 0; i < 5; i++) out[i] = Math.min(out[i], 3);
    else out[kind] = 2;
  }
  return out;
}

/** Longueur du plus long sentier d'un joueur (coupé par un bâtiment adverse). */
export function pathLength(r: Room, p: Player): number {
  const mine = new Set(p.roads);
  const used = new Set<number>();
  const walk = (v: number): number => {
    const o = ownerAt(r, v);
    if (used.size && o && o.id !== p.id) return 0;
    let best = 0;
    for (const e of VERTS[v].edges) {
      if (!mine.has(e) || used.has(e)) continue;
      used.add(e);
      best = Math.max(best, 1 + walk(EDGES[e].a === v ? EDGES[e].b : EDGES[e].a));
      used.delete(e);
    }
    return best;
  };
  return Math.max(0, ...[...new Set(p.roads.flatMap((e) => [EDGES[e].a, EDGES[e].b]))].map(walk));
}

function updateLongest(r: Room) {
  const len = r.order.map((id) => ({ id, n: pathLength(r, must(r, id)) }));
  const max = Math.max(...len.map((x) => x.n));
  const top = len.filter((x) => x.n === max).map((x) => x.id);
  const before = r.longest;
  // égalité : celui qui l'a le garde ; s'il l'a perdu et que d'autres sont à égalité, personne ne l'a
  if (max < 5) r.longest = null;
  else if (!r.longest || !top.includes(r.longest)) r.longest = top.length === 1 ? top[0] : null;
  if (r.longest && r.longest !== before) say(r, `🥾 ${must(r, r.longest).name} a le plus long sentier (${max} chemins) : +2 points.`, `🥾 ${must(r, r.longest).name} has the longest trail (${max} paths): +2 points.`);
}

export function points(r: Room, p: Player, hidden: boolean) {
  return p.houses.length + 2 * p.cities.length + (r.longest === p.id ? 2 : 0) + (r.pack === p.id ? 2 : 0) + (hidden ? p.cards.filter((c) => c.c === "feast").length : 0);
}

/* -------------------------------- actions -------------------------------- */

function need(r: Room, id: string, ...phases: Phase[]): Player {
  if (!playing(r)) throw new GameError("La partie n'est pas en cours.");
  if (currentId(r) !== id) throw new GameError("Ce n'est pas ton tour.");
  if (!phases.includes(r.phase)) throw new GameError("Ce n'est pas le moment de cette action.");
  return must(r, id);
}
function pay(r: Room, p: Player, cost: number[]) {
  if (!has(p.res, cost)) throw new GameError("Tu n'as pas assez de ressources.");
  cost.forEach((n, i) => {
    p.res[i] -= n;
    r.bank[i] += n;
  });
}
const checkSet = (a: number[]) => {
  if (!Array.isArray(a) || a.length !== 5 || a.some((n) => !Number.isInteger(n) || n < 0 || n > 95)) throw new GameError("Ressources invalides.");
};

/** Le joueur dont c'est le tour gagne dès qu'il atteint l'objectif. */
function checkWin(r: Room) {
  const p = find(r, currentId(r));
  if (p && r.phase !== "setupHouse" && r.phase !== "setupRoad" && points(r, p, true) >= r.target) endGame(r, [p.id]);
}
function endGame(r: Room, winners: string[], timeUp = false) {
  r.winners = winners;
  r.timeUp = timeUp;
  r.phase = "end";
  r.offer = null;
  r.actBy = null;
  for (const id of winners) must(r, id).wins += 1;
  const names = (and: string) => winners.map((id) => must(r, id).name).join(` ${and} `);
  if (timeUp) say(r, "⏱️ Temps écoulé : le plus de points gagne.", "⏱️ Time's up: the most points wins.");
  say(r, `🏆 ${names("et")} ${winners.length > 1 ? "gagnent" : "gagne"} la partie !`, `🏆 ${names("and")} ${winners.length > 1 ? "win" : "wins"} the game!`);
}

export function placeHouse(r: Room, id: string, v: number, now = Date.now()) {
  const p = need(r, id, "setupHouse", "main");
  const setup = r.phase === "setupHouse";
  if (!houseSpots(r, p, setup).includes(v)) throw new GameError("Tu ne peux pas construire ici.");
  if (!setup) pay(r, p, COST.house);
  p.houses.push(v);
  r.lastActionAt = now;
  if (setup) {
    // le second hameau donne une ressource de chaque terrain voisin
    if (r.setup >= r.order.length)
      for (const h of VERTS[v].hexes) if (r.tiles[h].t !== BARE) {
        p.res[r.tiles[h].t] += 1;
        r.bank[r.tiles[h].t] -= 1;
      }
    r.setup += 1;
    r.phase = "setupRoad";
    return;
  }
  say(r, `🏠 ${p.name} construit un hameau.`, `🏠 ${p.name} builds a hamlet.`);
  updateLongest(r); // il peut couper le sentier d'un autre
  checkWin(r);
}

export function placeRoad(r: Room, id: string, e: number, now = Date.now()) {
  const p = need(r, id, "setupRoad", "main");
  const setup = r.phase === "setupRoad";
  if (!roadSpots(r, p, setup ? p.houses[p.houses.length - 1] : undefined).includes(e)) throw new GameError("Tu ne peux pas construire ici.");
  if (!setup) {
    if (r.freeRoads > 0) r.freeRoads -= 1;
    else pay(r, p, COST.road);
  }
  p.roads.push(e);
  r.lastActionAt = now;
  if (setup) return nextSetup(r, now);
  if (r.freeRoads && !roadSpots(r, p).length) r.freeRoads = 0;
  say(r, `🥾 ${p.name} trace un chemin.`, `🥾 ${p.name} lays a path.`);
  updateLongest(r);
  checkWin(r);
}

/** Ordre en serpent : 1, 2, 3, 4, 4, 3, 2, 1. */
function nextSetup(r: Room, now: number) {
  const n = r.order.length;
  if (r.setup >= 2 * n) {
    r.turnIdx = 0;
    r.turn = 1;
    r.phase = "roll";
    say(r, "🔢 Les numéros des terrains sont dévoilés !", "🔢 The tile numbers are revealed!");
  } else {
    r.turnIdx = r.setup < n ? r.setup : 2 * n - 1 - r.setup;
    r.phase = "setupHouse";
  }
  clock(r, now);
}

export function placeCity(r: Room, id: string, v: number, now = Date.now()) {
  const p = need(r, id, "main");
  if (!p.houses.includes(v)) throw new GameError("Choisis un de tes hameaux.");
  if (p.cities.length >= LIMIT.city) throw new GameError("Tu as déjà posé tous tes villages.");
  pay(r, p, COST.city);
  p.houses = p.houses.filter((x) => x !== v);
  p.cities.push(v);
  r.lastActionAt = now;
  say(r, `🏘️ ${p.name} agrandit un hameau en village.`, `🏘️ ${p.name} upgrades a hamlet to a village.`);
  checkWin(r);
}

export function buyCard(r: Room, id: string, now = Date.now()) {
  const p = need(r, id, "main");
  if (!r.deck.length) throw new GameError("Il n'y a plus de cartes Alpage.");
  pay(r, p, COST.card);
  p.cards.push({ c: r.deck.pop()!, turn: r.turn });
  r.lastActionAt = now;
  say(r, `🎴 ${p.name} achète une carte Alpage.`, `🎴 ${p.name} buys an Alpine card.`);
  checkWin(r);
}

export function roll(r: Room, id: string, rng: Rng = Math.random, now = Date.now()) {
  const p = need(r, id, "roll");
  const d = () => 1 + Math.floor(rng() * 6);
  const dice: [number, number] = [d(), d()];
  const n = dice[0] + dice[1];
  r.dice = dice;
  r.gains = {};
  r.flows = [];
  r.rolls = (r.rolls ?? 0) + 1;
  r.rolledTurn = r.turn;
  r.rolledAt = now;
  r.lastActionAt = now;
  say(r, `🎲 ${p.name} fait ${n}.`, `🎲 ${p.name} rolls ${n}.`);
  if (n !== 7) {
    produce(r, n);
    r.phase = "main";
    return;
  }
  r.after = "main";
  r.owe = {};
  for (const q of r.players) if (sum(q.res) > 7) r.owe[q.id] = Math.floor(sum(q.res) / 2);
  r.phase = "discard";
  extra(r, now);
  for (const q of r.players) if (r.owe[q.id] && q.bot) discard(r, q.id, autoDiscard(q, r.owe[q.id]), now);
  if (r.phase === "discard" && !Object.keys(r.owe).length) r.phase = "wolf";
}

export function produce(r: Room, n: number) {
  const want: Record<string, number[]> = {};
  const flows: Flow[] = [];
  r.tiles.forEach((t, h) => {
    if (t.n !== n || h === r.wolf || t.t === BARE) return;
    for (const p of r.players) {
      const k = HEXES[h].verts.reduce((s, v) => s + (p.houses.includes(v) ? 1 : p.cities.includes(v) ? 2 : 0), 0);
      if (!k) continue;
      (want[p.id] ??= zero())[t.t] += k;
      flows.push({ h, id: p.id, n: k });
    }
  });
  for (let i = 0; i < 5; i++) {
    const ids = Object.keys(want).filter((id) => want[id][i]);
    const total = ids.reduce((s, id) => s + want[id][i], 0);
    // réserve insuffisante : personne n'en reçoit, sauf s'il n'y a qu'un joueur concerné (il prend ce qui reste)
    if (total > r.bank[i]) for (const id of ids) want[id][i] = ids.length === 1 ? r.bank[i] : 0;
    for (const id of ids) {
      must(r, id).res[i] += want[id][i];
      r.bank[i] -= want[id][i];
    }
  }
  r.gains = Object.fromEntries(Object.entries(want).filter(([, a]) => sum(a)));
  // ce que la réserve n'a pas pu donner ne part pas du terrain
  const left = Object.fromEntries(Object.entries(want).map(([id, a]) => [id, [...a]]));
  r.flows = flows.flatMap((f) => {
    const t = r.tiles[f.h].t, n = Math.min(f.n, left[f.id][t]);
    left[f.id][t] -= n;
    return n ? [{ ...f, n }] : [];
  });
}

/** Rendre la moitié de ses ressources après un 7 (chacun de son côté, en même temps). */
export function discard(r: Room, id: string, give: number[], now = Date.now()) {
  if (r.phase !== "discard" || !r.owe[id]) throw new GameError("Tu n'as rien à rendre.");
  checkSet(give);
  if (sum(give) !== r.owe[id]) throw new GameError(`Choisis exactement ${r.owe[id]} cartes.`);
  const p = must(r, id);
  pay(r, p, give);
  delete r.owe[id];
  r.lastActionAt = now;
  say(r, `🐺 ${p.name} rend ${sum(give)} ressources.`, `🐺 ${p.name} gives back ${sum(give)} resources.`);
  if (!Object.keys(r.owe).length) {
    r.phase = "wolf";
    extra(r, now);
  }
}

/** Joueurs qu'on peut voler sur un terrain. */
export const victims = (r: Room, h: number, id: string) =>
  r.players.filter((p) => p.id !== id && sum(p.res) > 0 && HEXES[h].verts.some((v) => p.houses.includes(v) || p.cities.includes(v))).map((p) => p.id);

export function moveWolf(r: Room, id: string, h: number, rng: Rng = Math.random, now = Date.now()) {
  const p = need(r, id, "wolf");
  if (!Number.isInteger(h) || !HEXES[h] || h === r.wolf) throw new GameError("Choisis un autre terrain pour le loup.");
  r.wolf = h;
  r.lastActionAt = now;
  say(r, `🐺 ${p.name} déplace le loup.`, `🐺 ${p.name} moves the wolf.`);
  const v = victims(r, h, id);
  r.phase = "steal";
  if (v.length === 1) steal(r, id, v[0], rng, now);
  else if (!v.length) r.phase = r.after;
}

export function steal(r: Room, id: string, from: string, rng: Rng = Math.random, now = Date.now()) {
  const p = need(r, id, "steal");
  if (!victims(r, r.wolf, id).includes(from)) throw new GameError("Tu ne peux pas voler ce joueur.");
  const q = must(r, from);
  let k = Math.floor(rng() * sum(q.res));
  const i = q.res.findIndex((n) => (k -= n) < 0);
  q.res[i] -= 1;
  p.res[i] += 1;
  r.phase = r.after;
  r.lastActionAt = now;
  say(r, `🐾 ${p.name} vole une ressource à ${q.name}.`, `🐾 ${p.name} steals a resource from ${q.name}.`);
}

/** Jouer une carte Alpage : une par tour, jamais celle achetée pendant le tour. Le chien de berger se joue aussi avant les dés. */
export function playCard(r: Room, id: string, c: Card, pick: number[] = [], now = Date.now()) {
  const p = c === "dog" ? need(r, id, "roll", "main") : need(r, id, "main");
  if (c === "feast") throw new GameError("Cette carte compte toute seule : garde-la secrète.");
  if (r.cardPlayed) throw new GameError("Tu as déjà joué une carte pendant ce tour.");
  const i = p.cards.findIndex((x) => x.c === c && x.turn < r.turn);
  if (i < 0) throw new GameError("Tu ne peux pas jouer cette carte maintenant.");
  const good = (k: number) => Number.isInteger(k) && k >= 0 && k < 5;
  if (c === "paths" && !roadSpots(r, p).length) throw new GameError("Tu n'as plus de place pour un chemin.");
  if (c === "harvest") {
    if (pick.length !== 2 || !pick.every(good)) throw new GameError("Choisis 2 ressources.");
    const want = zero();
    pick.forEach((k) => (want[k] += 1));
    if (!has(r.bank, want)) throw new GameError("La réserve n'a plus assez de ces ressources.");
    pick.forEach((k) => {
      p.res[k] += 1;
      r.bank[k] -= 1;
    });
    say(r, `🧺 ${p.name} joue Bonne récolte : ${listRes(want, "fr")}.`, `🧺 ${p.name} plays Good Harvest: ${listRes(want, "en")}.`);
  }
  if (c === "fair") {
    if (pick.length !== 1 || !good(pick[0])) throw new GameError("Choisis 1 ressource.");
    let n = 0;
    for (const q of r.players) if (q.id !== id) {
      n += q.res[pick[0]];
      q.res[pick[0]] = 0;
    }
    p.res[pick[0]] += n;
    say(r, `🎪 ${p.name} joue Grande foire et prend tout : ${n} ${RES[pick[0]].fr}.`, `🎪 ${p.name} plays Great Fair and takes it all: ${n} ${RES[pick[0]].en}.`);
  }
  p.cards.splice(i, 1);
  r.cardPlayed = true;
  r.offer = null;
  r.lastActionAt = now;
  if (c === "paths") {
    r.freeRoads = Math.min(2, LIMIT.road - p.roads.length);
    say(r, `🥾 ${p.name} joue Corvée de chemins : 2 chemins gratuits.`, `🥾 ${p.name} plays Path Work: 2 free paths.`);
  }
  if (c === "dog") {
    p.dogs += 1;
    say(r, `🐕 ${p.name} envoie son chien de berger chasser le loup.`, `🐕 ${p.name} sends a sheepdog to chase the wolf.`);
    if (p.dogs >= 3 && p.dogs > (find(r, r.pack)?.dogs ?? 0) && r.pack !== id) {
      r.pack = id;
      say(r, `🐕 ${p.name} a la plus grande meute : +2 points.`, `🐕 ${p.name} has the biggest pack: +2 points.`);
    }
    r.after = r.phase as "roll" | "main";
    r.phase = "wolf";
    checkWin(r);
  }
}

export function bankTrade(r: Room, id: string, give: number, get: number, now = Date.now()) {
  const p = need(r, id, "main");
  if (![give, get].every((k) => Number.isInteger(k) && k >= 0 && k < 5) || give === get) throw new GameError("Échange impossible.");
  const n = rates(r, p)[give];
  if (p.res[give] < n) throw new GameError("Tu n'as pas assez de ressources.");
  if (!r.bank[get]) throw new GameError("La réserve n'a plus assez de ces ressources.");
  p.res[give] -= n;
  r.bank[give] += n;
  p.res[get] += 1;
  r.bank[get] -= 1;
  r.lastActionAt = now;
  say(r, `⚖️ ${p.name} échange ${n} ${RES[give].fr} contre 1 ${RES[get].fr} avec la réserve.`, `⚖️ ${p.name} trades ${n} ${RES[give].en} for 1 ${RES[get].en} with the bank.`);
}

/** Proposer un échange aux autres : ils acceptent ou refusent, puis le joueur choisit avec qui échanger. */
export function makeOffer(r: Room, id: string, give: number[], get: number[], now = Date.now()) {
  const p = need(r, id, "main");
  checkSet(give);
  checkSet(get);
  if (!sum(give) || !sum(get) || give.some((n, i) => n && get[i])) throw new GameError("Échange impossible.");
  if (!has(p.res, give)) throw new GameError("Tu n'as pas assez de ressources.");
  r.offer = { give, get, yes: [], no: [] };
  r.lastActionAt = now;
  for (const q of r.players) if (q.bot && q.id !== id) (botAccepts(q, get, give) ? r.offer.yes : r.offer.no).push(q.id);
  say(r, `🤝 ${p.name} propose ${listRes(give, "fr")} contre ${listRes(get, "fr")}.`, `🤝 ${p.name} offers ${listRes(give, "en")} for ${listRes(get, "en")}.`);
}
export function answerOffer(r: Room, id: string, ok: boolean) {
  const o = r.offer;
  if (!o || r.phase !== "main" || currentId(r) === id) throw new GameError("Il n'y a pas d'échange proposé.");
  if (ok && !has(must(r, id).res, o.get)) throw new GameError("Tu n'as pas assez de ressources.");
  o.yes = o.yes.filter((x) => x !== id);
  o.no = o.no.filter((x) => x !== id);
  (ok ? o.yes : o.no).push(id);
}
export function closeOffer(r: Room, id: string, withId: string | null, now = Date.now()) {
  const p = need(r, id, "main");
  const o = r.offer;
  if (!o) throw new GameError("Il n'y a pas d'échange proposé.");
  if (withId) {
    if (!o.yes.includes(withId)) throw new GameError("Ce joueur n'a pas accepté.");
    const q = must(r, withId);
    if (!has(p.res, o.give) || !has(q.res, o.get)) throw new GameError("L'un de vous n'a plus les ressources.");
    for (let i = 0; i < 5; i++) {
      p.res[i] += o.get[i] - o.give[i];
      q.res[i] += o.give[i] - o.get[i];
    }
    say(r, `🤝 ${p.name} et ${q.name} échangent.`, `🤝 ${p.name} and ${q.name} trade.`);
  }
  r.offer = null;
  r.lastActionAt = now;
}

export function endTurn(r: Room, id: string, now = Date.now()) {
  need(r, id, "main");
  r.offer = null;
  r.freeRoads = 0;
  r.cardPlayed = false;
  r.turnIdx = (r.turnIdx + 1) % r.order.length;
  r.turn += 1;
  // temps écoulé : on finit le tour de table, pour que chacun ait joué autant
  if (r.turnIdx === 0 && !alone(r) && r.deadline !== null && now >= r.deadline) {
    const top = Math.max(...r.players.map((p) => points(r, p, true)));
    return endGame(r, r.players.filter((p) => points(r, p, true) === top).map((p) => p.id), true);
  }
  r.phase = "roll";
  clock(r, now);
  checkWin(r); // il a pu gagner des points pendant le tour d'un autre (sentier coupé)
}

/* ------------------------ temps et joueurs virtuels ------------------------ */

/** mise en place : les numéros sont encore cachés */
export const hiddenNumbers = (r: Pick<Room, "phase">) => r.phase === "setupHouse" || r.phase === "setupRoad";
const pips = (n: number) => (n ? 6 - Math.abs(7 - n) : 0);
const spotValue = (r: Room, p: Player, v: number) => {
  const have = new Set([...p.houses, ...p.cities].flatMap((w) => VERTS[w].hexes.map((h) => r.tiles[h].t)));
  const kinds = new Set(VERTS[v].hexes.map((h) => r.tiles[h].t).filter((t) => t !== BARE));
  return (hiddenNumbers(r) ? 0 : VERTS[v].hexes.reduce((s, h) => s + pips(r.tiles[h].n), 0)) + [...kinds].reduce((s, t) => s + (have.has(t) ? 0.3 : 1.2), 0) + (r.ports.some(({ e }) => EDGES[e].a === v || EDGES[e].b === v) ? 0.8 : 0);
};
const best = <T>(list: T[], f: (x: T) => number): T | undefined => list.reduce<{ x?: T; s: number }>((a, x) => { const s = f(x); return s > a.s ? { x, s } : a; }, { s: -Infinity }).x;

/** Intérêt d'un chemin : le meilleur carrefour constructible à 1 ou 2 chemins de là. */
function roadValue(r: Room, p: Player, e: number) {
  let top = 0;
  for (const v of [EDGES[e].a, EDGES[e].b]) {
    const o = ownerAt(r, v);
    if (o && o.id !== p.id) continue;
    if (freeVert(r, v)) top = Math.max(top, spotValue(r, p, v));
    for (const f of VERTS[v].edges) {
      if (f === e || roadOwner(r, f)) continue;
      const w = EDGES[f].a === v ? EDGES[f].b : EDGES[f].a;
      if (freeVert(r, w)) top = Math.max(top, spotValue(r, p, w) * 0.6);
    }
  }
  return top;
}
function autoDiscard(p: Player, n: number) {
  const left = [...p.res], out = zero();
  for (; n > 0; n--) {
    const i = left.indexOf(Math.max(...left));
    left[i] -= 1;
    out[i] += 1;
  }
  return out;
}
/** Un robot accepte s'il reçoit quelque chose qui lui manque sans donner ce qu'il a en un seul exemplaire. */
const botAccepts = (q: Player, gives: number[], gets: number[]) => has(q.res, gives) && sum(gets) >= sum(gives) && gets.some((n, i) => n && !q.res[i]) && gives.every((n, i) => !n || q.res[i] - n >= 1);

const canPlay = (r: Room, p: Player, c: Card) => !r.cardPlayed && p.cards.some((x) => x.c === c && x.turn < r.turn);

function botWolf(r: Room, p: Player): number {
  return best(HEXES.map((_, h) => h).filter((h) => h !== r.wolf), (h) =>
    HEXES[h].verts.reduce((s, v) => {
      const o = ownerAt(r, v);
      if (!o) return s;
      const w = (o.cities.includes(v) ? 2 : 1) * pips(r.tiles[h].n);
      return s + (o.id === p.id ? -3 * w - 2 : w * (1 + points(r, o, false) / 5) + (sum(o.res) ? 1 : 0));
    }, 0))!;
}

/** Un coup d'un robot (ou d'un joueur qui a laissé passer son temps, pour les étapes obligatoires). */
function botStep(r: Room, now: number, rng: Rng) {
  const p = must(r, currentId(r)!);
  const blocked = HEXES[r.wolf].verts.some((v) => ownerAt(r, v)?.id === p.id);
  switch (r.phase) {
    case "setupHouse": return placeHouse(r, p.id, best(houseSpots(r, p, true), (v) => spotValue(r, p, v))!, now);
    case "setupRoad": return placeRoad(r, p.id, best(roadSpots(r, p, p.houses[p.houses.length - 1]), (e) => roadValue(r, p, e))!, now);
    case "roll":
      if (p.bot && blocked && canPlay(r, p, "dog")) return playCard(r, p.id, "dog", [], now);
      return roll(r, p.id, rng, now);
    case "wolf": return moveWolf(r, p.id, botWolf(r, p), rng, now);
    case "steal": return steal(r, p.id, best(victims(r, r.wolf, p.id), (id) => points(r, must(r, id), false) * 10 + sum(must(r, id).res))!, rng, now);
    case "main": return p.bot ? botMain(r, p, blocked, now) : endTurn(r, p.id, now);
  }
}

function botMain(r: Room, p: Player, blocked: boolean, now: number) {
  if (++r.botSteps > 20) return endTurn(r, p.id, now);
  const spots = houseSpots(r, p);
  const roads = roadSpots(r, p);
  const road = best(roads, (e) => roadValue(r, p, e));
  const usefulRoad = road !== undefined && !spots.length && p.houses.length < LIMIT.house && roadValue(r, p, road) > 0;
  if (r.freeRoads && road !== undefined) return placeRoad(r, p.id, road, now);
  if (canPlay(r, p, "dog") && (blocked || p.dogs >= 1)) return playCard(r, p.id, "dog", [], now);
  if (canPlay(r, p, "paths") && usefulRoad) return playCard(r, p.id, "paths", [], now);
  const goals: { b: Build; go: () => void }[] = [];
  if (p.houses.length && p.cities.length < LIMIT.city) goals.push({ b: "city", go: () => placeCity(r, p.id, best(p.houses, (v) => VERTS[v].hexes.reduce((s, h) => s + pips(r.tiles[h].n), 0))!, now) });
  if (spots.length) goals.push({ b: "house", go: () => placeHouse(r, p.id, best(spots, (v) => spotValue(r, p, v))!, now) });
  if (usefulRoad) goals.push({ b: "road", go: () => placeRoad(r, p.id, road, now) });
  if (r.deck.length) goals.push({ b: "card", go: () => buyCard(r, p.id, now) });
  for (const g of goals) if (has(p.res, COST[g.b])) return g.go();
  const rate = rates(r, p);
  for (const g of goals) {
    const miss = COST[g.b].map((n, i) => Math.max(0, n - p.res[i]));
    if (sum(miss) <= 2 && canPlay(r, p, "harvest")) {
      const pick = miss.flatMap((n, i) => Array(n).fill(i) as number[]);
      while (pick.length < 2) pick.push(4);
      const want = zero();
      pick.forEach((k) => (want[k] += 1));
      if (has(r.bank, want)) return playCard(r, p.id, "harvest", pick, now);
    }
    if (canPlay(r, p, "fair") && miss.some((n) => n >= 1)) return playCard(r, p.id, "fair", [miss.indexOf(Math.max(...miss))], now);
    // échanges avec la réserve, seulement s'ils suffisent à construire
    const spare = p.res.map((n, i) => Math.floor(Math.max(0, n - COST[g.b][i]) / rate[i]));
    const get = miss.findIndex((n, i) => n > 0 && r.bank[i] > 0);
    if (get >= 0 && sum(spare) >= sum(miss)) return bankTrade(r, p.id, spare.findIndex((n) => n > 0), get, now);
  }
  endTurn(r, p.id, now);
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits =>
  r.phase === "discard" ? { who: Object.keys(r.owe).filter((id) => !find(r, id)?.bot).map((id) => [id]), until: untimed(r) ? null : r.actBy } : waitFor(find(r, currentId(r)), untimed(r) ? null : r.actBy);

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng, now), now)) return true;
  if (!playing(r)) return false;
  const late = !untimed(r) && r.actBy !== null && now >= r.actBy;
  if (r.phase === "discard") {
    if (!late) return false;
    for (const id of Object.keys(r.owe)) discard(r, id, autoDiscard(must(r, id), r.owe[id]), now);
    return true;
  }
  const p = find(r, currentId(r))!;
  if (p.bot ? now < Math.max(r.lastActionAt + BOT_DELAY_MS, (r.rolledAt ?? 0) + ROLL_SHOW_MS) : !late) return false;
  if (!p.bot && !p.away) {
    p.away = true;
    say(r, `⏱️ ${p.name} n'a pas joué à temps.`, `⏱️ ${p.name} ran out of time.`);
  }
  botStep(r, now, rng);
  return true;
}

/** Un joueur agit : il n'est plus considéré comme absent. */
export function back(r: Room, id: string, now = Date.now()) {
  const p = find(r, id);
  if (!p?.away) return;
  p.away = false;
  if (currentId(r) === id) r.actBy = now + turnMs(r, TURN_MS);
}

/* ------------------------------- pilotage ------------------------------- */

export function createSolo(studentName: string, target: number, rng: Rng = Math.random) {
  const r = createRoom({ name: `Solo · ${studentName}`, maxPlayers: SOLO_PLAYERS, autoStart: false, target, minutes: 0 });
  r.solo = true;
  const me = join(r, studentName, rng);
  for (const n of BOT_NAMES.slice(0, SOLO_PLAYERS - 1)) r.players.push(newPlayer(n, rng, true));
  startGame(r, rng);
  return { room: r, me };
}
export function replaySolo(r: Room, playerId: string, rng: Rng = Math.random) {
  if (!r.solo) throw new GameError("Seul le formateur peut relancer cette partie.");
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  if (!find(r, playerId)) throw new GameError("Tu ne fais pas partie de cette salle.");
  startGame(r, rng);
}
export function backToLobby(r: Room) {
  r.phase = "lobby";
  r.actBy = r.deadline = null;
  r.offer = null;
  r.winners = [];
  r.order = [];
  if (!r.solo) r.players = r.players.filter((p) => !p.bot);
}
/** Retirer un joueur ; en pleine partie, un robot prend sa place (ses constructions restent). */
export function kick(r: Room, id: string, rng: Rng = Math.random, now = Date.now()) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (!playing(r)) {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    r.winners = r.winners.filter((x) => x !== id);
    return;
  }
  if (p.bot) throw new GameError("C'est déjà un robot.");
  say(r, `🤖 Un robot remplace ${p.name}.`, `🤖 A robot replaces ${p.name}.`);
  Object.assign(p, { name: `Robot (${p.name.split(" ")[0]})`, bot: true, look: null, away: false, token: randomId(24, rng) });
  if (r.players.every((x) => x.bot)) return backToLobby(r);
  if (r.owe[id]) discard(r, id, autoDiscard(p, r.owe[id]), now);
  if (r.offer) r.offer.yes = r.offer.yes.filter((x) => x !== id);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const cur = currentId(r);
  const mine = !!me && cur === me.id;
  const over = r.phase === "end";
  const pts = r.players.map((p) => points(r, p, true));
  return {
    id: r.id, name: r.name, maxPlayers: r.maxPlayers, autoStart: r.autoStart, target: r.target, minutes: r.minutes, fill: r.fill, solo: !!r.solo, speed: speedOf(r.speed),
    phase: r.phase, turn: r.turn, current: cur, order: r.order,
    /** n = 0 : pas de numéro, ou numéro encore caché */
    tiles: hiddenNumbers(r) ? r.tiles.map((x) => ({ t: x.t, n: 0 })) : r.tiles, ports: r.ports, wolf: r.wolf, bank: r.bank, deck: r.deck.length,
    dice: r.dice, rolls: r.rolls ?? 0, rolled: r.rolledTurn === r.turn, gains: r.gains, flows: r.flows ?? [], owe: r.phase === "discard" ? r.owe : {}, freeRoads: r.freeRoads, offer: r.offer, longest: r.longest, pack: r.pack,
    actBy: untimed(r) ? null : r.actBy, deadline: alone(r) ? null : r.deadline, timeUp: !!r.timeUp,
    players: r.players.map((p, i) => ({
      id: p.id, name: p.name, look: p.look ?? null, bot: !!p.bot, away: !!p.away, wins: p.wins,
      cards: sum(p.res), alpage: p.cards.length, dogs: p.dogs, trail: pathLength(r, p),
      houses: p.houses, cities: p.cities, roads: p.roads,
      points: points(r, p, over || admin), feasts: over ? p.cards.filter((c) => c.c === "feast").length : 0,
      place: over ? 1 + pts.filter((x) => x > pts[i]).length : null,
      res: admin ? p.res : null,
    })),
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(),
    log: r.log.slice(-15),
    winners: r.winners,
    me: me
      ? {
          id: me.id, name: me.name, res: me.res, points: points(r, me, true), rates: rates(r, me),
          cards: me.cards.map((c) => ({ c: c.c, ready: c.c !== "feast" && mine && !r.cardPlayed && c.turn < r.turn && (r.phase === "main" || (c.c === "dog" && r.phase === "roll")) })),
          /** où il peut construire en ce moment (coût non vérifié) */
          spots: !mine ? null : {
            houses: r.phase === "setupHouse" || r.phase === "main" ? houseSpots(r, me, r.phase === "setupHouse") : [],
            roads: r.phase === "setupRoad" ? roadSpots(r, me, me.houses[me.houses.length - 1]) : r.phase === "main" ? roadSpots(r, me) : [],
            cities: r.phase === "main" && me.cities.length < LIMIT.city ? me.houses : [],
            victims: r.phase === "steal" ? victims(r, r.wolf, me.id) : [],
          },
        }
      : null,
  };
}
export type RoomView = ReturnType<typeof viewFor>;
