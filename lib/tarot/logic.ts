/**
 * « Tarot africain » — jeu de plis avec les 22 atouts du tarot (1 à 21 et l'Excuse).
 *
 *  - On distribue 5 cartes chacun, puis 4, 3, 2, 1, et on recommence à 5 (moins si la table est grande, voir maxCards).
 *  - Chacun annonce combien de plis il va faire. Le total des annonces ne doit pas être égal au nombre de cartes :
 *    c'est le dernier à parler (le donneur) qui est bloqué. Il y a donc toujours au moins un joueur qui se trompe.
 *  - La plus forte carte prend le pli. L'Excuse vaut 0 ou 22, au choix de celui qui la joue.
 *  - Manche à 1 carte : on voit la carte des autres, mais pas la sienne.
 *  - Écart entre annonce et plis = vies perdues. À 0 vie on est éliminé ; le dernier en vie gagne.
 *  - Une partie dure 10 minutes au plus (GAME_MS) : on ne lance pas une manche qui n'aurait pas le temps de finir,
 *    et celui qui a le plus de vies gagne. Un joueur qui ne joue pas en TURN_MS est joué automatiquement.
 *  - Si les derniers tombent dans la même manche, celui à qui il reste le plus de vies gagne (égalité : victoire partagée).
 */
import { alone, speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 7;
export const DECK_SIZE = 22;
/** l'Excuse (les autres cartes : leur numéro, de 1 à 21) */
export const EXCUSE = 0;
export const EXCUSE_HIGH = 22;
export const START_CARDS = 5;
export const MIN_LIVES = 3;
export const MAX_LIVES = 5;
export const DEFAULT_LIVES = 5;
/** le pli complet reste visible, puis le gagnant le ramasse */
export const TRICK_END_MS = 3500;
export const ROUND_END_MS = 8000;
/** durée maximale d'une partie */
export const GAME_MS = 10 * 60_000;
/** au tempo « tranquille » */
export const SLOW_GAME_MS = 15 * 60_000;
/** temps pour annoncer ou jouer une carte ; ensuite le jeu joue à la place du joueur */
export const TURN_MS = 20_000;
/** temps moyen compté pour un coup, pour savoir si une manche a le temps de finir */
const PACE_MS = 6000;
export const roundMs = (players: number, cards: number) => players * (cards + 1) * PACE_MS + cards * TRICK_END_MS;
export const SOLO_PLAYERS = 4;
/** pause avant chaque coup d'un joueur virtuel (le temps de suivre) */
export const BOT_DELAY_MS = 1800;
const BOT_NAMES = ["Robot Ada", "Robot Max", "Robot Lia"];

export type Player = {
  /** avatar personnalisé de l'élève inscrit (copié en rejoignant la salle) */
  look?: AvatarConfig | null;
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  hand: number[];
  lives: number;
  bid: number | null;
  tricks: number;
  /** manche où il a été éliminé */
  outRound: number | null;
  wins: number;
  bot?: boolean;
  staff?: boolean;
};

export type Phase = "lobby" | "bid" | "play" | "trickEnd" | "roundEnd" | "end";
/** `power` : force de la carte (l'Excuse : 0 ou 22) */
export type Played = { playerId: string; card: number; power: number };
export type RoundResult = { playerId: string; bid: number; tricks: number; lost: number; lives: number };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  /** vies de chacun au départ */
  startLives: number;
  phase: Phase;
  players: Player[];
  /** tempo choisi à la création (lib/timer.ts) */
  speed?: Speed;
  /** joueurs encore en vie, dans l'ordre de la table */
  order: string[];
  dealerId: string | null;
  round: number;
  /** cartes distribuées à chacun dans cette manche */
  cards: number;
  turnIdx: number;
  trick: Played[];
  trickWinner: string | null;
  /** manche à 1 carte : ce joueur vient de découvrir qu'il a l'Excuse et doit choisir 0 ou 22 */
  excuseFor: string | null;
  results: RoundResult[];
  phaseEndsAt: number | null;
  skipVotes?: string[];
  /** heure limite de la partie */
  deadline: number | null;
  /** partie arrêtée par le chrono */
  timeUp?: boolean;
  log: [string, string][];
  winners: string[];
  gamesPlayed: number;
  solo?: boolean;
  lastActionAt?: number;
  chat?: import("../chat.ts").ChatMessage[];
  createdAt: number;
  updatedAt: number;
};

