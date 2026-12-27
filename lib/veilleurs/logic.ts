/**
 * « Les Veilleurs du Val » — 2 à 4 joueurs, tous ensemble contre la brume. Construction de paquet (lib/veilleurs/data.ts).
 *
 *  - Chacun choisit son héros et reçoit son paquet de 10 cartes ; 5 en main.
 *  - Au début d'un tour, une carte Nuit : les créatures avancent sur leur chemin, ou les joueurs perdent du courage.
 *  - Le joueur joue ses cartes : les noisettes achètent au marché, la lumière disperse les créatures (les dégâts restent).
 *  - Coin du feu : une fois par tour, laisser une carte à un camarade ; une fois par tour, prendre celle qui y est.
 *  - Fin du tour : tout est défaussé (noisettes et lumière en trop perdues), on repioche 5 cartes, les chemins vides se remplissent.
 *  - Une créature au village éteint des lanternes puis repart au bout du chemin. À 0 courage : 1 lanterne s'éteint aussi.
 *  - Toutes les créatures dispersées, Grande Brume comprise : victoire de tous. Plus de lanterne : défaite de tous.
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import { speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { BEASTS, cardOf, HERO_IDS, HEROES, LEVEL_IDS, LEVELS, marketCards, NIGHTS, PATHS, starter, type Fx, type HeroId, type LevelId, type Trait, type Txt } from "./data.ts";

export * from "./data.ts";
export const MIN_PLAYERS = 2, MAX_PLAYERS = 4;
export const HAND = 5, COURAGE = 10, REST = 5, STEPS = 3, MARKET = 6, REFRESH = 1;
export const TURN_MS = 75_000, BOT_DELAY_MS = 1600;
/** Carte Nuit : l'écran la montre NIGHT_SHOW_MS avant ses effets ; le temps du tour et les robots attendent NIGHT_MS. */
export const NIGHT_MS = 4500, NIGHT_SHOW_MS = 3800;
export const BOT_NAMES = ["Robot Max", "Robot Ada", "Robot Léo"];

export type Player = {
  look?: AvatarConfig | null; id: string; token: string; name: string; joinedAt: number;
  hero: HeroId | null; courage: number; hand: string[]; deck: string[]; trash: string[]; played: string[];
  /** créatures dispersées, lumière donnée */
  beaten: number; lit: number; wins: number; away?: boolean; bot?: boolean; staff?: boolean;
};
export type Foe = { kind: string; hp: number; max: number; at: number };
export type Phase = "lobby" | "pick" | "play" | "end";
export type Turn = { nuts: number; light: number; bought: number; litCard: boolean; pushed: boolean; left: boolean; took: boolean };
export type Room = {
  id: string; name: string; maxPlayers: number; autoStart: boolean; fill: boolean; level: LevelId; speed?: Speed;
  phase: Phase; players: Player[]; order: string[]; turnIdx: number; turns: number;
  lamps: number; foes: (Foe | null)[]; queue: string[]; beaten: number; total: number;
  market: string[]; stock: string[]; nights: string[]; night: string | null;
  fire: { card: string; by: string } | null; turn: Turn;
  actBy: number | null; lastActionAt: number;
  log: Txt[]; /** lignes du journal depuis le début de la partie */ logged: number;
  won: boolean; gamesPlayed: number; solo?: boolean;
  chat?: import("../chat.ts").ChatMessage[]; createdAt: number; updatedAt: number;
};
type Rng = () => number;

const levelOf = (x: unknown): LevelId => (LEVEL_IDS.includes(x as LevelId) ? (x as LevelId) : "douce");
const TURN = (): Turn => ({ nuts: 0, light: 0, bought: 0, litCard: false, pushed: false, left: false, took: false });
const FRESH = () => ({ hero: null as HeroId | null, courage: COURAGE, hand: [] as string[], deck: [] as string[], trash: [] as string[], played: [] as string[], beaten: 0, lit: 0, away: false });
const EMPTY = () => ({ order: [] as string[], turnIdx: 0, turns: 0, lamps: 0, foes: [null, null, null] as (Foe | null)[], queue: [] as string[], beaten: 0, total: 0, market: [] as string[], stock: [] as string[], nights: [] as string[], night: null, fire: null, turn: TURN(), log: [] as Txt[], logged: 0, won: false, actBy: null });

