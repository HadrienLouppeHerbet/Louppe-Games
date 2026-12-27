/**
 * « Mille Sillons » — course de tracteurs, 2 à 6 joueurs (mêmes règles que les jeux de course à cartes d'attaque et
 * de parade ; nom, textes et dessins à nous).
 *
 *  - 106 cartes : distances (25, 50, 75, 100, 200), attaques, parades et 4 atouts. On a 6 cartes en main ; à son tour
 *    on en pioche une (automatique), puis on en joue une ou on en jette une.
 *  - Pour rouler, il faut un chien de berger (« la route est libre »), et un autre après chaque réparation.
 *  - Attaques, sur un tracteur qui roule : troupeau (→ chien), panne sèche (→ bidon), pneu crevé (→ roue),
 *    moteur en panne (→ outils). Chemin boueux (même à l'arrêt) : 50 sillons au plus par carte (→ planches).
 *  - Atouts : protègent toute la partie contre leur attaque ; on rejoue après en avoir posé un. Le convoi agricole protège du
 *    troupeau et de la boue, et dispense de chien.
 *  - Riposte éclair : juste après une attaque (RIPOSTE_MS), poser l'atout qui la contre l'annule ; on prend alors la main.
 *    La pause a lieu après TOUTE attaque : elle ne dit donc pas si la cible a l'atout.
 *  - Pioche vide : les cartes jouées et jetées sont remélangées (les 106 cartes ne suffisent pas à 4 joueurs et plus).
 *  - Il faut tomber juste sur l'arrivée (500, 700 ou 1000). Deux cartes 200 au plus. Points : 1 par sillon, 100 par atout,
 *    300 par riposte, 400 pour l'arrivée. Le plus de points gagne.
 */
