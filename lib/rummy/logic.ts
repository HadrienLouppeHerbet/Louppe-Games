/**
 * « Five Crowns » — rami en manches, joker tournant, 5 familles.
 * Mécaniques inspirées de la fiche fournie ; nom et habillage originaux.
 *
 * Pour sortir, le joueur range lui-même sa main en combinaisons côte à côte (isLinedUp).
 * À la fin de la manche, le serveur compte les autres mains au mieux (partition optimale par masque de bits).
 * Conventions : pioche épuisée → la défausse (sauf sa carte du dessus) est remélangée ;
 * égalité finale → victoire partagée.
 */
import { speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 7;
export const ROUND_END_MS = 14000;
export const TOTAL_ROUNDS = 11;
/** mode solo : l'élève contre 2 joueurs virtuels */
export const SOLO_PLAYERS = 3;
/** pause avant chaque coup d'un joueur virtuel (le temps de suivre) */
export const BOT_DELAY_MS = 2600;
/** temps d'un tour au tempo normal */
export const TURN_MS = 75_000;
const BOT_NAMES = ["Robot Ada", "Robot Max"];

export const SUITS = [
  { symbol: "♠", name: "pique", en: "spades", color: "black" },
  { symbol: "♥", name: "cœur", en: "hearts", color: "red" },
  { symbol: "♣", name: "trèfle", en: "clubs", color: "green" },
  { symbol: "♦", name: "carreau", en: "diamonds", color: "orange" },
  { symbol: "☾", name: "lune", en: "moons", color: "blue" },
] as const;

export type CardInfo = { id: number; suit: number; rank: number; joker: boolean };

/** 2 × (5 familles × rangs 3..13) + 6 jokers = 116 cartes. */
export const DECK_SIZE = 116;
export function card(id: number): CardInfo {
  if (id >= 110) return { id, suit: -1, rank: 0, joker: true };
  const k = id % 55;
  return { id, suit: Math.floor(k / 11), rank: 3 + (k % 11), joker: false };
}

export const rankLabel = (rank: number) => (rank === 11 ? "V" : rank === 12 ? "D" : rank === 13 ? "R" : String(rank));
export const rankLabelEn = (rank: number) => (rank === 11 ? "J" : rank === 12 ? "Q" : rank === 13 ? "K" : String(rank));
export const cardsForRound = (round: number) => round + 2;
export const wildRankForRound = (round: number) => round + 2;
/** Nom d'une manche d'après sa valeur joker : « Manche du 3 » … « Manche de la Dame », « Manche du Roi ». */
export function roundName(round: number, lang: "fr" | "en" = "fr") {
  const rank = wildRankForRound(round);
  if (lang === "en") return `${rank === 11 ? "Jacks" : rank === 12 ? "Queens" : rank === 13 ? "Kings" : `${rank}s`} round`;
  return `Manche ${rank === 11 ? "du Valet" : rank === 12 ? "de la Dame" : rank === 13 ? "du Roi" : `du ${rank}`}`;
}
/** Le même nom en minuscule, au milieu d'une phrase (« Fin de la manche du 5 »). */
export const roundNameLower = (round: number, lang: "fr" | "en" = "fr") => {
  const s = roundName(round, lang);
  return s.charAt(0).toLowerCase() + s.slice(1);
};

export function isWild(id: number, wildRank: number) {
  const c = card(id);
  return c.joker || c.rank === wildRank;
}

export function penalty(id: number, wildRank: number) {
  const c = card(id);
  if (c.joker) return 50;
  if (c.rank === wildRank) return 20;
  return c.rank;
}

/** Ces cartes forment-elles un groupe ou une suite valide ? */
export function isMeld(ids: number[], wildRank: number): boolean {
  if (ids.length < 3) return false;
  const naturals = ids.filter((id) => !isWild(id, wildRank)).map(card);
  if (naturals.length === 0) return true;
  // groupe : même valeur
  if (naturals.every((c) => c.rank === naturals[0].rank)) return true;
  // suite : même famille, valeurs distinctes, trous comblés par les jokers
  if (!naturals.every((c) => c.suit === naturals[0].suit)) return false;
  const ranks = naturals.map((c) => c.rank);
  if (new Set(ranks).size !== ranks.length) return false;
  const span = Math.max(...ranks) - Math.min(...ranks) + 1;
  return span <= ids.length && ids.length <= 11;
}

export type Arrangement = { penalty: number; melds: number[][]; leftover: number[] };

const cache = new Map<string, Arrangement>();

/** Meilleure façon de combiner une main (pénalité minimale). */
export function bestArrangement(hand: number[], wildRank: number): Arrangement {
  const key = `${wildRank}:${[...hand].sort((a, b) => a - b).join(",")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const n = hand.length;
  const full = (1 << n) - 1;
  const valid = new Uint8Array(1 << n);
  for (let m = 1; m <= full; m++) {
    let bits = 0;
    for (let x = m; x; x &= x - 1) bits++;
    if (bits < 3) continue;
    const ids: number[] = [];
    for (let i = 0; i < n; i++) if (m & (1 << i)) ids.push(hand[i]);
    valid[m] = isMeld(ids, wildRank) ? 1 : 0;
  }
  const dp = new Int32Array(1 << n).fill(-1);
  const choice = new Int32Array(1 << n);
  dp[0] = 0;
  const pen = hand.map((id) => penalty(id, wildRank));
  // ordre croissant des masques : les sous-masques sont déjà calculés
  for (let m = 1; m <= full; m++) {
    const low = m & -m;
    const li = 31 - Math.clz32(low);
    let best = pen[li] + dp[m ^ low];
    let pick = low; // carte laissée seule
    for (let s = m; s; s = (s - 1) & m) {
      if (!(s & low) || !valid[s]) continue;
      const v = dp[m ^ s];
      if (v < best) {
        best = v;
        pick = s | (1 << 30); // marqueur « combinaison »
      }
    }
    dp[m] = best;
    choice[m] = pick;
  }
  const melds: number[][] = [];
  const leftover: number[] = [];
  for (let m = full; m; ) {
    const c = choice[m];
    const isCombo = (c & (1 << 30)) !== 0;
    const s = c & ~(1 << 30);
    const ids: number[] = [];
    for (let i = 0; i < n; i++) if (s & (1 << i)) ids.push(hand[i]);
    if (isCombo) melds.push(ids);
    else leftover.push(...ids);
    m ^= s;
  }
  const res = { penalty: dp[full], melds, leftover };
  if (cache.size > 2000) cache.clear();
  cache.set(key, res);
  return res;
}

/* --------------------------------- salle --------------------------------- */

export type Player = {
  /** a laissé passer son tour */
  away?: boolean;
  /** avatar personnalisé de l'élève inscrit (copié en rejoignant la salle) */
  look?: AvatarConfig | null;
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  hand: number[];
  total: number;
  scores: number[];
  wins: number;
  /** joueur virtuel (mode solo) */
  bot?: boolean;
  /** a rejoint avec une session formateur ouverte */
  staff?: boolean;
};

export type { ChatMessage } from "../chat.ts";

export type Phase = "lobby" | "draw" | "discard" | "roundEnd" | "end";

export type RoundResult = { playerId: string; penalty: number; melds: number[][]; leftover: number[] };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  rounds: number;
  phase: Phase;
  players: Player[];
  /** tempo choisi à la création (lib/timer.ts) */
  speed?: Speed;
  order: string[];
  dealerIdx: number;
  round: number;
  deck: number[];
  discard: number[];
  turnIdx: number;
  outPlayer: string | null;
  /** joueurs qui doivent encore jouer leur dernier tour */
  lastTurns: string[];
  results: RoundResult[];
  phaseEndsAt: number | null;
  /** fin de manche : joueurs qui veulent passer l'attente (tous les joueurs humains → manche suivante tout de suite) */
  skipVotes?: string[];
  /** journal [français, anglais] */
  log: [string, string][];
  winners: string[];
  gamesPlayed: number;
  /** partie solo (élève + joueurs virtuels), hors de la liste des tables des autres */
  solo?: boolean;
  /** heure du dernier coup joué (rythme des joueurs virtuels) */
  lastActionAt?: number;
  /** début du tour en cours */
  turnAt?: number;
  /** tchat de la salle (voir lib/chat.ts) */
  chat?: import("../chat.ts").ChatMessage[];
  createdAt: number;
  updatedAt: number;
};

type Rng = () => number;

export function createRoom(opts: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; rounds?: number }): Room {
  const name = opts.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(opts.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS))
    throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const rounds = Math.min(TOTAL_ROUNDS, Math.max(1, Math.floor(opts.rounds ?? TOTAL_ROUNDS)));
  const now = Date.now();
  return {
    id: randomId(8), name, maxPlayers, autoStart: opts.autoStart ?? true, rounds,
    speed: speedOf(opts.speed), phase: "lobby", players: [], order: [], dealerIdx: 0, round: 0, deck: [], discard: [],
    turnIdx: 0, outPlayer: null, lastTurns: [], results: [], phaseEndsAt: null, log: [], winners: [],
    gamesPlayed: 0, createdAt: now, updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
export const currentId = (r: Room) => r.order[r.turnIdx] ?? null;
const say = (r: Room, t: [string, string]) => {
  r.log.push(t);
  if (r.log.length > 60) r.log.shift();
};

export function join(r: Room, rawName: string, rng: Rng = Math.random) {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) throw new GameError("Ton nom doit contenir au moins 2 caractères.");
  const existing = r.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length >= r.maxPlayers) throw new GameError("Cette salle est complète.");
  const p: Player = { id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(), hand: [], total: 0, scores: [], wins: 0 };
  r.players.push(p);
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, rng);
  return p;
}

export function leave(r: Room, id: string) {
  if (r.phase !== "lobby") throw new GameError("Tu ne peux pas quitter une partie en cours.");
  r.players = r.players.filter((p) => p.id !== id);
}

export function startGame(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (r.players.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  r.order = shuffle(r.players.map((p) => p.id), rng);
  r.players.forEach((p) => {
    p.total = 0;
    p.scores = [];
  });
  r.dealerIdx = r.order.length - 1; // le 1er de la liste commence
  r.round = 0;
  r.log = [];
  r.winners = [];
  r.gamesPlayed += 1;
  deal(r, rng);
}

function deal(r: Room, rng: Rng = Math.random) {
  r.round += 1;
  const n = cardsForRound(r.round);
  r.deck = shuffle(Array.from({ length: DECK_SIZE }, (_, i) => i), rng);
  for (const p of r.players) p.hand = r.deck.splice(0, n);
  r.discard = [r.deck.shift()!];
  r.turnIdx = (r.dealerIdx + 1) % r.order.length;
  r.outPlayer = null;
  r.lastTurns = [];
  r.results = [];
  r.phase = "draw";
  r.phaseEndsAt = null;
  r.lastActionAt = r.turnAt = Date.now();
  say(r, [`🃏 ${roundName(r.round)} : ${n} cartes chacun, les ${rankLabel(wildRankForRound(r.round))} sont jokers.`, `🃏 ${roundName(r.round, "en")}: ${n} cards each, ${rankLabelEn(wildRankForRound(r.round))}s are wild.`]);
}

function requireTurn(r: Room, playerId: string, phase: Phase) {
  if (r.phase !== phase) throw new GameError(phase === "draw" ? "Tu as déjà pioché." : "Pioche d'abord une carte.");
  if (currentId(r) !== playerId) throw new GameError("Ce n'est pas ton tour.");
}

export function draw(r: Room, playerId: string, from: "deck" | "discard", rng: Rng = Math.random) {
  if (r.phase !== "draw" && r.phase !== "discard") throw new GameError("Ce n'est pas le moment de piocher.");
  requireTurn(r, playerId, "draw");
  const p = find(r, playerId)!;
  if (from === "discard") {
    if (!r.discard.length) throw new GameError("La défausse est vide.");
    p.hand.push(r.discard.pop()!);
    say(r, [`${p.name} prend la carte de la défausse.`, `${p.name} takes the discarded card.`]);
  } else {
    if (!r.deck.length) {
      const top = r.discard.pop()!;
      r.deck = shuffle(r.discard, rng);
      r.discard = [top];
      say(r, ["🔀 La pioche est vide : la défausse est remélangée.", "🔀 The deck is empty: the discard pile is reshuffled."]);
    }
    if (!r.deck.length) throw new GameError("Plus aucune carte à piocher.");
    p.hand.push(r.deck.shift()!);
    say(r, [`${p.name} pioche une carte.`, `${p.name} draws a card.`]);
  }
  r.phase = "discard";
  r.lastActionAt = Date.now();
}

/**
 * La main, dans l'ordre où le joueur l'a rangée, se découpe-t-elle entièrement
 * en combinaisons de cartes côte à côte ? (la sortie n'est pas trouvée à sa place)
 */
export function isLinedUp(ordered: number[], wildRank: number): boolean {
  const n = ordered.length;
  const ok = new Array<boolean>(n + 1).fill(false);
  ok[0] = true;
  for (let end = 3; end <= n; end++)
    for (let start = 0; start <= end - 3 && !ok[end]; start++)
      if (ok[start] && isMeld(ordered.slice(start, end), wildRank)) ok[end] = true;
  return ok[n];
}

/**
 * Combinaisons déjà formées par le joueur dans SA main, telle qu'il l'a rangée : des cartes côte à côte
 * (au moins 3) qui forment un groupe ou une suite. Rien n'est déplacé : on ne fait que les repérer.
 * Renvoie les tranches [début, fin[ ; on couvre le plus de cartes possible, avec le moins de tranches.
 */
export function lineBlocks(ordered: number[], wildRank: number): [number, number][] {
  const n = ordered.length;
  // best[i] : meilleur découpage des i premières cartes (cartes couvertes, nombre de tranches, d'où l'on vient)
  const best: { covered: number; blocks: number; from: number; meld: boolean }[] = [{ covered: 0, blocks: 0, from: -1, meld: false }];
  for (let end = 1; end <= n; end++) {
    const prev = best[end - 1];
    let b = { covered: prev.covered, blocks: prev.blocks, from: end - 1, meld: false };
    for (let start = 0; start <= end - 3; start++) {
      if (!isMeld(ordered.slice(start, end), wildRank)) continue;
      const covered = best[start].covered + end - start, blocks = best[start].blocks + 1;
      if (covered > b.covered || (covered === b.covered && blocks < b.blocks)) b = { covered, blocks, from: start, meld: true };
    }
    best.push(b);
  }
  const out: [number, number][] = [];
  for (let end = n; end > 0; end = best[end].from) if (best[end].meld) out.unshift([best[end].from, end]);
  return out;
}

/**
 * Défausser une carte ; `goOut` = annoncer sa sortie : la main restante, dans l'ordre
 * `arranged` choisi par le joueur, doit être rangée en combinaisons côte à côte.
 */
export function discard(r: Room, playerId: string, cardId: number, goOut = false, now = Date.now(), arranged: number[] = []) {
  requireTurn(r, playerId, "discard");
  const p = find(r, playerId)!;
  const i = p.hand.indexOf(cardId);
  if (i < 0) throw new GameError("Cette carte n'est pas dans ta main.");
  const rest = p.hand.filter((_, k) => k !== i);
  const wild = wildRankForRound(r.round);
  if (goOut) {
    if (r.outPlayer) throw new GameError("Un joueur est déjà sorti : c'est ton dernier tour.");
    const same = arranged.length === rest.length && [...arranged].sort((a, b) => a - b).join() === [...rest].sort((a, b) => a - b).join();
    if (!same || !isLinedUp(arranged, wild))
      throw new GameError("Pour sortir, range toutes tes cartes en combinaisons côte à côte (au moins 3 cartes chacune).");
  }
  p.hand = rest;
  r.discard.push(cardId);
  r.lastActionAt = now;
  const c = card(cardId);
  if (!goOut) say(r, [`${p.name} défausse ${c.joker ? "un joker 🃏" : `${rankLabel(c.rank)} ${SUITS[c.suit].symbol}`}.`, `${p.name} discards ${c.joker ? "a joker 🃏" : `${rankLabelEn(c.rank)} ${SUITS[c.suit].symbol}`}.`]);
  if (goOut) {
    r.outPlayer = p.id;
    const n = r.order.length;
    r.lastTurns = Array.from({ length: n - 1 }, (_, k) => r.order[(r.turnIdx + 1 + k) % n]);
    say(r, [`👑 ${p.name} sort ! Chacun joue un dernier tour.`, `👑 ${p.name} goes out! Everyone plays one last turn.`]);
  }
  if (r.outPlayer && !goOut) r.lastTurns = r.lastTurns.filter((id) => id !== p.id);
  if (r.outPlayer && r.lastTurns.length === 0) return scoreRound(r, now);
  r.turnIdx = (r.turnIdx + 1) % r.order.length;
  r.phase = "draw";
  r.turnAt = now;
}

function scoreRound(r: Room, now: number) {
  const wild = wildRankForRound(r.round);
  r.results = r.order.map((id) => {
    const p = find(r, id)!;
    const a = bestArrangement(p.hand, wild);
    const pen = id === r.outPlayer ? 0 : a.penalty;
    p.scores.push(pen);
    p.total += pen;
    return { playerId: id, penalty: pen, melds: a.melds, leftover: a.leftover };
  });
  say(r, [`📊 Fin de la ${roundNameLower(r.round)}.`, `📊 End of the ${roundNameLower(r.round, "en")}.`]);
  if (r.round >= r.rounds) {
    const min = Math.min(...r.players.map((p) => p.total));
    r.winners = r.players.filter((p) => p.total === min).map((p) => p.id);
    r.winners.forEach((id) => (find(r, id)!.wins += 1));
    r.phase = "end";
    r.phaseEndsAt = null;
    say(r, [`🏆 ${r.winners.map((id) => find(r, id)!.name).join(" et ")} ${r.winners.length > 1 ? "gagnent" : "gagne"} avec ${min} points.`, `🏆 ${r.winners.map((id) => find(r, id)!.name).join(" and ")} ${r.winners.length > 1 ? "win" : "wins"} with ${min} points.`]);
    return;
  }
  r.phase = "roundEnd";
  r.phaseEndsAt = now + ROUND_END_MS;
  r.skipVotes = [];
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits => waitFor(r.phase === "draw" || r.phase === "discard" ? find(r, currentId(r)) : null, turnEnd(r));

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  // partie terminée : nouvelle partie 20 s après le bilan, s'il reste assez de joueurs
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng), now)) return true;
  if (r.phase === "roundEnd" && r.phaseEndsAt !== null && now >= r.phaseEndsAt) {
    r.dealerIdx = (r.dealerIdx + 1) % r.order.length;
    deal(r, rng);
    return true;
  }
  // joueur virtuel : il joue tout son tour (pioche + défausse) après une courte pause
  if ((r.phase === "draw" || r.phase === "discard") && find(r, currentId(r))?.bot && now >= (r.lastActionAt ?? 0) + BOT_DELAY_MS) {
    botTurn(r, now, rng);
    return true;
  }
  // joueur trop lent : le jeu joue ce tour pour lui
  const end = turnEnd(r);
  if (end !== null && now >= end) {
    const p = find(r, currentId(r))!;
    if (!p.away) say(r, [`⏱️ ${p.name} n'a pas joué à temps.`, `⏱️ ${p.name} ran out of time.`]);
    p.away = true;
    botTurn(r, now, rng);
    return true;
  }
  return false;
}