export function createRoom(o: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; fill?: boolean; level?: unknown }): Room {
  const name = o.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(o.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS)) throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const now = Date.now();
  return { id: randomId(8), name, maxPlayers, autoStart: o.autoStart ?? true, fill: !!o.fill, level: levelOf(o.level), speed: speedOf(o.speed), phase: "lobby", players: [], ...EMPTY(), lastActionAt: now, gamesPlayed: 0, createdAt: now, updatedAt: now };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const must = (r: Room, id: string) => find(r, id)!;
const playing = (r: Room) => r.phase === "play" || r.phase === "pick";
/** joueur dont c'est le tour (null pendant le choix des héros : tous choisissent en même temps) */
export const currentId = (r: Room) => (r.phase === "play" ? (r.order[r.turnIdx] ?? null) : null);
const say = (r: Room, fr: string, en: string) => {
  r.log.push([fr, en]);
  r.logged++;
  if (r.log.length > 60) r.log.shift();
};
const newPlayer = (name: string, rng: Rng, bot?: boolean): Player => ({ id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(), ...FRESH(), wins: 0, ...(bot ? { bot } : {}) });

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

export function startGame(r: Room, rng: Rng = Math.random, now = Date.now()) {
  if (playing(r)) throw new GameError("La partie est déjà en cours.");
  const humans = r.solo ? r.players : r.players.filter((p) => !p.bot);
  if (humans.length + (r.fill && !r.solo && humans.length ? r.maxPlayers - humans.length : 0) < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  r.players = humans;
  if (r.fill && !r.solo) for (let i = 0; r.players.length < r.maxPlayers; i++) r.players.push(newPlayer(BOT_NAMES[i], rng, true));
  for (const p of r.players) Object.assign(p, FRESH());
  Object.assign(r, EMPTY(), { phase: "pick", gamesPlayed: r.gamesPlayed + 1, lastActionAt: now, actBy: now + turnMs(r, TURN_MS) });
}

/** Choisir son héros ; quand tous les vrais joueurs ont choisi, les robots prennent les autres et la nuit commence. */
export function pick(r: Room, id: string, h: unknown, now = Date.now(), rng: Rng = Math.random) {
  const p = find(r, id);
  if (r.phase !== "pick" || !p) throw new GameError("Ce n'est pas le moment.");
  if (!HERO_IDS.includes(h as HeroId)) throw new GameError("Héros inconnu.");
  if (r.players.some((x) => x.id !== id && x.hero === h)) throw new GameError("Ce héros est déjà pris.");
  p.hero = h as HeroId;
  if (r.players.every((x) => x.bot || x.hero)) begin(r, now, rng);
}
function begin(r: Room, now: number, rng: Rng) {
  for (const p of r.players) {
    p.hero ??= shuffle(HERO_IDS.filter((h) => !r.players.some((x) => x.hero === h)), rng)[0];
    p.deck = shuffle(starter(p.hero), rng);
    drawCards(p, HAND, rng);
  }
  const L = LEVELS[r.level];
  r.queue = [...L.waves.flatMap((n, w) => shuffle(Object.keys(BEASTS).filter((k) => BEASTS[k].wave === w + 1), rng).slice(0, n)), "boss"];
  r.total = r.queue.length;
  r.lamps = L.lamps;
  r.stock = shuffle(marketCards(), rng);
  r.market = r.stock.splice(0, MARKET);
  r.order = shuffle(r.players.map((p) => p.id), rng);
  r.phase = "play";
  fillPaths(r);
  say(r, "🌙 La nuit tombe sur le Val. Veillez bien !", "🌙 Night falls on the valley. Keep watch!");
  clock(r, now);
}
function clock(r: Room, now: number) {
  r.lastActionAt = now;
  r.actBy = now + turnMs(r, TURN_MS);
}
function fillPaths(r: Room) {
  const L = LEVELS[r.level];
  for (let i = 0; i < PATHS.length && r.queue.length && r.foes.filter(Boolean).length < L.paths; i++) {
    if (r.foes[i]) continue;
    // la Grande Brume attend que toutes les autres soient parties
    if (r.queue[0] === "boss" && r.foes.some(Boolean)) return;
    const k = r.queue.shift()!, hp = Math.round(BEASTS[k].hp * L.hp[Math.min(2, Math.max(0, r.players.length - 2))]);
    r.foes[i] = { kind: k, hp, max: hp, at: STEPS };
    say(r, `${BEASTS[k].e} ${BEASTS[k].name[0]} arrive (${PATHS[i].name[0]}).`, `${BEASTS[k].e} ${BEASTS[k].name[1]} appears (${PATHS[i].name[1]}).`);
  }
}
function drawCards(p: Player, n: number, rng: Rng) {
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) {
      if (!p.trash.length) return;
      p.deck = shuffle(p.trash, rng);
      p.trash = [];
    }
    p.hand.push(p.deck.shift()!);
  }
}

