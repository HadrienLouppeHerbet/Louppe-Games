/**
 * « Président » — jeu de cartes traditionnel (52 cartes, 3 à 7 joueurs) : vider sa main le premier.
 *
 *  - Force : 3, 4 … 10, valet, dame, roi, as, 2. Le premier pose 1 à 4 cartes de même valeur ; les suivants posent
 *    le même nombre de cartes, de force égale ou supérieure, ou passent (on ne rejoue alors plus avant le tas suivant).
 *  - La carte la plus forte (le 2) ferme le tas tout de suite. Celui qui a posé en dernier vide le tas et rejoue.
 *  - Carré magique : quatre cartes de même valeur à la suite sur le tas (4 d'un coup, 2 paires ou 4 cartes une par une)
 *    ferment le tas ; celui qui le complète rejoue.
 *  - « Ta gueule ! » : poser la même valeur que le joueur d'avant fait sauter le tour du suivant. Il n'a pas passé :
 *    s'il est le seul à pouvoir encore répondre, la main lui revient (on ne gagne pas le tas sans le laisser jouer).
 *  - Finir sur la carte la plus forte (le 2, ou le 3 en révolution) : trou du cul d'office. S'il y a plusieurs fautifs,
 *    le premier reste trou du cul et les suivants se placent juste devant lui.
 *  - Quatre cartes identiques d'un coup : aussi une révolution, l'ordre des forces s'inverse jusqu'à la fin de la manche.
 *  - Dès la 2e manche, le trou du cul donne ses 2 meilleures cartes au président, qui lui en rend 2 au choix
 *    (1 carte entre le vice-président et le vice trou du cul, à partir de 4 joueurs). Le trou du cul commence.
 *  - Points d'une manche : le nombre de joueurs qu'on a battus. Le plus de points après `rounds` manches gagne.
 */
import { speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 7;
export const SOLO_PLAYERS = 4;
export const ROUND_CHOICES = [3, 5, 8] as const;
export const DEFAULT_ROUNDS = 5;
export const TURN_MS = 25_000;
export const SWAP_MS = 30_000;
/** aucune carte jouable : on passe tout seul */
export const STUCK_MS = 3500;
export const TRICK_END_MS = 2200;
export const MAGIC_MS = 3500;
export const ROUND_END_MS = 12_000;
export const BOT_DELAY_MS = 1500;
const BOT_NAMES = ["Robot Ada", "Robot Max", "Robot Lia", "Robot Tom"];

/** Cartes 0 à 51 : valeur = c >> 2 (0 = le 3 … 8 = valet, 9 = dame, 10 = roi, 11 = as, 12 = le 2), famille = c & 3 (♣ ♦ ♥ ♠). */
export const VALUES = ["3", "4", "5", "6", "7", "8", "9", "10", "V", "D", "R", "A", "2"];
export const VALUES_EN = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"];
export const valueOf = (c: number) => c >> 2;
export const TOP = 12;
export const strength = (v: number, revolution: boolean) => (revolution ? TOP - v : v);

export type Title = "president" | "vice" | "neutral" | "viceLast" | "last";
export function titleOf(place: number, n: number): Title {
  if (place === 0) return "president";
  if (place === n - 1) return "last";
  if (n >= 4 && place === 1) return "vice";
  if (n >= 4 && place === n - 2) return "viceLast";
  return "neutral";
}

export type Player = {
  look?: AvatarConfig | null;
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  hand: number[];
  points: number;
  /** titre gagné à la manche précédente */
  title: Title | null;
  away?: boolean;
  wins: number;
  bot?: boolean;
  staff?: boolean;
};
export type Phase = "lobby" | "swap" | "play" | "trickEnd" | "roundEnd" | "end";
export type Play = { playerId: string; cards: number[] };
/** cartes échangées en début de manche (vues seulement par les deux joueurs) */
export type Swap = { from: string; to: string; cards: number[] };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  rounds: number;
  /** compléter la table avec des robots au lancement */
  fill: boolean;
  phase: Phase;
  players: Player[];
  /** tempo choisi à la création (lib/timer.ts) */
  speed?: Speed;
  order: string[];
  round: number;
  turnIdx: number;
  /** le tas : ce qui a été posé depuis qu'il est vide */
  pile: Play[];
  passed: string[];
  /** joueur dont le tour vient d'être sauté (« Ta gueule ! ») */
  skipped?: string | null;
  revolution: boolean;
  /** joueurs qui ont fini, dans l'ordre (les fautifs n'y entrent qu'en fin de manche) */
  ranks: string[];
  /** joueurs qui ont fini sur la carte la plus forte, dans l'ordre : le premier est trou du cul */
  burned?: string[];
  /** ordre d'arrivée de la manche précédente */
  lastRanks: string[];
  /** échange : nombre de cartes que le président et le vice-président doivent encore rendre */
  owe: Record<string, number>;
  swaps: Swap[];
  trickWinner: string | null;
  phaseEndsAt: number | null;
  /** fin du temps pour agir */
  actBy: number | null;
  lastActionAt: number;
  skipVotes: string[];
  log: [string, string][];
  winners: string[];
  gamesPlayed: number;
  solo?: boolean;
  chat?: import("../chat.ts").ChatMessage[];
  createdAt: number;
  updatedAt: number;
};
type Rng = () => number;