/** Fin du temps du joueur qui a la main (null : pas de limite, ou c'est un robot). Salles d'avant les tempos : sans limite. */
export function turnEnd(r: Room): number | null {
  if ((r.phase !== "draw" && r.phase !== "discard") || !r.speed || untimed(r)) return null;
  const p = find(r, currentId(r));
  return !p || p.bot ? null : (r.turnAt ?? r.lastActionAt ?? 0) + turnMs(r, TURN_MS);
}
/** Un joueur agit : il n'est plus considéré comme absent. */
export function back(r: Room, id: string) {
  const p = find(r, id);
  if (p) p.away = false;
}

/** Plus petite pénalité possible après avoir défaussé une carte (et laquelle), en gardant si possible les jokers. */
function bestDiscard(hand: number[], wild: number, keep?: number) {
  let best: { id: number; pen: number } | null = null;
  for (const id of new Set(hand)) {
    if (id === keep && hand.length > 1) continue;
    const rest = [...hand];
    rest.splice(rest.indexOf(id), 1);
    const pen = bestArrangement(rest, wild).penalty;
    // à pénalité égale : jeter la carte qui coûte le plus, jamais un joker si on peut l'éviter
    const better = !best || pen < best.pen || (pen === best.pen && (isWild(best.id, wild) ? !isWild(id, wild) || penalty(id, wild) > penalty(best.id, wild) : !isWild(id, wild) && penalty(id, wild) > penalty(best.id, wild)));
    if (better) best = { id, pen };
  }
  return best!;
}