/* ------------------------------- la brume ------------------------------- */

export const hasTrait = (r: Pick<Room, "foes">, t: Trait) => r.foes.some((f) => f && BEASTS[f.kind].trait === t);
function dim(r: Room, n: number) {
  r.lamps = Math.max(0, r.lamps - n);
  if (!r.lamps && r.phase === "play") finish(r, false);
}
function heal(p: Player, n: number) {
  p.courage = Math.min(COURAGE, p.courage + n);
}
function scare(r: Room, p: Player, n: number) {
  p.courage -= n;
  if (p.courage > 0) return;
  // à bout de courage : il se repose un peu, une lanterne s'éteint et il perd la moitié de sa main
  p.courage = REST;
  p.trash.push(...p.hand.splice(0, Math.floor(p.hand.length / 2)));
  say(r, `😰 ${p.name} n'a plus de courage : une lanterne s'éteint.`, `😰 ${p.name} has run out of courage: a lantern goes out.`);
  dim(r, 1);
}
function step(r: Room, i: number) {
  const f = r.foes[i];
  if (!f || r.phase !== "play") return;
  const b = BEASTS[f.kind];
  f.at -= b.trait === "fast" ? 2 : 1;
  if (f.at > 0) return;
  f.at = STEPS;
  say(r, `💥 ${b.name[0]} atteint le village : ${b.bite} lanterne${b.bite > 1 ? "s" : ""} en moins.`, `💥 ${b.name[1]} reaches the village: ${b.bite} lantern${b.bite > 1 ? "s" : ""} lost.`);
  dim(r, b.bite);
}
/** Début du tour : effets des créatures, puis une carte Nuit (pas au tout premier tour). */
function nightfall(r: Room, rng: Rng) {
  const p = must(r, r.order[r.turnIdx]);
  if (!r.nights.length) r.nights = shuffle(Object.entries(NIGHTS).flatMap(([k, n]) => Array<string>(n.copies).fill(k)), rng);
  const k = (r.night = r.nights.shift()!), n = NIGHTS[k];
  say(r, `${n.e} ${n.name[0]} : ${n.text[0]}`, `${n.e} ${n.name[1]}: ${n.text[1]}`);
  if (hasTrait(r, "scare")) scare(r, p, 1);
  if (k.startsWith("path")) step(r, Number(k[4]));
  else if (k === "surge") r.foes.forEach((_, i) => step(r, i));
  else if (k === "fright") scare(r, p, 2);
  else if (k === "chill") r.players.forEach((x) => scare(r, x, 1));
  else if (k === "calm") r.players.forEach((x) => heal(x, 1));
  else if (k === "gust" && p.hand.length) p.trash.push(...p.hand.splice(Math.floor(rng() * p.hand.length), 1));
}

/* ------------------------------------ jouer ------------------------------------ */