import { alone, speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const SOLO_PLAYERS = 3;
export const GOALS = [500, 700, 1000] as const;
/** distance conseillée, pour des parties de durée proche (80 à 100 coups) ; à 5 et plus il y a moins d'attaques */
export const goalFor = (players: number) => (players === 2 ? 1000 : players === 4 ? 500 : 700);
export const HAND = 6;
export const TURN_MS = 30_000;
export const RIPOSTE_MS = 6000;
const RIPOSTE: Record<Speed, number> = { rapide: 5000, normal: RIPOSTE_MS, lent: 10_000, libre: 15_000 };
/** seul contre des robots : la partie reprend vite quand l'élève n'a rien à décider */
const SHORT_MS = 2500;
export const BOT_DELAY_MS = 1800;
export const PTS = { safety: 100, riposte: 300, finish: 400 };
const BOT_NAMES = ["Robot Ada", "Robot Max", "Robot Lia", "Robot Tom", "Robot Zoé"];

export type Hazard = "herd" | "fuel" | "tire" | "engine" | "mud";
export type Kind = "25" | "50" | "75" | "100" | "200" | Hazard | "dog" | "can" | "wheel" | "tools" | "planks" | "convoy" | "tank" | "solid" | "ace";
/** composition du paquet : 46 distances, 18 attaques, 38 parades, 4 atouts */
export const DECK: [Kind, number][] = [
  ["25", 10], ["50", 10], ["75", 10], ["100", 12], ["200", 4],
  ["herd", 5], ["mud", 4], ["fuel", 3], ["tire", 3], ["engine", 3],
  ["dog", 14], ["planks", 6], ["can", 6], ["wheel", 6], ["tools", 6],
  ["convoy", 1], ["tank", 1], ["solid", 1], ["ace", 1],
];
const KINDS = DECK.flatMap(([k, n]) => Array<Kind>(n).fill(k));
/** À 5 joueurs et plus, une partie des attaques reste dans la boîte : sinon tout le monde est toujours arrêté. */
export const CROWD = 5;
const CROWD_KEEP = 1 / 3;
export function deckFor(players: number) {
  const seen: Partial<Record<Kind, number>> = {};
  return KINDS.map((_, i) => i).filter((i) => {
    const k = KINDS[i], n = (seen[k] = (seen[k] ?? 0) + 1);
    return players < CROWD || !(k in FIX) || n <= Math.ceil(DECK.find(([x]) => x === k)![1] * CROWD_KEEP);
  });
}
/** Carte 0 à 105 → sorte. */
export const kindOf = (c: number) => KINDS[c];

export const NAMES: Record<Kind, [string, string]> = {
  "25": ["25 sillons", "25 furrows"], "50": ["50 sillons", "50 furrows"], "75": ["75 sillons", "75 furrows"], "100": ["100 sillons", "100 furrows"], "200": ["200 sillons", "200 furrows"],
  herd: ["Troupeau", "Herd"], mud: ["Chemin boueux", "Muddy track"], fuel: ["Panne sèche", "Out of fuel"], tire: ["Pneu crevé", "Flat tyre"], engine: ["Moteur en panne", "Engine failure"],
  dog: ["Chien de berger", "Sheepdog"], planks: ["Planches", "Planks"], can: ["Bidon", "Fuel can"], wheel: ["Roue de secours", "Spare wheel"], tools: ["Boîte à outils", "Toolbox"],
  convoy: ["Convoi agricole", "Farm convoy"], tank: ["Cuve de carburant", "Fuel tank"], solid: ["Roue blindée", "Armoured wheel"], ace: ["As de la mécanique", "Ace mechanic"],
};
const FIX: Record<Hazard, Kind> = { herd: "dog", fuel: "can", tire: "wheel", engine: "tools", mud: "planks" };
const GUARD: Record<Hazard, Kind> = { herd: "convoy", mud: "convoy", fuel: "tank", tire: "solid", engine: "ace" };
const isKm = (k: Kind) => /^\d+$/.test(k);
const isHazard = (k: Kind): k is Hazard => k in FIX;
export const isSafety = (k: Kind) => k === "convoy" || k === "tank" || k === "solid" || k === "ace";
export type Family = "km" | "attack" | "fix" | "safety";
export const familyOf = (k: Kind): Family => (isKm(k) ? "km" : isHazard(k) ? "attack" : isSafety(k) ? "safety" : "fix");

/** Pourquoi le tracteur est arrêté : start (pas encore parti), fixed (réparé, il manque le chien), ou l'attaque. null : il roule. */
export type Stop = "start" | "fixed" | "herd" | "fuel" | "tire" | "engine" | null;

export type Player = {
  look?: AvatarConfig | null;
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  hand: number[];
  km: number;
  twos: number;
  stop: Stop;
  mud: boolean;
  safeties: Kind[];
  ripostes: number;
  wins: number;
  away?: boolean;
  bot?: boolean;
  staff?: boolean;
};
export type Phase = "lobby" | "play" | "riposte" | "end";
/** dernier coup, pour l'animer chez tout le monde */
export type Move = { n: number; by: string; card: Kind; target?: string; type: "play" | "discard" | "riposte" };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  goal: number;
  fill: boolean;
  phase: Phase;
  players: Player[];
  /** tempo choisi à la création (lib/timer.ts) */
  speed?: Speed;
  order: string[];
  turnIdx: number;
  deck: number[];
  /** cartes jouées ou jetées, remélangées quand la pioche est vide (jamais les atouts) */
  trash: number[];
  /** carte piochée ce tour-ci (mise en avant dans la main) */
  drawn: number | null;
  move: Move | null;
  moves: number;
  /** attaque en cours : `before` = état de la cible, à rendre en cas de riposte */
  attack: { by: string; target: string; hazard: Hazard; before: { stop: Stop; mud: boolean } } | null;
  phaseEndsAt: number | null;
  actBy: number | null;
  lastActionAt: number;
  finisher: string | null;
  log: [string, string][];
  winners: string[];
  gamesPlayed: number;
  solo?: boolean;
  chat?: import("../chat.ts").ChatMessage[];
  createdAt: number;
  updatedAt: number;
};
type Rng = () => number;