/** Tour d'un joueur virtuel : prend la défausse si elle l'aide, défausse au mieux et sort dès qu'il le peut. */
function botTurn(r: Room, now: number, rng: Rng) {
  const id = currentId(r)!;
  const p = find(r, id)!;
  const wild = wildRankForRound(r.round);
  if (r.phase === "draw") {
    const top = r.discard[r.discard.length - 1];
    const useful = top !== undefined && bestDiscard([...p.hand, top], wild, top).pen < bestArrangement(p.hand, wild).penalty;
    draw(r, id, useful ? "discard" : "deck", rng);
  }
  const d = bestDiscard(p.hand, wild);
  const rest = [...p.hand];
  rest.splice(rest.indexOf(d.id), 1);
  discard(r, id, d.id, d.pen === 0 && !r.outPlayer, now, bestArrangement(rest, wild).melds.flat());
}

/** Crée une partie solo déjà lancée : l'élève contre 2 joueurs virtuels. */
export function createSolo(studentName: string, rounds: number, rng: Rng = Math.random) {
  const r = createRoom({ name: `Solo · ${studentName}`.slice(0, 40), maxPlayers: SOLO_PLAYERS, autoStart: false, rounds });
  r.solo = true;
  const me = join(r, studentName, rng);
  for (const name of BOT_NAMES.slice(0, SOLO_PLAYERS - 1))
    r.players.push({ id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(), hand: [], total: 0, scores: [], wins: 0, bot: true });
  startGame(r, rng);
  return { room: r, me };
}