function turnOf(r: Room, id: string) {
  if (r.phase !== "play") throw new GameError("Ce n'est pas le moment.");
  if (currentId(r) !== id) throw new GameError("Ce n'est pas ton tour.");
  return must(r, id);
}
/** La créature la plus proche du village (la plus forte, à égalité). */
export const nearest = (r: Pick<Room, "foes">) => r.foes.map((f, i) => ({ f, i })).filter((x) => x.f).sort((a, b) => a.f!.at - b.f!.at || b.f!.hp - a.f!.hp)[0]?.i ?? -1;
function apply(r: Room, p: Player, fx: Fx, rng: Rng, friends = 0) {
  r.turn.nuts += fx.n ?? 0;
  r.turn.light += (fx.l ?? 0) + (fx.perFriend ?? 0) * friends;
  if (fx.c) heal(p, fx.c);
  if (fx.all) r.players.forEach((x) => heal(x, fx.all!));
  if (fx.lamp) r.lamps = Math.min(LEVELS[r.level].lamps, r.lamps + fx.lamp);
  const i = fx.push ? nearest(r) : -1;
  if (i >= 0) r.foes[i]!.at = Math.min(STEPS, r.foes[i]!.at + fx.push!);
  if (fx.draw && !hasTrait(r, "hush")) drawCards(p, fx.draw, rng);
}

export function play(r: Room, id: string, card: unknown, or = false, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id);
  if (!p.hand.includes(card as string)) throw new GameError("Cette carte n'est pas dans ta main.");
  const c = cardOf(card as string), fx = or && c.or ? c.or : c.fx;
  const friends = p.played.filter((x) => cardOf(x).type === "ami").length;
  p.hand = p.hand.filter((x) => x !== card);
  p.played.push(card as string);
  if (fx.l && p.hero === "smith" && !r.turn.litCard) r.turn.light++;
  if (fx.l) r.turn.litCard = true;
  apply(r, p, fx, rng, friends);
  r.lastActionAt = now;
}
/** Jouer d'un coup toutes les cartes sans choix, sauf celles qui font piocher (jouées ensuite si on en pioche d'autres). */
export function playAll(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id);
  for (let c; (c = p.hand.find((x) => !cardOf(x).or)); ) play(r, id, c, false, now, rng);
}

/** Éclairer une créature : toute la lumière utile y passe. */
export function hit(r: Room, id: string, path: unknown, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id), f = r.foes[path as number];
  if (!f) throw new GameError("Choisis une créature.");
  if (!r.turn.light) throw new GameError("Tu n'as pas de lumière : joue d'abord des cartes.");
  const n = Math.min(r.turn.light, f.hp), b = BEASTS[f.kind];
  r.turn.light -= n;
  f.hp -= n;
  p.lit += n;
  r.lastActionAt = now;
  if (f.hp > 0) {
    if (p.hero === "shepherd" && n >= 3 && !r.turn.pushed) {
      r.turn.pushed = true;
      f.at = Math.min(STEPS, f.at + 1);
    }
    return say(r, `🔆 ${p.name} éclaire ${b.name[0]} (−${n}).`, `🔆 ${p.name} lights up ${b.name[1]} (−${n}).`);
  }
  r.foes[path as number] = null;
  r.beaten++;
  p.beaten++;
  say(r, `🌟 ${p.name} disperse ${b.name[0]} !`, `🌟 ${p.name} dispels ${b.name[1]}!`);
  if (r.beaten === r.total) return finish(r, true);
  apply(r, p, b.gift, rng);
}