type Rng = () => number;

/** Cartes de la plus grosse manche : 5, ou moins quand les 22 cartes ne suffisent pas. */
export const maxCards = (players: number) => Math.min(START_CARDS, Math.floor(DECK_SIZE / Math.max(1, players)));

export const cardName = (c: number, lang: "fr" | "en" = "fr") => (c === EXCUSE ? (lang === "fr" ? "l'Excuse" : "the Fool") : String(c));

export function createRoom(opts: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; lives?: number }): Room {
  const name = opts.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(opts.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS))
    throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const startLives = Math.min(MAX_LIVES, Math.max(MIN_LIVES, Math.floor(opts.lives ?? DEFAULT_LIVES)));
  const now = Date.now();
  return {
    id: randomId(8), name, maxPlayers, autoStart: opts.autoStart ?? true, startLives,
    speed: speedOf(opts.speed), phase: "lobby", players: [], order: [], dealerId: null, round: 0, cards: 0, turnIdx: 0,
    trick: [], trickWinner: null, excuseFor: null, results: [], phaseEndsAt: null, deadline: null, log: [], winners: [],
    gamesPlayed: 0, createdAt: now, updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
export const currentId = (r: Room) => (r.phase === "bid" || r.phase === "play" ? (r.order[r.turnIdx] ?? null) : null);
const say = (r: Room, t: [string, string]) => {
  r.log.push(t);
  if (r.log.length > 60) r.log.shift();
};
const s = (n: number) => (n > 1 ? "s" : "");

const newPlayer = (name: string, rng: Rng, bot?: boolean): Player => ({
  id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(), hand: [], lives: 0, bid: null, tricks: 0, outRound: null, wins: 0, ...(bot ? { bot } : {}),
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
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (r.players.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  r.order = shuffle(r.players.map((p) => p.id), rng);
  for (const p of r.players) {
    p.lives = r.startLives;
    p.outRound = null;
  }
  r.dealerId = r.order[r.order.length - 1];
  r.round = 0;
  r.cards = 0;
  r.log = [];
  r.winners = [];
  r.gamesPlayed += 1;
  r.deadline = untimed(r) ? null : now + (r.speed === "lent" ? SLOW_GAME_MS : GAME_MS);
  r.timeUp = false;
  deal(r, maxCards(r.order.length), rng, now);
}

function deal(r: Room, cards: number, rng: Rng, now: number) {
  r.round += 1;
  r.cards = cards;
  const deck = shuffle(Array.from({ length: DECK_SIZE }, (_, i) => i), rng);
  for (const p of r.players) {
    p.hand = r.order.includes(p.id) ? deck.splice(0, cards).sort((a, b) => a - b) : [];
    p.bid = null;
    p.tricks = 0;
  }
  r.turnIdx = (r.order.indexOf(r.dealerId!) + 1) % r.order.length;
  r.trick = [];
  r.trickWinner = null;
  r.excuseFor = null;
  r.results = [];
  r.skipVotes = [];
  r.phase = "bid";
  r.phaseEndsAt = null;
  r.lastActionAt = now;
  say(r, [`🃏 Manche ${r.round} : ${cards} carte${s(cards)} chacun.`, `🃏 Round ${r.round}: ${cards} card${s(cards)} each.`]);
}

/** Annonce interdite au dernier à parler (total des annonces = nombre de cartes) ; null si toutes sont permises. */
export function forbiddenBid(r: Room): number | null {
  const others = r.order.map((id) => find(r, id)!.bid).filter((b): b is number => b !== null);
  if (r.phase !== "bid" || others.length !== r.order.length - 1) return null;
  const x = r.cards - others.reduce((a, b) => a + b, 0);
  return x >= 0 ? x : null;
}

export function bid(r: Room, playerId: string, n: number, now = Date.now()) {
  if (r.phase !== "bid") throw new GameError("Ce n'est pas le moment d'annoncer.");
  if (currentId(r) !== playerId) throw new GameError("Ce n'est pas ton tour.");
  if (!Number.isInteger(n) || n < 0 || n > r.cards) throw new GameError("Annonce impossible.");
  if (n === forbiddenBid(r)) throw new GameError("Annonce interdite : le total des plis annoncés ne doit pas être égal au nombre de cartes.");
  const p = find(r, playerId)!;
  p.bid = n;
  r.lastActionAt = now;
  say(r, [`${p.name} annonce ${n} pli${s(n)}.`, `${p.name} bids ${n} trick${n === 1 ? "" : "s"}.`]);
  // après le dernier annonceur, on revient au joueur qui suit le donneur : il entame
  r.turnIdx = (r.turnIdx + 1) % r.order.length;
  if (r.order.every((id) => find(r, id)!.bid !== null)) r.phase = "play";
}

/** Manche à 1 carte : chacun voit la carte des autres, pas la sienne. */
export const isBlind = (r: Pick<Room, "cards">) => r.cards === 1;

/**
 * Jouer une carte. `high` : pour l'Excuse, true = 22, false = 0.
 * Manche à 1 carte : `cardId` est ignoré (le joueur ne connaît pas sa carte) ; si c'est l'Excuse, il la découvre puis choisit.
 */
export function play(r: Room, playerId: string, cardId: number | null, high?: boolean, now = Date.now()) {
  if (r.phase !== "play") throw new GameError("Ce n'est pas le moment de jouer une carte.");
  if (currentId(r) !== playerId) throw new GameError("Ce n'est pas ton tour.");
  const p = find(r, playerId)!;
  const c = isBlind(r) ? p.hand[0] : cardId;
  if (c === null || !p.hand.includes(c)) throw new GameError("Cette carte n'est pas dans ta main.");
  if (c === EXCUSE && typeof high !== "boolean") {
    if (!isBlind(r)) throw new GameError("Choisis la valeur de l'Excuse : 0 ou 22.");
    r.excuseFor = p.id;
    r.lastActionAt = now;
    return;
  }
  p.hand = p.hand.filter((x) => x !== c);
  r.excuseFor = null;
  const power = c === EXCUSE ? (high ? EXCUSE_HIGH : 0) : c;
  r.trick.push({ playerId, card: c, power });
  r.lastActionAt = now;
  say(r, c === EXCUSE ? [`${p.name} joue l'Excuse, qui vaut ${power}.`, `${p.name} plays the Fool, worth ${power}.`] : [`${p.name} joue le ${c}.`, `${p.name} plays the ${c}.`]);
  if (r.trick.length < r.order.length) {
    r.turnIdx = (r.turnIdx + 1) % r.order.length;
    return;
  }
  const best = r.trick.reduce((a, b) => (b.power > a.power ? b : a));
  r.trickWinner = best.playerId;
  const w = find(r, best.playerId)!;
  w.tricks += 1;
  say(r, [`➡️ ${w.name} prend le pli.`, `➡️ ${w.name} takes the trick.`]);
  r.phase = "trickEnd";
  r.phaseEndsAt = now + TRICK_END_MS;
}

function endTrick(r: Room, now: number) {
  if (r.order.some((id) => find(r, id)!.hand.length)) {
    r.turnIdx = r.order.indexOf(r.trickWinner!);
    r.trick = [];
    r.trickWinner = null;
    r.phase = "play";
    r.phaseEndsAt = null;
    r.lastActionAt = now;
    return;
  }
  scoreRound(r, now);
}

const names = (r: Room, ids: string[], and: string) => ids.map((id) => find(r, id)!.name).join(` ${and} `);

function scoreRound(r: Room, now: number) {
  r.results = r.order.map((id) => {
    const p = find(r, id)!;
    const lost = Math.abs(p.bid! - p.tricks);
    p.lives -= lost;
    if (p.lives <= 0) p.outRound = r.round;
    return { playerId: id, bid: p.bid!, tricks: p.tricks, lost, lives: Math.max(0, p.lives) };
  });
  const out = r.order.filter((id) => find(r, id)!.outRound !== null);
  if (out.length) say(r, [`💀 ${names(r, out, "et")} : plus de vies.`, `💀 ${names(r, out, "and")}: no lives left.`]);
  const alive = r.order.filter((id) => !out.includes(id));
  // plus qu'un joueur en vie (ou aucun) ; en solo, la partie s'arrête aussi quand il ne reste que des robots
  if (alive.length <= 1 || alive.every((id) => find(r, id)!.bot)) return endGame(r);
  // pas le temps d'une manche de plus : on s'arrête là
  if (!alone(r) && r.deadline !== null && now + ROUND_END_MS + roundMs(alive.length, nextCards(r, alive.length)) > r.deadline) return endGame(r, true);
  r.phase = "roundEnd";
  r.phaseEndsAt = now + ROUND_END_MS;
  r.skipVotes = [];
}

/** Score de classement : tenir le plus longtemps, puis garder le plus de vies. */
export const rankScore = (p: Pick<Player, "outRound" | "lives">) => (p.outRound ?? 100_000) * 100 + p.lives;

function endGame(r: Room, timeUp = false) {
  r.timeUp = timeUp;
  if (timeUp) say(r, ["⏱️ Temps écoulé : le plus de vies gagne.", "⏱️ Time's up: the most lives wins."]);
  const top = Math.max(...r.players.map(rankScore));
  r.winners = r.players.filter((p) => rankScore(p) === top).map((p) => p.id);
  for (const id of r.winners) find(r, id)!.wins += 1;
  r.phase = "end";
  r.phaseEndsAt = null;
  const many = r.winners.length > 1;
  say(r, [`🏆 ${names(r, r.winners, "et")} ${many ? "gagnent" : "gagne"} la partie !`, `🏆 ${names(r, r.winners, "and")} ${many ? "win" : "wins"} the game!`]);
}

/** Une carte de moins ; après la manche à 1 carte, on repart au maximum. */
const nextCards = (r: Room, players: number) => (r.cards <= 1 ? maxCards(players) : Math.min(maxCards(players), r.cards - 1));

/** Manche suivante : les éliminés quittent la table, la donne passe au suivant encore en vie, une carte de moins (après 1 : on repart au maximum). */
function dealNext(r: Room, rng: Rng, now: number) {
  const from = r.order.indexOf(r.dealerId!);
  const alive = (id: string) => find(r, id)?.outRound === null;
  const seats = r.order.map((_, k) => r.order[(from + 1 + k) % r.order.length]);
  r.dealerId = seats.find(alive)!;
  r.order = r.order.filter(alive);
  deal(r, nextCards(r, r.order.length), rng, now);
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits => waitFor(find(r, currentId(r)), untimed(r) ? null : (r.lastActionAt ?? 0) + turnMs(r, TURN_MS));

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng, now), now)) return true;
  if (r.phase === "trickEnd" && r.phaseEndsAt !== null && now >= r.phaseEndsAt) {
    endTrick(r, now);
    return true;
  }
  // sécurité : 10 minutes passées en pleine manche, elle est annulée et on compte les vies
  if (r.phase !== "lobby" && r.phase !== "end" && !alone(r) && r.deadline !== null && now >= r.deadline) {
    r.results = [];
    endGame(r, true);
    return true;
  }
  if (r.phase === "roundEnd" && r.phaseEndsAt !== null && now >= r.phaseEndsAt) {
    dealNext(r, rng, now);
    return true;
  }
  const cur = find(r, currentId(r));
  if (cur && (cur.bot || !untimed(r)) && now >= (r.lastActionAt ?? 0) + (cur.bot ? BOT_DELAY_MS : turnMs(r, TURN_MS))) {
    if (!cur.bot) say(r, [`⏱️ ${cur.name} n'a pas joué à temps.`, `⏱️ ${cur.name} ran out of time.`]);
    botTurn(r, now);
    return true;
  }
  return false;
}