export function createRoom(o: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; goal?: number; fill?: boolean }): Room {
  const name = o.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(o.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS)) throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const now = Date.now();
  return {
    id: randomId(8), name, maxPlayers, autoStart: o.autoStart ?? true, goal: (GOALS as readonly number[]).includes(o.goal!) ? o.goal! : goalFor(maxPlayers), fill: !!o.fill,
    speed: speedOf(o.speed), phase: "lobby", players: [], order: [], turnIdx: 0, deck: [], trash: [], drawn: null, move: null, moves: 0, attack: null, phaseEndsAt: null, actBy: null, lastActionAt: now,
    finisher: null, log: [], winners: [], gamesPlayed: 0, createdAt: now, updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const must = (r: Room, id: string) => find(r, id)!;
const playing = (r: Pick<Room, "phase">) => r.phase === "play" || r.phase === "riposte";
export const currentId = (r: Room) => (r.phase === "play" ? (r.order[r.turnIdx] ?? null) : null);
const say = (r: Room, fr: string, en: string) => {
  r.log.push([fr, en]);
  if (r.log.length > 60) r.log.shift();
};
const FRESH = () => ({ hand: [] as number[], km: 0, twos: 0, stop: "start" as Stop, mud: false, safeties: [] as Kind[], ripostes: 0, away: false });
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
  if (r.fill && !r.solo) for (let i = 0; r.players.length < r.maxPlayers; i++) r.players.push(newPlayer(BOT_NAMES[i] ?? `Robot ${i + 1}`, rng, true));
  for (const p of r.players) Object.assign(p, FRESH());
  r.order = shuffle(r.players.map((p) => p.id), rng);
  r.deck = shuffle(deckFor(r.players.length), rng);
  for (const p of r.players) p.hand = r.deck.splice(0, HAND);
  Object.assign(r, { trash: [], move: null, moves: 0, attack: null, finisher: null, log: [], winners: [], gamesPlayed: r.gamesPlayed + 1, phaseEndsAt: null });
  say(r, `🚜 Départ ! Arrivée à ${r.goal} sillons.`, `🚜 Go! The finish is at ${r.goal} furrows.`);
  beginTurn(r, 0, now, rng);
}

/** Tour de ce joueur : il pioche. */
function beginTurn(r: Room, idx: number, now: number, rng: Rng) {
  r.phase = "play";
  r.attack = null;
  r.phaseEndsAt = null;
  r.drawn = null;
  r.turnIdx = idx % r.order.length;
  const p = must(r, r.order[r.turnIdx]);
  // après une riposte, il manque une carte de plus
  while (p.hand.length < HAND + 1) {
    if (!r.deck.length) {
      if (!r.trash.length) break;
      r.deck = shuffle(r.trash, rng);
      r.trash = [];
      say(r, "🔀 Pioche vide : les cartes jouées sont remélangées.", "🔀 Empty draw pile: played cards are shuffled back in.");
    }
    p.hand.push((r.drawn = r.deck.shift()!));
  }
  r.lastActionAt = now;
  r.actBy = now + turnMs(r, TURN_MS);
}
const nextTurn = (r: Room, now: number, rng: Rng) => beginTurn(r, r.turnIdx + 1, now, rng);

const has = (p: Player, k: Kind) => p.safeties.includes(k);
/** Peut-on attaquer ce joueur avec cette carte ? */
export function canAttack(p: Player, h: Hazard) {
  if (has(p, GUARD[h])) return false;
  return h === "mud" ? !p.mud : p.stop === null;
}
/** Pourquoi une carte (hors attaque) ne se joue pas : null si elle se joue. */
export function blocked(r: Pick<Room, "goal">, p: Player, k: Kind): "stopped" | "mud" | "far" | "twos" | "useless" | null {
  if (isSafety(k)) return null;
  if (isKm(k)) {
    const d = Number(k);
    if (p.stop !== null) return "stopped";
    if (p.mud && d > 50) return "mud";
    if (d === 200 && p.twos >= 2) return "twos";
    return p.km + d > r.goal ? "far" : null;
  }
  if (k === "dog") return p.stop === "start" || p.stop === "fixed" || p.stop === "herd" ? null : "useless";
  if (k === "planks") return p.mud ? null : "useless";
  return p.stop !== null && p.stop !== "start" && p.stop !== "fixed" && FIX[p.stop] === k ? null : "useless";
}

function myTurn(r: Room, id: string, card: number) {
  if (r.phase === "riposte") throw new GameError("Attends la fin de l'attaque.");
  if (r.phase !== "play") throw new GameError("Ce n'est pas le moment de jouer une carte.");
  if (currentId(r) !== id) throw new GameError("Ce n'est pas ton tour.");
  const p = must(r, id);
  if (!p.hand.includes(card)) throw new GameError("Cette carte n'est pas dans ta main.");
  return p;
}
function drop(r: Room, p: Player, card: number) {
  p.hand = p.hand.filter((c) => c !== card);
  if (!isSafety(kindOf(card))) r.trash.push(card);
}
const show = (r: Room, m: Omit<Move, "n">) => (r.move = { ...m, n: ++r.moves });