/** Prix d'une carte du marché pour ce joueur, maintenant. */
export const priceOf = (r: Pick<Room, "foes" | "turn">, p: Pick<Player, "hero">, card: string) => Math.max(0, cardOf(card).cost + (hasTrait(r, "veil") ? 1 : 0) - (p.hero === "bee" && !r.turn.bought ? 1 : 0));
export function buy(r: Room, id: string, card: unknown, now = Date.now()) {
  const p = turnOf(r, id), i = r.market.indexOf(card as string);
  if (i < 0) throw new GameError("Cette carte n'est plus au marché.");
  const price = priceOf(r, p, card as string);
  if (price > r.turn.nuts) throw new GameError("Tu n'as pas assez de noisettes.");
  r.turn.nuts -= price;
  if (p.hero === "inventor" && !r.turn.bought) p.deck.unshift(card as string);
  else p.trash.push(card as string);
  r.turn.bought++;
  const next = r.stock.shift();
  if (next) r.market[i] = next;
  else r.market.splice(i, 1);
  r.lastActionAt = now;
  const c = cardOf(card as string);
  say(r, `🛒 ${p.name} achète « ${c.name[0]} ».`, `🛒 ${p.name} buys “${c.name[1]}”.`);
}
/** Changer tout le marché. */
export function refresh(r: Room, id: string, now = Date.now()) {
  turnOf(r, id);
  if (r.turn.nuts < REFRESH) throw new GameError("Tu n'as pas assez de noisettes.");
  if (!r.stock.length) throw new GameError("Il n'y a plus d'autres cartes.");
  r.turn.nuts -= REFRESH;
  r.stock.push(...r.market);
  r.market = r.stock.splice(0, MARKET);
  r.lastActionAt = now;
}

const fireOpen = (r: Room) => {
  if (hasTrait(r, "dark")) throw new GameError("Une créature empêche d'approcher du feu.");
};
export function give(r: Room, id: string, card: unknown, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id);
  fireOpen(r);
  if (r.turn.left) throw new GameError("Tu as déjà laissé une carte ce tour-ci.");
  if (r.fire) throw new GameError("Il y a déjà une carte au coin du feu.");
  if (!p.hand.includes(card as string)) throw new GameError("Cette carte n'est pas dans ta main.");
  p.hand = p.hand.filter((x) => x !== card);
  r.fire = { card: card as string, by: id };
  r.turn.left = true;
  r.lastActionAt = now;
  if (p.hero === "teller" && !hasTrait(r, "hush")) drawCards(p, 1, rng);
  const c = cardOf(card as string);
  say(r, `🔥 ${p.name} laisse « ${c.name[0]} » au coin du feu.`, `🔥 ${p.name} leaves “${c.name[1]}” by the fire.`);
}
export function take(r: Room, id: string, now = Date.now()) {
  const p = turnOf(r, id);
  fireOpen(r);
  if (!r.fire) throw new GameError("Il n'y a rien au coin du feu.");
  if (r.fire.by === id) throw new GameError("Cette carte est pour un camarade.");
  if (r.turn.took) throw new GameError("Tu as déjà pris une carte ce tour-ci.");
  p.hand.push(r.fire.card);
  const c = cardOf(r.fire.card);
  r.fire = null;
  r.turn.took = true;
  r.lastActionAt = now;
  say(r, `🔥 ${p.name} prend « ${c.name[0]} ».`, `🔥 ${p.name} takes “${c.name[1]}”.`);
}

export function endTurn(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id);
  if (p.hero === "healer") heal([...r.players].sort((a, b) => a.courage - b.courage)[0], 2);
  p.trash.push(...p.hand, ...p.played);
  p.hand = [];
  p.played = [];
  drawCards(p, HAND, rng);
  fillPaths(r);
  r.turn = TURN();
  r.turnIdx = (r.turnIdx + 1) % r.order.length;
  r.turns++;
  nightfall(r, rng);
  if (r.phase === "play") clock(r, now + NIGHT_MS);
}
function finish(r: Room, won: boolean) {
  Object.assign(r, { phase: "end", won, actBy: null });
  if (won) r.players.forEach((p) => p.wins++);
  if (won) say(r, "🌅 Le jour se lève : le Val est sauvé !", "🌅 Dawn breaks: the valley is safe!");
  else say(r, "🌫️ La dernière lanterne s'est éteinte…", "🌫️ The last lantern has gone out…");
}

/* ------------------------ robots, temps et conseils ------------------------ */