/* ---------------------------- joueurs virtuels ---------------------------- */

/** Annonce d'un robot : ses chances de prendre un pli avec chaque carte. Il ne regarde que ce qu'un joueur aurait le droit de voir. */
export function botBid(r: Room, id: string): number {
  const p = find(r, id)!;
  const rivals = r.order.length - 1;
  let hope: number;
  if (isBlind(r)) {
    // il ne voit pas sa carte : chance qu'une carte inconnue batte toutes celles des autres
    const seen = r.order.filter((x) => x !== id).map((x) => find(r, x)!.hand[0]);
    const best = Math.max(...seen.map((c) => (c === EXCUSE ? EXCUSE_HIGH : c)));
    const unknown = Array.from({ length: DECK_SIZE }, (_, c) => c).filter((c) => !seen.includes(c));
    hope = unknown.filter((c) => (c === EXCUSE ? EXCUSE_HIGH : c) > best).length / unknown.length;
  } else hope = p.hand.reduce((sum, c) => sum + (c === EXCUSE ? 0.9 : ((c - 1) / 20) ** Math.min(3, rivals)), 0);
  const wish = Math.min(r.cards, Math.round(hope));
  const no = forbiddenBid(r);
  if (wish !== no) return wish;
  // annonce interdite : la plus proche de son estimation
  return [wish - 1, wish + 1].filter((n) => n >= 0 && n <= r.cards).sort((a, b) => Math.abs(a - hope) - Math.abs(b - hope))[0];
}