/** Partie solo terminée : l'élève relance une nouvelle partie. */
export function replaySolo(r: Room, playerId: string, rng: Rng = Math.random) {
  if (!r.solo) throw new GameError("Seul le formateur peut relancer cette partie.");
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  if (!find(r, playerId)) throw new GameError("Tu ne fais pas partie de cette salle.");
  startGame(r, rng);
}

/**
 * Fin de manche : un joueur demande à passer l'attente. Quand tous les joueurs humains de la table l'ont demandé,
 * le chrono est coupé et la manche suivante commence tout de suite.
 */
export function voteSkip(r: Room, playerId: string, rng: Rng = Math.random) {
  if (r.phase !== "roundEnd") throw new GameError("Pas d'attente à passer maintenant.");
  if (!r.order.includes(playerId)) throw new GameError("Tu ne fais pas partie de cette partie.");
  const votes = (r.skipVotes ??= []);
  if (!votes.includes(playerId)) votes.push(playerId);
  const humans = r.order.filter((id) => !find(r, id)?.bot);
  if (humans.every((id) => votes.includes(id))) nextRound(r, rng);
}

/** Le formateur passe la manche suivante tout de suite. */
export function nextRound(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "roundEnd") throw new GameError("Pas de manche à lancer maintenant.");
  r.phaseEndsAt = 0;
  advance(r, Date.now(), rng);
}