/** Un atout posé enlève l'attaque qu'il contre. */
function addSafety(p: Player, k: Kind) {
  p.safeties.push(k);
  if (k === "convoy") p.mud = false;
  if (p.stop && p.stop !== "start" && p.stop !== "fixed" && GUARD[p.stop] === k) p.stop = "fixed";
  if (has(p, "convoy") && (p.stop === "start" || p.stop === "fixed")) p.stop = null;
}

export function play(r: Room, id: string, card: number, targetId?: string, now = Date.now(), rng: Rng = Math.random) {
  const p = myTurn(r, id, card), k = kindOf(card), [fr, en] = NAMES[k];
  if (isHazard(k)) {
    const target = find(r, targetId);
    if (!target || target.id === id) throw new GameError("Choisis un joueur à attaquer.");
    if (!canAttack(target, k)) throw new GameError("Tu ne peux pas attaquer ce joueur avec cette carte.");
    drop(r, p, card);
    r.attack = { by: id, target: target.id, hazard: k, before: { stop: target.stop, mud: target.mud } };
    if (k === "mud") target.mud = true;
    else target.stop = k;
    show(r, { by: id, card: k, target: target.id, type: "play" });
    say(r, `💥 ${p.name} attaque ${target.name} : ${fr.toLowerCase()}.`, `💥 ${p.name} attacks ${target.name}: ${en.toLowerCase()}.`);
    r.phase = "riposte";
    r.actBy = null;
    r.lastActionAt = now;
    // seul contre des robots : s'il peut riposter, on l'attend (riposter ou laisser passer)
    r.phaseEndsAt = !alone(r) ? now + RIPOSTE[speedOf(r.speed)] : !target.bot && counter(r, target.id) !== null ? null : now + SHORT_MS;
    return;
  }
  const why = blocked(r, p, k);
  if (why === "stopped") throw new GameError("Ton tracteur est arrêté.");
  if (why === "mud") throw new GameError("Chemin boueux : 50 sillons au plus.");
  if (why === "twos") throw new GameError("Deux cartes 200 au plus par partie.");
  if (why === "far") throw new GameError("Tu dois tomber juste sur l'arrivée.");
  if (why) throw new GameError("Cette carte ne te sert à rien maintenant.");
  drop(r, p, card);
  show(r, { by: id, card: k, type: "play" });
  if (isSafety(k)) {
    addSafety(p, k);
    say(r, `⭐ ${p.name} pose un atout : ${fr.toLowerCase()}, et rejoue.`, `⭐ ${p.name} plays a trump: ${en.toLowerCase()}, and plays again.`);
    return beginTurn(r, r.turnIdx, now, rng);
  }
  if (isKm(k)) {
    p.km += Number(k);
    if (k === "200") p.twos += 1;
    say(r, `🚜 ${p.name} avance de ${k} (${p.km}).`, `🚜 ${p.name} moves ${k} (${p.km}).`);
    if (p.km === r.goal) {
      r.finisher = id;
      say(r, `🏁 ${p.name} passe l'arrivée !`, `🏁 ${p.name} crosses the finish line!`);
      return finish(r);
    }
  } else {
    if (k === "planks") p.mud = false;
    else p.stop = k === "dog" || has(p, "convoy") ? null : "fixed";
    say(r, `🔧 ${p.name} : ${fr.toLowerCase()}.`, `🔧 ${p.name}: ${en.toLowerCase()}.`);
  }
  nextTurn(r, now, rng);
}

export function discard(r: Room, id: string, card: number, now = Date.now(), rng: Rng = Math.random) {
  const p = myTurn(r, id, card), k = kindOf(card);
  if (isSafety(k)) throw new GameError("Un atout ne se jette pas : pose-le.");
  drop(r, p, card);
  show(r, { by: id, card: k, type: "discard" });
  say(r, `🗑 ${p.name} jette une carte : ${NAMES[k][0].toLowerCase()}.`, `🗑 ${p.name} discards: ${NAMES[k][1].toLowerCase()}.`);
  nextTurn(r, now, rng);
}

/** Atout de la cible qui contre l'attaque en cours (carte de sa main), s'il l'a. */
const counter = (r: Room, id: string) => (r.phase === "riposte" && r.attack?.target === id ? (must(r, id).hand.find((c) => kindOf(c) === GUARD[r.attack!.hazard]) ?? null) : null);