/** Carte d'un robot : il cherche à prendre tant qu'il lui manque des plis, sinon il se défausse sous la meilleure carte. */
export function botCard(r: Room, id: string): { card: number; high: boolean } {
  const p = find(r, id)!;
  const want = p.bid! > p.tricks;
  const top = Math.max(-1, ...r.trick.map((x) => x.power));
  const last = r.trick.length === r.order.length - 1;
  const power = (c: number) => (c === EXCUSE ? (want ? EXCUSE_HIGH : 0) : c);
  const hand = [...p.hand].sort((a, b) => power(a) - power(b));
  const over = hand.filter((c) => power(c) > top);
  const under = hand.filter((c) => power(c) < top);
  let card: number;
  if (want) card = over.length ? (last ? over[0] : over[over.length - 1]) : hand[0];
  else card = under.length ? under[under.length - 1] : last ? hand[hand.length - 1] : hand[0];
  return { card, high: want };
}

function botTurn(r: Room, now: number) {
  const id = currentId(r)!;
  if (r.phase === "bid") return bid(r, id, botBid(r, id), now);
  const c = botCard(r, id);
  play(r, id, c.card, c.high, now);
}

/** Crée une partie solo déjà lancée : l'élève contre 3 joueurs virtuels. */
export function createSolo(studentName: string, lives: number, rng: Rng = Math.random) {
  const r = createRoom({ name: `Solo · ${studentName}`, maxPlayers: SOLO_PLAYERS, autoStart: false, lives });
  r.solo = true;
  const me = join(r, studentName, rng);
  for (const name of BOT_NAMES.slice(0, SOLO_PLAYERS - 1)) r.players.push(newPlayer(name, rng, true));
  startGame(r, rng);
  return { room: r, me };
}