export function createRoom(o: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; rounds?: number; fill?: boolean }): Room {
  const name = o.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(o.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS)) throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const now = Date.now();
  return {
    id: randomId(8), name, maxPlayers, autoStart: o.autoStart ?? true, rounds: Math.min(12, Math.max(1, Math.floor(o.rounds || DEFAULT_ROUNDS))), fill: !!o.fill,
    speed: speedOf(o.speed), phase: "lobby", players: [], order: [], round: 0, turnIdx: 0, pile: [], passed: [], revolution: false, ranks: [], lastRanks: [], owe: {}, swaps: [],
    trickWinner: null, phaseEndsAt: null, actBy: null, lastActionAt: now, skipVotes: [], log: [], winners: [], gamesPlayed: 0, createdAt: now, updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const must = (r: Room, id: string) => find(r, id)!;
const playing = (r: Pick<Room, "phase">) => r.phase !== "lobby" && r.phase !== "end";
export const currentId = (r: Room) => (r.phase === "play" ? (r.order[r.turnIdx] ?? null) : null);
const say = (r: Room, fr: string, en: string) => {
  r.log.push([fr, en]);
  if (r.log.length > 60) r.log.shift();
};
const sorted = (h: number[]) => [...h].sort((a, b) => a - b);
const newPlayer = (name: string, rng: Rng, bot?: boolean): Player => ({
  id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(), hand: [], points: 0, title: null, wins: 0, ...(bot ? { bot } : {}),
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

export function startGame(r: Room, rng: Rng = Math.random, now = Date.now()) {
  if (playing(r)) throw new GameError("La partie est déjà en cours.");
  // les robots d'une partie précédente laissent la place (ils sont remis si `fill`)
  const humans = r.solo ? r.players : r.players.filter((p) => !p.bot);
  if (humans.length + (r.fill && !r.solo && humans.length ? r.maxPlayers - humans.length : 0) < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  r.players = humans;
  if (r.fill && !r.solo) for (let i = 0; r.players.length < r.maxPlayers; i++) r.players.push(newPlayer(BOT_NAMES[i] ?? `Robot ${i + 1}`, rng, true));
  for (const p of r.players) Object.assign(p, { points: 0, title: null, away: false });
  r.order = shuffle(r.players.map((p) => p.id), rng);
  Object.assign(r, { round: 0, lastRanks: [], log: [], winners: [], gamesPlayed: r.gamesPlayed + 1 });
  deal(r, rng, now);
}

function deal(r: Room, rng: Rng, now: number) {
  r.round += 1;
  const deck = shuffle(Array.from({ length: 52 }, (_, i) => i), rng);
  // 52 cartes ne tombent pas toujours juste : les cartes en plus tournent d'une manche à l'autre
  for (const p of r.players) p.hand = [];
  deck.forEach((c, i) => must(r, r.order[(i + r.round) % r.order.length]).hand.push(c));
  for (const p of r.players) p.hand = sorted(p.hand);
  Object.assign(r, { pile: [], passed: [], revolution: false, ranks: [], burned: [], owe: {}, swaps: [], trickWinner: null, skipVotes: [], phaseEndsAt: null });
  say(r, `🃏 Manche ${r.round} sur ${r.rounds}.`, `🃏 Round ${r.round} of ${r.rounds}.`);
  const n = r.lastRanks.length;
  if (!n) {
    // première manche : celui qui a le 3 de trèfle commence
    return begin(r, r.order.findIndex((id) => must(r, id).hand.includes(0)), now);
  }
  const pairs = [[r.lastRanks[n - 1], r.lastRanks[0], 2], ...(n >= 4 ? [[r.lastRanks[n - 2], r.lastRanks[1], 1]] : [])] as [string, string, number][];
  for (const [low, high, k] of pairs) {
    move(r, low, high, must(r, low).hand.slice(-k));
    r.owe[high] = k;
  }
  r.phase = "swap";
  r.lastActionAt = now;
  r.actBy = now + turnMs(r, SWAP_MS);
}
function move(r: Room, from: string, to: string, cards: number[]) {
  const a = must(r, from), b = must(r, to);
  a.hand = a.hand.filter((c) => !cards.includes(c));
  b.hand = sorted([...b.hand, ...cards]);
  r.swaps.push({ from, to, cards });
}

/** Le président (2 cartes) et le vice-président (1 carte) rendent les cartes de leur choix. */
export function give(r: Room, id: string, cards: number[], now = Date.now()) {
  if (r.phase !== "swap" || !r.owe[id]) throw new GameError("Tu n'as pas de carte à donner.");
  const p = must(r, id);
  if (new Set(cards).size !== r.owe[id] || cards.length !== r.owe[id]) throw new GameError(`Choisis exactement ${r.owe[id]} cartes.`);
  if (!cards.every((c) => p.hand.includes(c))) throw new GameError("Cette carte n'est pas dans ta main.");
  const n = r.lastRanks.length;
  move(r, id, r.lastRanks[n - 1 - r.lastRanks.indexOf(id)], cards);
  delete r.owe[id];
  r.lastActionAt = now;
  if (Object.keys(r.owe).length) return;
  say(r, "🔁 Les échanges sont faits. Le trou du cul commence.", "🔁 Cards are swapped. The asshole starts.");
  begin(r, r.order.indexOf(r.lastRanks[n - 1]), now);
}

/** Nouveau tas, commencé par ce joueur. */
function begin(r: Room, idx: number, now: number) {
  r.pile = [];
  r.passed = [];
  r.skipped = null;
  r.trickWinner = null;
  r.phase = "play";
  r.phaseEndsAt = null;
  r.turnIdx = idx;
  clock(r, now);
}
function clock(r: Room, now: number) {
  const p = must(r, r.order[r.turnIdx]);
  r.lastActionAt = now;
  r.actBy = now + (r.pile.length && !options(r, p.hand).length ? STUCK_MS : turnMs(r, TURN_MS));
}

/** Nombre de cartes de même valeur posées à la suite sur le dessus du tas. */
export function sameOnTop(pile: Play[]) {
  let n = 0;
  for (let i = pile.length - 1; i >= 0 && valueOf(pile[i].cards[0]) === valueOf(pile[pile.length - 1].cards[0]); i--) n += pile[i].cards.length;
  return n;
}

/** Valeurs jouables avec cette main, et le nombre de cartes permis pour chacune. */
export function options(r: Pick<Room, "pile" | "revolution">, hand: number[]): { v: number; n: number[] }[] {
  const have = new Map<number, number>();
  for (const c of hand) have.set(valueOf(c), (have.get(valueOf(c)) ?? 0) + 1);
  const last = r.pile[r.pile.length - 1]?.cards;
  return [...have].flatMap(([v, k]) => {
    if (!last) return [{ v, n: Array.from({ length: k }, (_, i) => i + 1) }];
    return k >= last.length && strength(v, r.revolution) >= strength(valueOf(last[0]), r.revolution) ? [{ v, n: [last.length] }] : [];
  });
}

export function play(r: Room, id: string, cards: number[], now = Date.now()) {
  if (r.phase !== "play") throw new GameError("Ce n'est pas le moment de jouer une carte.");
  if (currentId(r) !== id) throw new GameError("Ce n'est pas ton tour.");
  const p = must(r, id);
  if (!cards.length || new Set(cards).size !== cards.length || !cards.every((c) => p.hand.includes(c))) throw new GameError("Cette carte n'est pas dans ta main.");
  const v = valueOf(cards[0]);
  if (!cards.every((c) => valueOf(c) === v)) throw new GameError("Pose des cartes de même valeur.");
  if (!options(r, p.hand).some((o) => o.v === v && o.n.includes(cards.length)))
    throw new GameError(r.pile.length && r.pile[0].cards.length !== cards.length ? "Pose le même nombre de cartes que le joueur d'avant." : "Il faut une carte au moins aussi forte.");
  p.hand = p.hand.filter((c) => !cards.includes(c));
  r.pile.push({ playerId: id, cards });
  r.skipped = null;
  const k = cards.length, same = sameOnTop(r.pile);
  const magic = same >= 4, hush = same > k && !magic;
  const top = strength(v, r.revolution) === TOP; // avant une éventuelle révolution
  const closes = magic || top;
  say(r, `${p.name} pose ${k > 1 ? `${k} × ` : ""}${VALUES[v]}.`, `${p.name} plays ${k > 1 ? `${k} × ` : ""}${VALUES_EN[v]}.`);
  if (magic) say(r, "✨ Carré magique ! Le tas est fermé.", "✨ Magic square! The pile is closed.");
  if (k === 4) {
    r.revolution = !r.revolution;
    say(r, r.revolution ? "🔥 Révolution ! Les plus petites cartes deviennent les plus fortes." : "🔥 Contre-révolution ! L'ordre normal revient.", r.revolution ? "🔥 Revolution! The lowest cards are now the strongest." : "🔥 Counter-revolution! Back to the normal order.");
  }
  if (!p.hand.length) {
    const burned = (r.burned ??= []);
    if (top) {
      burned.push(id);
      const first = burned.length === 1;
      say(r, `🧻 ${p.name} finit sur un ${VALUES[v]} : ${first ? "trou du cul" : "juste devant le trou du cul"} !`, `🧻 ${p.name} went out on a ${VALUES_EN[v]}: ${first ? "asshole" : "just ahead of the asshole"}!`);
    } else {
      r.ranks.push(id);
      say(r, r.ranks.length === 1 ? `🎩 ${p.name} est président !` : `✅ ${p.name} a fini.`, r.ranks.length === 1 ? `🎩 ${p.name} is president!` : `✅ ${p.name} is out of cards.`);
    }
    const left = r.order.filter((x) => must(r, x).hand.length);
    if (left.length === 1) {
      r.ranks.push(left[0], ...[...burned].reverse());
      return endRound(r, now);
    }
  }
  if (closes) return endTrick(r, now);
  next(r, now, hush);
}

export function pass(r: Room, id: string, now = Date.now()) {
  if (r.phase !== "play") throw new GameError("Ce n'est pas le moment de jouer une carte.");
  if (currentId(r) !== id) throw new GameError("Ce n'est pas ton tour.");
  if (!r.pile.length) throw new GameError("Tu commences : pose au moins une carte.");
  r.passed.push(id);
  say(r, `${must(r, id).name} passe.`, `${must(r, id).name} passes.`);
  next(r, now);
}

/** Au suivant qui a des cartes et n'a pas passé (`hush` : on en saute un, sauf s'il est le seul à pouvoir répondre) ; s'il n'y en a plus, le tas est fini. */
function next(r: Room, now: number, hush = false) {
  r.skipped = null;
  const last = r.pile[r.pile.length - 1].playerId;
  const can: number[] = [];
  for (let k = 1; k <= r.order.length; k++) {
    const i = (r.turnIdx + k) % r.order.length, id = r.order[i];
    if (id !== last && !r.passed.includes(id) && must(r, id).hand.length) can.push(i);
  }
  if (!can.length) return endTrick(r, now);
  if (hush) {
    const { id, name } = must(r, r.order[can[0]]);
    if (can.length > 1) {
      r.skipped = id;
      can.shift();
      say(r, `🤫 Ta gueule ! ${name} saute son tour.`, `🤫 Hush! ${name} misses a turn.`);
    } else say(r, `🤫 Ta gueule ! Mais seul ${name} peut encore répondre : à ${name} de jouer.`, `🤫 Hush! But only ${name} can still answer: ${name} plays.`);
  }
  r.turnIdx = can[0];
  clock(r, now);
}
function endTrick(r: Room, now: number) {
  r.trickWinner = r.pile[r.pile.length - 1].playerId;
  r.phase = "trickEnd";
  r.phaseEndsAt = now + (sameOnTop(r.pile) >= 4 ? MAGIC_MS : TRICK_END_MS);
  r.actBy = null;
  r.lastActionAt = now;
}
/** Celui qui a posé en dernier recommence ; s'il n'a plus de cartes, c'est le suivant. */
function newTrick(r: Room, now: number) {
  let i = r.order.indexOf(r.trickWinner!);
  while (!must(r, r.order[i]).hand.length) i = (i + 1) % r.order.length;
  begin(r, i, now);
}

function endRound(r: Room, now: number) {
  const n = r.ranks.length;
  r.ranks.forEach((id, place) => {
    const p = must(r, id);
    p.points += n - 1 - place;
    p.title = titleOf(place, n);
  });
  r.lastRanks = [...r.ranks];
  r.actBy = null;
  r.trickWinner = null;
  r.skipVotes = [];
  if (r.round >= r.rounds) {
    const top = Math.max(...r.players.map((p) => p.points));
    r.winners = r.players.filter((p) => p.points === top).map((p) => p.id);
    for (const id of r.winners) must(r, id).wins += 1;
    r.phase = "end";
    r.phaseEndsAt = null;
    const names = (and: string) => r.winners.map((id) => must(r, id).name).join(` ${and} `);
    const many = r.winners.length > 1;
    say(r, `🏆 ${names("et")} ${many ? "gagnent" : "gagne"} la partie !`, `🏆 ${names("and")} ${many ? "win" : "wins"} the game!`);
    return;
  }
  r.phase = "roundEnd";
  r.phaseEndsAt = now + ROUND_END_MS;
}

/* ------------------------ temps et joueurs virtuels ------------------------ */

/** Coup d'un robot : null = passer. Il ne regarde que sa main, le tas et le nombre de cartes des autres. */
export function botPlay(r: Room, id: string): number[] | null {
  const hand = must(r, id).hand;
  const opts = options(r, hand).sort((a, b) => strength(a.v, r.revolution) - strength(b.v, r.revolution));
  const take = (v: number, n: number) => hand.filter((c) => valueOf(c) === v).slice(0, n);
  if (!opts.length) return null;
  // finir sur la carte la plus forte rend trou du cul : il la pose avant ses dernières autres cartes, ou il attend
  const top = r.revolution ? 0 : TOP, vals = [...new Set(hand.map(valueOf))];
  if (vals.includes(top) && vals.length <= 2) {
    const o = opts.find((x) => x.v === top), need = r.pile[0]?.cards.length;
    const other = hand.filter((c) => valueOf(c) !== top).length;
    if (other && o) return take(top, need ?? o.n.length);
    if (need && (other || hand.length) === need) return null;
  }
  if (!r.pile.length) {
    // il finit s'il peut, sinon il se débarrasse de ses plus faibles, toutes ensemble (mais garde un carré pour la fin)
    const pick = opts.find((o) => o.n.length < 4) ?? opts[0];
    return take(pick.v, pick.n.length);
  }
  const n = r.pile[0].cards.length;
  const count = (v: number) => hand.filter((c) => valueOf(c) === v).length;
  if (hand.length === n) return take(opts[0].v, n);
  const danger = r.order.some((x) => x !== id && must(r, x).hand.length > 0 && must(r, x).hand.length <= 2);
  const small = hand.length <= 5;
  // d'abord sans casser une paire ou un brelan, et sans gâcher ses plus fortes cartes trop tôt
  const good = opts.filter((o) => count(o.v) === n && (strength(o.v, r.revolution) < TOP - 1 || small || danger));
  if (good.length) return take(good[0].v, n);
  const rest = opts.filter((o) => count(o.v) < 4 && (strength(o.v, r.revolution) >= 8 || small || danger));
  return rest.length && (small || danger || hand.length < 9) ? take(rest[0].v, n) : null;
}
const lowest = (r: Room, id: string) => must(r, id).hand.slice(0, r.owe[id]);

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits =>
  r.phase === "swap" ? { who: Object.keys(r.owe).filter((id) => !find(r, id)?.bot).map((id) => [id]), until: untimed(r) ? null : r.actBy } : waitFor(find(r, currentId(r)), untimed(r) ? null : r.actBy);

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng, now), now)) return true;
  if (r.phase === "trickEnd" && now >= r.phaseEndsAt!) {
    newTrick(r, now);
    return true;
  }
  if (r.phase === "roundEnd" && now >= r.phaseEndsAt!) {
    deal(r, rng, now);
    return true;
  }
  const late = !untimed(r) && r.actBy !== null && now >= r.actBy;
  if (r.phase === "swap") {
    const who = Object.keys(r.owe).find((id) => (must(r, id).bot ? now >= r.lastActionAt + BOT_DELAY_MS : late));
    if (!who) return false;
    if (!must(r, who).bot) must(r, who).away = true;
    give(r, who, lowest(r, who), now);
    return true;
  }
  const p = find(r, currentId(r));
  if (!p) return false;
  // rien à poser : il passe tout seul, même sans limite de temps
  const stuck = r.pile.length > 0 && !options(r, p.hand).length;
  if (p.bot ? now < r.lastActionAt + BOT_DELAY_MS : !(late || (stuck && now >= r.lastActionAt + STUCK_MS))) return false;
  if (!p.bot && !p.away && !stuck) {
    p.away = true;
    say(r, `⏱️ ${p.name} n'a pas joué à temps.`, `⏱️ ${p.name} ran out of time.`);
  }
  // absent : il passe, ou pose sa plus faible carte s'il commence
  const cards = p.bot ? botPlay(r, p.id) : r.pile.length ? null : botPlay(r, p.id);
  if (cards) play(r, p.id, cards, now);
  else pass(r, p.id, now);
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

export function createSolo(studentName: string, rounds: number, rng: Rng = Math.random) {
  const r = createRoom({ name: `Solo · ${studentName}`, maxPlayers: SOLO_PLAYERS, autoStart: false, rounds });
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
/** Fin de manche : quand tous les humains l'ont demandé, la suivante commence tout de suite. */
export function voteSkip(r: Room, id: string, rng: Rng = Math.random) {
  if (r.phase !== "roundEnd") throw new GameError("Pas d'attente à passer maintenant.");
  if (!r.skipVotes.includes(id)) r.skipVotes.push(id);
  if (r.players.every((p) => p.bot || p.away || r.skipVotes.includes(p.id))) deal(r, rng, Date.now());
}
export function nextRound(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "roundEnd") throw new GameError("Pas de manche à lancer maintenant.");
  deal(r, rng, Date.now());
}
export function backToLobby(r: Room) {
  Object.assign(r, { phase: "lobby", round: 0, order: [], pile: [], passed: [], ranks: [], burned: [], lastRanks: [], owe: {}, swaps: [], winners: [], actBy: null, phaseEndsAt: null, revolution: false });
  if (!r.solo) r.players = r.players.filter((p) => !p.bot);
  for (const p of r.players) Object.assign(p, { hand: [], title: null, points: 0 });
}
/** Retirer un joueur ; en pleine partie, un robot prend sa place et ses cartes. */
export function kick(r: Room, id: string, rng: Rng = Math.random) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (!playing(r)) {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    r.winners = r.winners.filter((x) => x !== id);
    r.lastRanks = r.lastRanks.filter((x) => x !== id);
    return;
  }
  if (p.bot) throw new GameError("C'est déjà un robot.");
  say(r, `🤖 Un robot remplace ${p.name}.`, `🤖 A robot replaces ${p.name}.`);
  Object.assign(p, { name: `Robot (${p.name.split(" ")[0]})`, bot: true, look: null, away: false, token: randomId(24, rng) });
  if (r.players.every((x) => x.bot)) backToLobby(r);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const over = r.phase === "end";
  return {
    id: r.id, name: r.name, maxPlayers: r.maxPlayers, autoStart: r.autoStart, rounds: r.rounds, fill: r.fill, solo: !!r.solo, speed: speedOf(r.speed),
    phase: r.phase, round: r.round, current: currentId(r), order: r.order, pile: r.pile, passed: r.passed, revolution: r.revolution,
    skipped: r.skipped ?? null, magic: sameOnTop(r.pile) >= 4,
    trickWinner: r.trickWinner, ranks: r.ranks, burned: r.burned ?? [], owe: r.owe,
    players: r.players.map((p) => ({
      id: p.id, name: p.name, look: p.look ?? null, bot: !!p.bot, away: !!p.away, wins: p.wins, points: p.points, title: p.title, cards: p.hand.length,
      place: over ? 1 + r.players.filter((o) => o.points > p.points).length : null,
      hand: admin || r.phase === "roundEnd" || over ? p.hand : null,
    })),
    phaseEndsAt: r.phaseEndsAt, actBy: untimed(r) ? null : r.actBy, skipVotes: r.phase === "roundEnd" ? r.skipVotes : [],
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(), log: r.log.slice(-15), winners: r.winners,
    me: me
      ? {
          id: me.id, name: me.name, hand: me.hand, title: me.title,
          options: currentId(r) === me.id ? options(r, me.hand) : [],
          stuck: currentId(r) === me.id && r.pile.length > 0 && !options(r, me.hand).length,
          owe: r.owe[me.id] ?? 0,
          got: r.swaps.find((s) => s.to === me.id) ?? null,
          gave: r.swaps.find((s) => s.from === me.id) ?? null,
        }
      : null,
  };
}
export type RoomView = ReturnType<typeof viewFor>;