export type Move = { a: "take" } | { a: "play"; card: string; or: boolean } | { a: "hit"; path: number } | { a: "buy"; card: string } | { a: "end" };
/** Valeur d'une carte à acheter : économie au début, lumière ensuite. */
function worth(r: Room, card: string) {
  const c = cardOf(card), late = r.beaten / r.total, value = (f: Fx) =>
    (f.n ?? 0) * (1.5 - 1.5 * late) + (f.l ?? 0) * (1.3 + late) + (f.perFriend ?? 0) + (f.c ?? 0) * 0.3 + (f.all ?? 0) * 0.25 * r.players.length
    + (f.draw ?? 0) * 1.5 + (f.lamp ?? 0) * (r.lamps < LEVELS[r.level].lamps ? 2.5 : 0.5) + (f.push ?? 0) * 1.4;
  return Math.max(value(c.fx), c.or ? value(c.or) + 0.3 : 0);
}
/** Le coup que jouerait un robot : aussi le conseil 💡 donné au joueur. */
export function bestMove(r: Room, p: Player): Move {
  if (r.fire && r.fire.by !== p.id && !r.turn.took && !hasTrait(r, "dark") && cardOf(r.fire.card).type !== "start") return { a: "take" };
  const simple = p.hand.find((c) => !cardOf(c).or);
  if (simple) return { a: "play", card: simple, or: false };
  const foes = r.foes.map((f, path) => ({ f, path })).filter((x) => x.f) as { f: Foe; path: number }[];
  if (p.hand.length) {
    const card = p.hand[0], c = cardOf(card), urgent = foes.some(({ f }) => f.at === 1 || f.hp <= r.turn.light + 3);
    if (c.or!.c) return { a: "play", card, or: p.courage <= 5 };
    const lightFirst = !!c.fx.l;
    return { a: "play", card, or: urgent || r.beaten * 2 > r.total ? !lightFirst : lightFirst };
  }
  if (r.turn.light && foes.length) {
    const danger = ({ f }: { f: Foe }) => (STEPS - f.at) * 3 + BEASTS[f.kind].bite * 2 + (BEASTS[f.kind].trait ? 2 : 0) + (f.hp <= r.turn.light ? 12 : 0) - f.hp * 0.2;
    return { a: "hit", path: foes.sort((a, b) => danger(b) - danger(a))[0].path };
  }
  const buyable = r.market.filter((c) => priceOf(r, p, c) <= r.turn.nuts).sort((a, b) => worth(r, b) - worth(r, a));
  return buyable.length ? { a: "buy", card: buyable[0] } : { a: "end" };
}
export function doMove(r: Room, id: string, m: Move, now = Date.now(), rng: Rng = Math.random) {
  if (m.a === "take") take(r, id, now);
  else if (m.a === "play") play(r, id, m.card, m.or, now, rng);
  else if (m.a === "hit") hit(r, id, m.path, now, rng);
  else if (m.a === "buy") buy(r, id, m.card, now);
  else endTurn(r, id, now, rng);
}
/** Un pas d'un robot ; il joue toutes ses cartes d'un coup. */
export function botStep(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  const p = must(r, id);
  let m = bestMove(r, p);
  const cards = m.a === "play";
  doMove(r, id, m, now, rng);
  while (cards && r.phase === "play" && (m = bestMove(r, p)).a === "play") doMove(r, id, m, now, rng);
}
/** Finit le tour en cours à la place du joueur. */
function finishTurn(r: Room, id: string, now: number, rng: Rng) {
  const t = r.turns;
  for (let i = 0; i < 80 && r.phase === "play" && r.turns === t; i++) botStep(r, id, now, rng);
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits =>
  r.phase === "pick" ? { who: r.players.filter((p) => !p.bot && !p.hero).map((p) => [p.id]), until: untimed(r) ? null : r.actBy } : waitFor(find(r, currentId(r)), untimed(r) ? null : r.actBy);

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng, now), now)) return true;
  if (r.phase === "pick") {
    if (untimed(r) || r.actBy === null || now < r.actBy) return false;
    begin(r, now, rng);
    return true;
  }
  const p = find(r, currentId(r));
  if (!p) return false;
  if (p.bot) {
    if (now < r.lastActionAt + BOT_DELAY_MS) return false;
    botStep(r, p.id, now, rng);
    return true;
  }
  if (untimed(r) || r.actBy === null || now < r.actBy) return false;
  if (!p.away) {
    p.away = true;
    say(r, `⏱️ ${p.name} n'a pas joué à temps.`, `⏱️ ${p.name} ran out of time.`);
  }
  finishTurn(r, p.id, now, rng);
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