export function backToLobby(r: Room) {
  r.phase = "lobby";
  r.round = 0;
  r.deck = [];
  r.discard = [];
  r.results = [];
  r.winners = [];
  r.players.forEach((p) => (p.hand = []));
}

/** Retirer un joueur (en partie : sa main est défaussée, il ne joue plus). */
export function kick(r: Room, id: string, now = Date.now()) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (r.phase === "lobby" || r.phase === "end") {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    return;
  }
  const wasCurrent = currentId(r) === id;
  const idx = r.order.indexOf(id);
  r.players = r.players.filter((x) => x.id !== id);
  r.order = r.order.filter((x) => x !== id);
  r.lastTurns = r.lastTurns.filter((x) => x !== id);
  if (r.order.length < MIN_PLAYERS) {
    backToLobby(r);
    return;
  }
  if (idx < r.turnIdx) r.turnIdx -= 1;
  if (idx < r.dealerIdx) r.dealerIdx -= 1;
  if (r.dealerIdx >= r.order.length) r.dealerIdx = 0;
  if (r.turnIdx >= r.order.length) r.turnIdx = 0;
  if (wasCurrent && (r.phase === "draw" || r.phase === "discard")) {
    r.phase = "draw";
    r.turnAt = now;
  }
  if (r.outPlayer && r.lastTurns.length === 0 && (r.phase === "draw" || r.phase === "discard")) scoreRound(r, now);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const wild = wildRankForRound(r.round || 1);
  const showResults = r.phase === "roundEnd" || r.phase === "end";
  return {
    id: r.id,
    name: r.name,
    maxPlayers: r.maxPlayers,
    autoStart: r.autoStart,
    rounds: r.rounds,
    solo: !!r.solo,
    speed: r.speed ?? "libre",
    phase: r.phase,
    round: r.round,
    cardsThisRound: cardsForRound(r.round || 1),
    wildRank: wild,
    current: r.phase === "draw" || r.phase === "discard" ? currentId(r) : null,
    dealer: r.order[r.dealerIdx] ?? null,
    order: r.order,
    deckCount: r.deck.length,
    discardTop: r.discard[r.discard.length - 1] ?? null,
    outPlayer: r.outPlayer,
    lastTurns: r.lastTurns,
    players: r.players.map((p) => ({
      id: p.id,
      name: p.name,
      look: p.look ?? null,
      cards: p.hand.length,
      total: p.total,
      scores: p.scores,
      wins: p.wins,
      bot: !!p.bot,
      away: !!p.away,
      hand: admin ? p.hand : null,
    })),
    results: showResults ? r.results : [],
    phaseEndsAt: r.phaseEndsAt,
    turnEndsAt: turnEnd(r),
    /** fin de manche : joueurs qui veulent passer l'attente */
    skipVotes: r.phase === "roundEnd" ? (r.skipVotes ?? []) : [],
    /** partie terminée : heure de la nouvelle partie automatique */
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(),
    log: r.log.slice(-12),
    winners: r.winners,
    me: me
      ? {
          id: me.id,
          name: me.name,
          hand: me.hand,
        }
      : null,
  };
}

export type RoomView = ReturnType<typeof viewFor>;