export function riposte(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  if (r.phase !== "riposte" || r.attack?.target !== id) throw new GameError("Trop tard pour riposter.");
  const card = counter(r, id);
  if (card === null) throw new GameError("Tu n'as pas l'atout qu'il faut.");
  const p = must(r, id), k = kindOf(card);
  Object.assign(p, r.attack.before);
  drop(r, p, card);
  addSafety(p, k);
  p.ripostes += 1;
  show(r, { by: id, card: k, target: r.attack.by, type: "riposte" });
  say(r, `⚡ Riposte éclair de ${p.name} : ${NAMES[k][0].toLowerCase()} !`, `⚡ Lightning counter by ${p.name}: ${NAMES[k][1].toLowerCase()}!`);
  // il prend la main, même si d'autres joueurs étaient avant lui
  beginTurn(r, r.order.indexOf(id), now, rng);
}

/** Seul contre des robots : il garde son atout et laisse passer l'attaque. */
export function letPass(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  if (r.phase !== "riposte" || r.attack?.target !== id || r.phaseEndsAt !== null) throw new GameError("Trop tard pour riposter.");
  nextTurn(r, now, rng);
}

export const pointsOf = (r: Pick<Room, "finisher">, p: Player) => p.km + PTS.safety * p.safeties.length + PTS.riposte * p.ripostes + (r.finisher === p.id ? PTS.finish : 0);

function finish(r: Room) {
  const top = Math.max(...r.players.map((p) => pointsOf(r, p)));
  r.winners = r.players.filter((p) => pointsOf(r, p) === top).map((p) => p.id);
  for (const id of r.winners) must(r, id).wins += 1;
  Object.assign(r, { phase: "end", phaseEndsAt: null, actBy: null, attack: null, drawn: null });
  const names = (and: string) => r.winners.map((id) => must(r, id).name).join(` ${and} `);
  const many = r.winners.length > 1;
  say(r, `🏆 ${names("et")} ${many ? "gagnent" : "gagne"} !`, `🏆 ${names("and")} ${many ? "win" : "wins"}!`);
}

/* ------------------------ temps et joueurs virtuels ------------------------ */

/** Coup d'un robot (ou d'un joueur absent) : il ne regarde que sa main et ce que tout le monde voit. */
export function botMove(r: Room, id: string): { card: number; target?: string } | { discard: number } {
  const p = must(r, id), hand = p.hand;
  const ok = hand.filter((c) => !isHazard(kindOf(c)) && blocked(r, p, kindOf(c)) === null);
  const of = (k: Kind) => hand.find((c) => kindOf(c) === k);
  const km = ok.filter((c) => isKm(kindOf(c))).sort((a, b) => Number(kindOf(b)) - Number(kindOf(a)));
  // tout droit vers l'arrivée
  const win = km.find((c) => p.km + Number(kindOf(c)) === r.goal);
  if (win !== undefined) return { card: win };
  const fix = ok.find((c) => familyOf(kindOf(c)) === "fix" && kindOf(c) !== "planks");
  if (fix !== undefined) return { card: fix };
  // un atout : tout de suite s'il débloque ou si l'arrivée approche ; sinon on le garde pour riposter
  const safe = ok.filter((c) => isSafety(kindOf(c)));
  const useful = safe.find((c) => (p.stop && p.stop in GUARD && GUARD[p.stop as Hazard] === kindOf(c)) || (kindOf(c) === "convoy" && (p.stop !== null || p.mud)));
  if (useful !== undefined) return { card: useful };
  if (safe.length && r.players.some((x) => x.km > r.goal * 0.7)) return { card: safe[0] };
  // attaque : le joueur le plus avancé, s'il est devant ou près du but
  const rivals = r.players.filter((x) => x.id !== id).sort((a, b) => b.km - a.km);
  for (const x of rivals) {
    if (x.km + 150 < p.km && x.km < r.goal / 2 && km.length) continue;
    const a = hand.find((c) => isHazard(kindOf(c)) && canAttack(x, kindOf(c) as Hazard));
    if (a !== undefined) return { card: a, target: x.id };
  }
  if (p.mud && of("planks") !== undefined && !km.length) return { card: of("planks")! };
  if (km.length) return { card: km[0] };
  if (p.mud && of("planks") !== undefined) return { card: of("planks")! };
  // rien à jouer : jeter la carte la moins utile
  const worth = (c: number) => {
    const k = kindOf(c), twins = hand.filter((x) => kindOf(x) === k).length;
    if (isSafety(k)) return 100;
    if (isKm(k)) return p.km + Number(k) > r.goal || (k === "200" && p.twos >= 2) ? 0 : 20 + Number(k) / 10 - twins;
    if (isHazard(k)) return r.players.some((x) => x.id !== id && !has(x, GUARD[k])) ? 25 - twins * 2 : 0;
    const h = (Object.keys(FIX) as Hazard[]).find((x) => FIX[x] === k)!;
    if (has(p, GUARD[h])) return 0;
    return (k === "dog" ? 40 : 24) - (twins - 1) * 8;
  };
  return { discard: [...hand].sort((a, b) => worth(a) - worth(b))[0] };
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits => {
  if (r.phase !== "riposte") return waitFor(find(r, currentId(r)), untimed(r) ? null : r.actBy);
  const t = find(r, r.attack!.target);
  return waitFor(t && counter(r, t.id) !== null ? t : null, r.phaseEndsAt);
};

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng, now), now)) return true;
  if (r.phase === "riposte") {
    const t = must(r, r.attack!.target);
    if (t.bot && counter(r, t.id) !== null && now >= r.lastActionAt + BOT_DELAY_MS) {
      riposte(r, t.id, now, rng);
      return true;
    }
    if (r.phaseEndsAt === null || now < r.phaseEndsAt) return false;
    nextTurn(r, now, rng);
    return true;
  }
  const p = find(r, currentId(r));
  if (!p || (p.bot ? now < r.lastActionAt + BOT_DELAY_MS : untimed(r) || r.actBy === null || now < r.actBy)) return false;
  if (!p.bot && !p.away) {
    p.away = true;
    say(r, `⏱️ ${p.name} n'a pas joué à temps.`, `⏱️ ${p.name} ran out of time.`);
  }
  const m = botMove(r, p.id);
  if ("discard" in m) discard(r, p.id, m.discard, now, rng);
  else play(r, p.id, m.card, m.target, now, rng);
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