export function replaySolo(r: Room, playerId: string, rng: Rng = Math.random) {
  if (!r.solo) throw new GameError("Seul le formateur peut relancer cette partie.");
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  if (!find(r, playerId)) throw new GameError("Tu ne fais pas partie de cette salle.");
  startGame(r, rng);
}

/* ------------------------------- pilotage ------------------------------- */

/** Fin de manche : quand tous les humains encore en vie l'ont demandé, la manche suivante commence tout de suite. */
export function voteSkip(r: Room, playerId: string, rng: Rng = Math.random) {
  if (r.phase !== "roundEnd") throw new GameError("Pas d'attente à passer maintenant.");
  const voters = r.order.filter((id) => !find(r, id)!.bot && find(r, id)!.outRound === null);
  if (!voters.includes(playerId)) throw new GameError("Tu ne fais pas partie de cette partie.");
  const votes = (r.skipVotes ??= []);
  if (!votes.includes(playerId)) votes.push(playerId);
  if (voters.every((id) => votes.includes(id))) nextRound(r, rng);
}

export function nextRound(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "roundEnd") throw new GameError("Pas de manche à lancer maintenant.");
  dealNext(r, rng, Date.now());
}

export function backToLobby(r: Room) {
  r.phase = "lobby";
  r.round = 0;
  r.cards = 0;
  r.order = [];
  r.trick = [];
  r.trickWinner = null;
  r.excuseFor = null;
  r.results = [];
  r.winners = [];
  r.deadline = null;
  r.phaseEndsAt = null;
  for (const p of r.players) {
    p.hand = [];
    p.bid = null;
    p.tricks = 0;
    p.outRound = null;
  }
}