export function createSolo(studentName: string, bots = 1, level: unknown = "douce", rng: Rng = Math.random) {
  const n = Math.min(MAX_PLAYERS - 1, Math.max(1, Math.floor(bots) || 1));
  const r = createRoom({ name: `Solo · ${studentName}`, maxPlayers: n + 1, autoStart: false, level });
  r.solo = true;
  const me = join(r, studentName, rng);
  for (const b of BOT_NAMES.slice(0, n)) r.players.push(newPlayer(b, rng, true));
  startGame(r, rng);
  return { room: r, me };
}
/** Seul avec des robots : ils finissent leurs tours d'un coup. */
export function skipBots(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  if (!r.solo || !find(r, id)) throw new GameError("Ce n'est pas le moment.");
  for (let i = 0; i < MAX_PLAYERS && r.phase === "play" && must(r, currentId(r)!).bot; i++) finishTurn(r, currentId(r)!, now, rng);
}
export function replaySolo(r: Room, playerId: string, rng: Rng = Math.random) {
  if (!r.solo) throw new GameError("Seul le formateur peut relancer cette partie.");
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  if (!find(r, playerId)) throw new GameError("Tu ne fais pas partie de cette salle.");
  startGame(r, rng);
}
export function backToLobby(r: Room) {
  Object.assign(r, EMPTY(), { phase: "lobby" });
  if (!r.solo) r.players = r.players.filter((p) => !p.bot);
  for (const p of r.players) Object.assign(p, FRESH());
}
/** Retirer un joueur ; en pleine partie, un robot prend sa place. */
export function kick(r: Room, id: string, rng: Rng = Math.random, now = Date.now()) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (!playing(r)) {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    return;
  }
  if (p.bot) throw new GameError("C'est déjà un robot.");
  say(r, `🤖 Un robot remplace ${p.name}.`, `🤖 A robot replaces ${p.name}.`);
  Object.assign(p, { name: `Robot (${p.name.split(" ")[0]})`, bot: true, look: null, away: false, token: randomId(24, rng) });
  if (r.players.every((x) => x.bot)) return backToLobby(r);
  if (r.phase === "pick" && r.players.every((x) => x.bot || x.hero)) begin(r, now, rng);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

/** Jeu d'équipe : les mains sont visibles de tous les joueurs ; les pioches, jamais. */
export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId), cur = currentId(r), mine = !!me && cur === me.id, inside = !!me || admin;
  return {
    id: r.id, name: r.name, maxPlayers: r.maxPlayers, autoStart: r.autoStart, fill: r.fill, solo: !!r.solo, speed: speedOf(r.speed), level: r.level,
    phase: r.phase, current: cur, order: r.order, turns: r.turns, won: r.won, night: r.night, turn: r.turn,
    lamps: r.lamps, maxLamps: LEVELS[r.level].lamps, foes: r.foes, beaten: r.beaten, total: r.total, fire: r.fire,
    market: r.market.map((id) => ({ id, price: me && r.phase === "play" ? priceOf(r, mine ? me : { hero: null }, id) : cardOf(id).cost })), stock: r.stock.length,
    players: r.players.map((p) => ({
      id: p.id, name: p.name, look: p.look ?? null, bot: !!p.bot, away: !!p.away, wins: p.wins, hero: p.hero, courage: p.courage, beaten: p.beaten, lit: p.lit,
      deck: p.deck.length, trash: p.trash.length, hand: inside ? p.hand : [], played: p.played,
    })),
    actBy: untimed(r) ? null : r.actBy, restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }), serverNow: Date.now(),
    log: r.log.slice(-25), logged: r.logged,
    me: me ? { id: me.id, name: me.name, hint: mine ? bestMove(r, me) : null } : null,
  };
}
export type RoomView = ReturnType<typeof viewFor>;