export function createSolo(studentName: string, goal: number, rng: Rng = Math.random) {
  const r = createRoom({ name: `Solo · ${studentName}`, maxPlayers: SOLO_PLAYERS, autoStart: false, goal });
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
  Object.assign(r, { phase: "lobby", order: [], deck: [], trash: [], drawn: null, move: null, attack: null, finisher: null, winners: [], actBy: null, phaseEndsAt: null });
  if (!r.solo) r.players = r.players.filter((p) => !p.bot);
  for (const p of r.players) Object.assign(p, FRESH());
}
/** Retirer un joueur ; en pleine partie, un robot prend sa place et ses cartes. */
export function kick(r: Room, id: string, rng: Rng = Math.random) {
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
  if (r.players.every((x) => x.bot)) backToLobby(r);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const over = r.phase === "end";
  const pts = r.players.map((p) => pointsOf(r, p));
  const mine = !!me && currentId(r) === me.id;
  return {
    id: r.id, name: r.name, maxPlayers: r.maxPlayers, autoStart: r.autoStart, goal: r.goal, fill: r.fill, solo: !!r.solo, speed: speedOf(r.speed),
    phase: r.phase, current: currentId(r), order: r.order, deck: r.deck.length, move: r.move, finisher: r.finisher,
    attack: r.attack ? { by: r.attack.by, target: r.attack.target, hazard: r.attack.hazard } : null,
    players: r.players.map((p, i) => ({
      id: p.id, name: p.name, look: p.look ?? null, bot: !!p.bot, away: !!p.away, wins: p.wins, km: p.km, stop: p.stop, mud: p.mud, safeties: p.safeties, ripostes: p.ripostes,
      cards: p.hand.length, points: pts[i], place: over ? 1 + pts.filter((x) => x > pts[i]).length : null,
      hand: admin ? p.hand : null,
    })),
    phaseEndsAt: r.phaseEndsAt, actBy: untimed(r) ? null : r.actBy,
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(), log: r.log.slice(-15), winners: r.winners,
    me: me
      ? {
          id: me.id, name: me.name, drawn: mine ? r.drawn : null,
          hand: me.hand.map((c) => {
            const k = kindOf(c);
            const targets = isHazard(k) ? r.players.filter((x) => x.id !== me.id && canAttack(x, k)).map((x) => x.id) : [];
            const why = isHazard(k) ? (targets.length ? null : ("noTarget" as const)) : blocked(r, me, k);
            return { c, k, why, targets };
          }),
          riposte: counter(r, me.id) !== null,
        }
      : null,
  };
}
export type RoomView = ReturnType<typeof viewFor>;