/** Retirer un joueur. S'il était encore en jeu, la manche en cours est annulée et redistribuée (personne ne perd de vie). */
export function kick(r: Room, id: string, rng: Rng = Math.random, now = Date.now()) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  const playing = r.phase !== "lobby" && r.phase !== "end" && r.order.includes(id);
  if (!playing) {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    r.winners = r.winners.filter((x) => x !== id);
    return;
  }
  const i = r.order.indexOf(id);
  if (r.dealerId === id) r.dealerId = r.order[(i - 1 + r.order.length) % r.order.length];
  r.players = r.players.filter((x) => x.id !== id);
  r.order = r.order.filter((x) => x !== id);
  r.results = r.results.filter((x) => x.playerId !== id);
  const alive = r.order.filter((x) => find(r, x)!.outRound === null);
  if (alive.length < MIN_PLAYERS) {
    // les autres sont déjà éliminés : le dernier en vie a gagné ; sinon (partie à deux) retour au salon
    if (alive.length === 1 && r.players.length >= MIN_PLAYERS) endGame(r);
    else backToLobby(r);
    return;
  }
  if (r.phase === "roundEnd") return; // la manche est déjà comptée
  r.round -= 1;
  say(r, [`${p.name} quitte la table : on redistribue.`, `${p.name} leaves the table: new deal.`]);
  deal(r, Math.min(r.cards, maxCards(r.order.length)), rng, now);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const blind = isBlind(r);
  // manche à 1 carte : un joueur en vie voit la carte des autres, jamais la sienne
  const seesOthers = blind && !!me && r.order.includes(me.id);
  return {
    id: r.id,
    name: r.name,
    maxPlayers: r.maxPlayers,
    autoStart: r.autoStart,
    startLives: r.startLives,
    solo: !!r.solo,
    speed: speedOf(r.speed),
    phase: r.phase,
    round: r.round,
    cards: r.cards,
    blind,
    current: currentId(r),
    dealer: r.dealerId,
    order: r.order,
    trick: r.trick,
    trickWinner: r.trickWinner,
    forbidden: forbiddenBid(r),
    players: r.players.map((p) => ({
      id: p.id,
      name: p.name,
      look: p.look ?? null,
      bot: !!p.bot,
      cards: p.hand.length,
      lives: Math.max(0, p.lives),
      bid: p.bid,
      tricks: p.tricks,
      out: p.outRound !== null,
      wins: p.wins,
      place: r.phase === "end" ? 1 + r.players.filter((o) => rankScore(o) > rankScore(p)).length : null,
      hand: admin || (seesOthers && p.id !== me!.id) ? p.hand : null,
    })),
    results: r.phase === "roundEnd" || r.phase === "end" ? r.results : [],
    phaseEndsAt: r.phaseEndsAt,
    deadline: alone(r) ? null : r.deadline,
    timeUp: !!r.timeUp,
    /** heure à laquelle le jeu joue à la place du joueur dont c'est le tour */
    turnEndsAt: currentId(r) && !untimed(r) ? (r.lastActionAt ?? 0) + turnMs(r, TURN_MS) : null,
    skipVotes: r.phase === "roundEnd" ? (r.skipVotes ?? []) : [],
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(),
    log: r.log.slice(-12),
    winners: r.winners,
    me: me
      ? {
          id: me.id,
          name: me.name,
          /** sa main ; vide dans la manche à 1 carte (il ne la voit pas) */
          hand: blind ? [] : me.hand,
          cards: me.hand.length,
          /** manche à 1 carte : il vient de découvrir l'Excuse et choisit 0 ou 22 */
          excuse: r.excuseFor === me.id,
        }
      : null,
  };
}

export type RoomView = ReturnType<typeof viewFor>;
