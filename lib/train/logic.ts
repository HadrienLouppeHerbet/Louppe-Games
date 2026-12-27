/**
 * « Le Dernier Wagon » — jeu de programmation sur un train qui raccourcit.
 * Mécaniques inspirées de la fiche fournie ; noms et habillage originaux.
 *
 * Conventions documentées (cas non formalisés par la fiche) :
 *  - Éléments numérotés 0 (locomotive) → queue. Dans chaque zone (wagon × niveau),
 *    la liste des bandits va de l'avant vers l'arrière.
 *  - Entrer dans un wagon en allant vers l'arrière → placé à l'avant de la liste ;
 *    vers l'avant → placé à l'arrière de la liste. Même règle pour un bandit repoussé.
 *  - Changer d'étage : le dos du bandit est côté extérieur → s'il regarde vers l'avant,
 *    il est placé à l'arrière de la liste, sinon à l'avant.
 *  - Avec l'option Cheval, un bandit éjecté est « hors du train » jusqu'à sa prochaine
 *    carte de la manche : Cheval le ramène, sinon il est éliminé (et en fin de manche).
 *  - Si le premier joueur est éliminé, le rôle passe au suivant encore en jeu.
 *  - Plus personne à bord : partie nulle.
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import { untimed, addTime, retryLater, speedOf, stepMs, tickTimer, timerView, type Speed, type StepTimer } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { CHARACTERS } from "./sprites.ts";
import { phraseFor } from "./phrases.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";

export const AVATARS: string[] = CHARACTERS.map((c) => c.id);

export type Card = "move" | "floor" | "turn" | "shoot" | "reflex" | "horse";
export type Phase = "lobby" | "planning" | "resolving" | "roundEnd" | "end";
/** Niveau de la classe : en 4e, le joueur complète une phrase en anglais avant de révéler sa carte. */
export type Level = "2nd" | "4e";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const STEP_MS = 2600;
/** délai entre deux révélations d'un joueur virtuel (laisse l'animation se jouer) */
export const BOT_MS = 3200;
const BOT_NAMES = ["Billy", "Calamity", "Butch", "Dolly", "Jesse", "Belle", "Wyatt", "Annie", "Doc", "Pearl", "Cody", "Rosie", "Hank", "Lou", "Duke", "Daisy", "Clint", "Kitty", "Buck", "Sadie"];
export const ROUND_END_MS = 9000;

export const CARDS: Record<Card, { name: string; en: string; emoji: string; text: string; textEn: string }> = {
  move: { name: "Avancer", en: "Move", emoji: "👣", text: "Avance d'un wagon dans la direction où tu regardes. Attention à ne pas tomber du train !", textEn: "Move one car in the direction you are facing. Careful not to fall off the train!" },
  floor: { name: "Étage", en: "Climb", emoji: "⬆️", text: "Monte sur le toit ou redescends à l'intérieur, sans te retourner.", textEn: "Climb onto the roof or go back inside, without turning around." },
  turn: { name: "Demi-tour", en: "Turn", emoji: "🔄", text: "Retourne-toi : tu regardes dans l'autre sens, sans bouger.", textEn: "Turn around: you now face the other way, without moving." },
  shoot: { name: "Tir", en: "Shoot", emoji: "💥", text: "Touche le premier adversaire debout devant toi au même niveau : il recule d'un wagon et tombe à terre.", textEn: "Hit the first standing opponent in front of you on your level: they are pushed back one car and knocked down." },
  reflex: { name: "Réflexe", en: "Reflex", emoji: "⚡", text: "À terre : tu te relèves et tires aussitôt. Debout : tu te jettes au sol pour esquiver.", textEn: "Knocked down: you get up and shoot at once. Standing: you dive to the floor to dodge." },
  horse: { name: "Cheval", en: "Horse", emoji: "🐎", text: "Tu sautes dans la locomotive, à l'intérieur, tout devant. Te sauve aussi si tu viens d'être éjecté !", textEn: "Jump into the locomotive, inside, at the very front. Also saves you if you were just thrown off!" },
};

export type Player = {
  /** avatar personnalisé de l'élève inscrit (copié en rejoignant la salle) */
  look?: AvatarConfig | null;
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  car: number;
  floor: 0 | 1; // 0 intérieur, 1 toit
  dir: -1 | 1; // -1 vers la locomotive (avant), +1 vers l'arrière
  stunned: boolean;
  /** touché : sens où la balle l'a poussé (-1 vers la locomotive, +1 vers l'arrière) ; null s'il est debout ou s'il s'est jeté au sol tout seul */
  hit?: -1 | 1 | null;
  status: "active" | "ejected" | "eliminated";
  loot: number[];
  plan: Card[] | null;
  wins: number;
  /** personnage choisi (voir lib/train/sprites.ts) */
  avatar?: string;
  /** joueur virtuel (partie de test du formateur) */
  bot?: boolean;
  /** place de gauche à droite dans son wagon, tous étages confondus (plus petit = plus à gauche) */
  slot?: number;
};

export type Step = { playerId: string; pass: number };
/** `step` : index de la carte révélée qui a produit la ligne (déroulé de la manche sur téléphone) */
export type LogEntry = { round: number; text: string; textEn: string; playerId?: string; card?: Card; step?: number };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  ext: { reflex: boolean; horse: boolean };
  level?: Level;
  phase: Phase;
  players: Player[];
  order: string[];
  firstIdx: number;
  round: number;
  /** butin de chaque élément ; index = position (0 = locomotive) */
  cars: number[];
  zones: Record<string, string[]>;
  steps: Step[];
  stepIndex: number;
  nextAt: number | null;
  /** heure de la dernière révélation */
  revealedAt?: number;
  /** index de la dernière étape révélée */
  lastIdx?: number;
  /** niveau 4e : la phrase dite par le dernier joueur */
  lastPhrase?: { playerId: string; text: string } | null;
  /** fin de manche : le wagon détaché, son butin (dévoilé seulement à ce moment) et qui le récupère */
  detached?: { car: number; loot: number; to: string | null; riders?: string[] } | null;
  phaseEndsAt: number | null;
  /** chrono des étapes (programmation, révélation de chaque carte) : rythme et état (voir lib/timer.ts) */
  speed?: Speed;
  timer?: StepTimer | null;
  timerPaused?: boolean;
  log: LogEntry[];
  winners: string[];
  draw: boolean;
  gamesPlayed: number;
  /** carte en cours de résolution (pour noter `step` dans le journal) */
  curStep?: number | null;
  /** partie solo : l'élève contre des joueurs virtuels (hors de la liste des salles, sans chrono, sans points) */
  solo?: boolean;
  createdAt: number;
  updatedAt: number;
};

type Rng = () => number;

export function hand(r: Room): Card[] {
  const h: Card[] = ["move", "floor", "turn", "shoot"];
  if (r.ext.reflex) h.push("reflex");
  if (r.ext.horse) h.push("horse");
  return h;
}

/** Nombre de cartes à programmer : 4 avec les deux cartes bonus, sinon 3. */
export const planSize = (r: Room) => (r.ext.reflex && r.ext.horse ? 4 : 3);

export function createRoom(opts: { name: string; maxPlayers: number; autoStart?: boolean; reflex?: boolean; horse?: boolean; level?: string; speed?: unknown }): Room {
  const name = opts.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(opts.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS))
    throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const now = Date.now();
  return {
    id: randomId(8),
    name,
    maxPlayers,
    autoStart: opts.autoStart ?? true,
    ext: { reflex: !!opts.reflex, horse: !!opts.horse },
    level: opts.level === "4e" ? "4e" : "2nd",
    phase: "lobby",
    players: [],
    order: [],
    firstIdx: 0,
    round: 0,
    cars: [],
    zones: {},
    steps: [],
    stepIndex: 0,
    nextAt: null,
    phaseEndsAt: null,
    speed: speedOf(opts.speed),
    log: [],
    winners: [],
    draw: false,
    gamesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const zk = (car: number, floor: number) => `${car}-${floor}`;
export const aboard = (r: Room) => r.players.filter((p) => p.status === "active");
const inGame = (r: Room) => r.players.filter((p) => p.status !== "eliminated");

/** Ajoute une ligne au journal, en français et en anglais. */
function say(r: Room, [text, textEn]: [string, string], extra: Partial<LogEntry> = {}) {
  r.log.push({ round: r.round, text, textEn, ...(r.curStep != null ? { step: r.curStep } : {}), ...extra });
  if (r.log.length > 200) r.log.splice(0, r.log.length - 200);
}

/* ------------------------------ salon ------------------------------ */

export function join(r: Room, rawName: string, rng: Rng = Math.random) {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) throw new GameError("Ton nom doit contenir au moins 2 caractères.");
  const existing = r.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length >= r.maxPlayers) throw new GameError("Cette salle est complète.");
  const p: Player = {
    id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(),
    car: 0, floor: 0, dir: -1, stunned: false, status: "active", loot: [], plan: null, wins: 0,
  };
  // personnage libre au hasard
  const used = new Set(r.players.map((x) => x.avatar));
  const free = AVATARS.filter((a) => !used.has(a));
  p.avatar = free.length ? free[Math.floor(rng() * free.length)] : AVATARS[r.players.length % AVATARS.length];
  r.players.push(p);
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, rng);
  return p;
}

/** Un joueur choisit son personnage (dans le salon, s'il est libre). */
export function chooseAvatar(r: Room, id: string, avatar: string) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("Ce n'est pas le moment de changer de personnage.");
  if (!AVATARS.includes(avatar)) throw new GameError("Personnage inconnu.");
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (r.players.some((x) => x.id !== id && x.avatar === avatar)) throw new GameError("Ce personnage est déjà pris.");
  p.avatar = avatar;
}

export function leave(r: Room, id: string) {
  if (r.phase !== "lobby") throw new GameError("Tu ne peux pas quitter une partie en cours.");
  r.players = r.players.filter((p) => p.id !== id);
}

/* ---------------------------- mise en place ---------------------------- */

export function startGame(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  const n = r.players.length;
  if (n < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  r.order = shuffle(r.players.map((p) => p.id), rng);
  r.firstIdx = 0;
  // locomotive (0) + N + 1 wagons ; butins mélangés
  r.cars = [0, ...shuffle(Array.from({ length: n + 1 }, (_, i) => (i + 1) * 100), rng)];
  r.zones = {};
  for (let c = 0; c < r.cars.length; c++) {
    r.zones[zk(c, 0)] = [];
    r.zones[zk(c, 1)] = [];
  }
  const forward = Math.ceil(n / 2);
  r.order.forEach((id, i) => {
    const p = find(r, id)!;
    p.car = n - i;
    p.floor = 0;
    p.dir = i < forward ? -1 : 1;
    p.stunned = false;
    p.hit = null;
    p.status = "active";
    p.loot = [];
    p.plan = null;
    r.zones[zk(p.car, 0)].push(p.id);
    p.slot = 0;
  });
  r.round = 1;
  r.log = [];
  r.winners = [];
  r.draw = false;
  r.steps = [];
  r.stepIndex = 0;
  r.nextAt = null;
  r.phaseEndsAt = null;
  r.gamesPlayed += 1;
  r.phase = "planning";
  say(r, [`🚂 Le train démarre ! ${find(r, r.order[0])!.name} est premier joueur.`, `🚂 The train is leaving! ${find(r, r.order[0])!.name} plays first.`]);
}

/** Partie de test : complète la salle avec des joueurs virtuels puis lance la partie. */
export function startWithBots(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (!r.players.some((p) => !p.bot)) throw new GameError("Il faut au moins un vrai joueur dans la salle.");
  const target = Math.max(MIN_PLAYERS, r.maxPlayers);
  const names = BOT_NAMES.filter((n) => !r.players.some((p) => p.name.toLowerCase().startsWith(n.toLowerCase())));
  while (r.players.length < target && names.length) {
    const phase: Phase = r.phase;
    r.phase = "lobby"; // join n'accepte que le salon
    const auto = r.autoStart;
    r.autoStart = false;
    const p = join(r, `${names.shift()} (IA)`, rng);
    r.autoStart = auto;
    r.phase = phase;
    p.bot = true;
  }
  startGame(r, rng);
}

/** Partie solo déjà lancée : l'élève contre `bots` joueurs virtuels (2 à 5). */
export function createSolo(studentName: string, opts: { bots?: unknown; bonus?: unknown }, rng: Rng = Math.random) {
  const bots = Math.max(2, Math.min(5, Math.floor(Number(opts.bots) || 3)));
  const r = createRoom({ name: `Solo · ${studentName}`.slice(0, 40), maxPlayers: bots + 1, autoStart: false, reflex: opts.bonus === true, horse: opts.bonus === true });
  r.solo = true;
  const me = join(r, studentName, rng);
  startWithBots(r, rng);
  return { room: r, me };
}

/** Partie solo terminée : l'élève relance une nouvelle partie contre les mêmes robots. */
export function replaySolo(r: Room, playerId: string, rng: Rng = Math.random) {
  if (!r.solo) throw new GameError("Seul le formateur peut relancer cette partie.");
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  if (!find(r, playerId)) throw new GameError("Tu ne fais pas partie de cette salle.");
  startGame(r, rng);
}

export function backToLobby(r: Room) {
  r.players = r.players.filter((p) => !p.bot);
  r.phase = "lobby";
  r.cars = [];
  r.detached = null;
  r.zones = {};
  r.steps = [];
  r.log = [];
  r.winners = [];
  r.draw = false;
  r.players.forEach((p) => {
    p.status = "active";
    p.plan = null;
    p.loot = [];
    p.stunned = false;
    p.hit = null;
  });
}

/* ---------------------------- programmation ---------------------------- */

export function program(r: Room, playerId: string, plan: Card[], now = Date.now()) {
  if (r.phase !== "planning") throw new GameError("Ce n'est pas le moment de programmer.");
  const p = find(r, playerId);
  if (!p || p.status === "eliminated") throw new GameError("Tu es éliminé·e de cette partie.");
  const h = hand(r);
  const n = planSize(r);
  if (!Array.isArray(plan) || plan.length !== n) throw new GameError(`Choisis exactement ${n} cartes.`);
  if (new Set(plan).size !== n) throw new GameError(`Les ${n} cartes doivent être différentes.`);
  if (!plan.every((c) => h.includes(c))) throw new GameError("Carte invalide.");
  p.plan = [...plan];
  maybeResolve(r, now);
}

/* ------------------------------ joueurs virtuels ------------------------------ */

/** Tous les programmes possibles : `size` cartes différentes de la main, dans un ordre donné. */
function plansOf(cards: Card[], size: number): Card[][] {
  if (size === 0) return [[]];
  return cards.flatMap((c) => plansOf(cards.filter((x) => x !== c), size - 1).map((rest) => [c, ...rest]));
}

/**
 * Programme d'un joueur virtuel : il joue chaque programme possible « dans sa tête » (sans connaître les cartes des autres,
 * qui restent sur place) et garde le meilleur : rester à bord, ne pas finir dans le wagon de queue (il se détache),
 * se rapprocher de la locomotive (le butin va au plus avancé), toucher des adversaires, voire les éjecter.
 * Un peu de hasard pour qu'il ne soit pas prévisible.
 */
export function botPlan(r: Room, p: Player, rng: Rng = Math.random): Card[] {
  let best: { plan: Card[]; v: number } | null = null;
  for (const plan of plansOf(hand(r), planSize(r))) {
    const sim = structuredClone(r);
    sim.phase = "resolving";
    const me = find(sim, p.id)!;
    let hits = 0;
    for (const card of plan) {
      if (me.status === "eliminated") break;
      const before = sim.players.filter((x) => x.id !== me.id && (x.stunned || x.status !== "active")).length;
      applyCard(sim, me, card);
      hits += sim.players.filter((x) => x.id !== me.id && (x.stunned || x.status !== "active")).length - before;
    }
    let v: number;
    if (me.status !== "active") v = -1000;
    else {
      v = -me.car * 10 + hits * 12 - (me.stunned ? 4 : 0);
      if (me.car === lastCar(sim) && lastCar(sim) > 0) v -= 400; // il partirait avec le wagon détaché
    }
    v += rng() * 6;
    if (!best || v > best.v) best = { plan, v };
  }
  return best!.plan;
}

/** Le formateur complète au hasard les programmes manquants. */
export function autoPlan(r: Room, rng: Rng = Math.random, now = Date.now()) {
  if (r.phase !== "planning") throw new GameError("Ce n'est pas la phase de programmation.");
  for (const p of inGame(r)) if (!p.plan) p.plan = shuffle(hand(r), rng).slice(0, planSize(r));
  maybeResolve(r, now);
}

function maybeResolve(r: Room, now: number) {
  if (!inGame(r).every((p) => p.plan)) return;
  const n = r.order.length;
  r.steps = [];
  for (let pass = 0; pass < planSize(r); pass++)
    for (let i = 0; i < n; i++) {
      const id = r.order[(r.firstIdx + i) % n];
      if (find(r, id)?.status !== "eliminated") r.steps.push({ playerId: id, pass });
    }
  r.stepIndex = 0;
  r.phase = "resolving";
  r.nextAt = null;
  r.revealedAt = now;
  r.lastIdx = -1;
  r.lastPhrase = null;
  skipEliminated(r);
  say(r, [`🃏 Manche ${r.round} : chacun révèle sa carte à son tour…`, `🃏 Round ${r.round}: everyone reveals their card in turn…`]);
}

/** Saute les étapes des joueurs éliminés (ils n'ont plus rien à révéler). */
function skipEliminated(r: Room) {
  while (r.stepIndex < r.steps.length && find(r, r.steps[r.stepIndex].playerId)?.status === "eliminated") r.stepIndex++;
}

/** Le joueur dont c'est le tour révèle sa carte (ou le formateur à sa place : playerId null). */
export function reveal(r: Room, playerId: string | null, now = Date.now(), answer?: string) {
  if (r.phase !== "resolving" || r.stepIndex >= r.steps.length) throw new GameError("Il n'y a pas de carte à révéler.");
  const step = r.steps[r.stepIndex];
  if (playerId !== null && step.playerId !== playerId) throw new GameError("Ce n'est pas ton tour de révéler.");
  // niveau 4e : il faut le bon verbe pour révéler (le formateur peut passer outre)
  r.lastPhrase = null;
  const p = find(r, step.playerId);
  const card = p?.plan?.[step.pass];
  if (r.level === "4e" && p && card) {
    const ph = phraseFor(card, p, lastCar(r), 0);
    if (playerId !== null && (answer ?? "").trim().toLowerCase() !== ph.answer) throw new GameError("Ce n'est pas le bon verbe : essaie encore !");
    r.lastPhrase = { playerId: p.id, text: `${ph.before} ${ph.answer} ${ph.after}` };
  }
  r.lastIdx = r.stepIndex;
  doStep(r);
  r.revealedAt = now;
  if (checkWinner(r)) return;
  skipEliminated(r);
  // dernière carte : on laisse l'animation se jouer avant de détacher le wagon
  if (r.stepIndex >= r.steps.length) r.nextAt = now + STEP_MS;
}

/* ------------------------------ déplacements ------------------------------ */

function removeFromZone(r: Room, p: Player) {
  const z = r.zones[zk(p.car, p.floor)];
  if (z) r.zones[zk(p.car, p.floor)] = z.filter((id) => id !== p.id);
}

/** Ordre de gauche à droite des bandits d'un wagon, toit et intérieur confondus. */
export function carOrder(r: Room, car: number) {
  return r.players
    .filter((x) => x.status === "active" && x.car === car)
    .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
}

function placeIn(r: Room, p: Player, car: number, floor: 0 | 1, atFront: boolean) {
  // on entre du côté d'arrivée : à gauche (devant) ou à droite (derrière) de tous ceux déjà dans le wagon, quel que soit l'étage
  const others = carOrder(r, car).filter((x) => x.id !== p.id).map((x) => x.slot ?? 0);
  p.slot = others.length ? (atFront ? Math.min(...others) - 1 : Math.max(...others) + 1) : 0;
  p.car = car;
  p.floor = floor;
  const z = (r.zones[zk(car, floor)] ??= []);
  if (atFront) z.unshift(p.id);
  else z.push(p.id);
}

const lastCar = (r: Room) => r.cars.length - 1;

function eject(r: Room, p: Player) {
  removeFromZone(r, p);
  p.stunned = false;
  if (r.ext.horse && r.phase === "resolving") {
    p.status = "ejected";
    say(r, [`🌵 ${p.name} est éjecté·e du train !`, `🌵 ${p.name} is thrown off the train!`], { playerId: p.id });
  } else {
    p.status = "eliminated";
    say(r, [`🌵 ${p.name} est éjecté·e du train et éliminé·e !`, `🌵 ${p.name} is thrown off the train and eliminated!`], { playerId: p.id });
  }
}

/** Le premier adversaire debout devant `p`, au même niveau. */
export function findTarget(r: Room, p: Player): Player | null {
  const ownZone = r.zones[zk(p.car, p.floor)] ?? [];
  const idx = ownZone.indexOf(p.id);
  const candidates: string[] = [];
  if (p.dir === -1) {
    for (let i = idx - 1; i >= 0; i--) candidates.push(ownZone[i]);
    for (let c = p.car - 1; c >= 0; c--) candidates.push(...[...(r.zones[zk(c, p.floor)] ?? [])].reverse());
  } else {
    for (let i = idx + 1; i < ownZone.length; i++) candidates.push(ownZone[i]);
    for (let c = p.car + 1; c <= lastCar(r); c++) candidates.push(...(r.zones[zk(c, p.floor)] ?? []));
  }
  for (const id of candidates) {
    const t = find(r, id);
    if (t && t.id !== p.id && t.status === "active" && !t.stunned) return t;
  }
  return null;
}

function shoot(r: Room, p: Player) {
  const t = findTarget(r, p);
  if (!t) {
    say(r, [`💥 ${p.name} tire… dans le vide.`, `💥 ${p.name} shoots… and misses everyone.`], { playerId: p.id, card: "shoot" });
    return;
  }
  const dest = t.car + p.dir;
  const off = dest < 0 || dest > lastCar(r);
  say(r, off
    ? [`💥 ${p.name} touche ${t.name} !`, `💥 ${p.name} hits ${t.name}!`]
    : [`💥 ${p.name} touche ${t.name}, qui tombe ${dest === 0 ? "dans la locomotive" : `au wagon ${dest}`} !`, `💥 ${p.name} hits ${t.name}, who falls ${dest === 0 ? "in the locomotive" : `in car ${dest}`}!`], { playerId: p.id, card: "shoot" });
  removeFromZone(r, t);
  t.hit = p.dir;
  if (off) {
    eject(r, t);
    return;
  }
  placeIn(r, t, dest, t.floor, p.dir === 1);
  t.stunned = true;
}

function applyCard(r: Room, p: Player, card: Card) {
  const label = `${CARDS[card].emoji} ${p.name}`;
  if (p.status === "ejected") {
    if (card === "horse" && r.ext.horse) {
      p.status = "active";
      p.hit = null;
      placeIn(r, p, 0, 0, true);
      p.dir = -1;
      say(r, [`🐎 ${p.name} rattrape le train à cheval et saute dans la locomotive !`, `🐎 ${p.name} catches the train on horseback and jumps into the locomotive!`], { playerId: p.id, card });
    } else {
      p.status = "eliminated";
      say(r, [`☠️ ${p.name} n'a pas pu remonter : éliminé·e.`, `☠️ ${p.name} couldn't get back on: eliminated.`], { playerId: p.id, card });
    }
    return;
  }
  if (p.stunned) {
    p.stunned = false;
    p.hit = null;
    if (card === "reflex") {
      say(r, [`⚡ ${p.name} se relève d'un bond…`, `⚡ ${p.name} jumps back up…`], { playerId: p.id, card });
      shoot(r, p);
    } else {
      say(r, [`😵 ${p.name} se relève (sa carte « ${CARDS[card].name} » est perdue).`, `😵 ${p.name} gets back up (the "${CARDS[card].en}" card is lost).`], { playerId: p.id, card });
    }
    return;
  }
  switch (card) {
    case "move": {
      const dest = p.car + p.dir;
      removeFromZone(r, p);
      if (dest < 0 || dest > lastCar(r)) {
        say(r, [`${label} avance… et saute dans le vide !`, `${label} moves… and jumps into the void!`], { playerId: p.id, card });
        eject(r, p);
      } else {
        placeIn(r, p, dest, p.floor, p.dir === 1);
        say(r, [`${label} avance ${dest === 0 ? "dans la locomotive" : `au wagon ${dest}`}.`, `${label} moves ${dest === 0 ? "into the locomotive" : `to car ${dest}`}.`], { playerId: p.id, card });
      }
      break;
    }
    case "floor": {
      removeFromZone(r, p);
      const f = (1 - p.floor) as 0 | 1;
      const slot = p.slot;
      placeIn(r, p, p.car, f, p.dir === 1);
      p.slot = slot; // même wagon : il garde sa place à l'écran (gauche/droite des autres) en montant ou descendant
      say(r, [`${label} ${f === 1 ? "grimpe sur le toit" : "redescend à l'intérieur"}.`, `${label} ${f === 1 ? "climbs onto the roof" : "goes back inside"}.`], { playerId: p.id, card });
      break;
    }
    case "turn":
      p.dir = (p.dir === 1 ? -1 : 1) as -1 | 1;
      say(r, [`${label} fait demi-tour.`, `${label} turns around.`], { playerId: p.id, card });
      break;
    case "shoot":
      shoot(r, p);
      break;
    case "reflex":
      p.stunned = true;
      say(r, [`${label} se jette au sol pour esquiver.`, `${label} dives to the floor to dodge.`], { playerId: p.id, card });
      break;
    case "horse":
      removeFromZone(r, p);
      placeIn(r, p, 0, 0, true);
      p.dir = -1;
      say(r, [`${label} saute à cheval jusqu'à la locomotive.`, `${label} rides a horse to the locomotive.`], { playerId: p.id, card });
      break;
  }
}

/* ------------------------------ résolution ------------------------------ */

/** Un éjecté peut-il encore revenir (prochaine carte = Cheval) ? */
function pendingReturn(r: Room) {
  return r.players.some((p) => {
    if (p.status !== "ejected") return false;
    const next = r.steps.slice(r.stepIndex).find((s) => s.playerId === p.id);
    return !!next && p.plan?.[next.pass] === "horse";
  });
}

function checkWinner(r: Room): boolean {
  const on = aboard(r);
  if (on.length > 1 || pendingReturn(r)) return false;
  for (const p of r.players) if (p.status === "ejected") p.status = "eliminated";
  finish(r, on.map((p) => p.id));
  return true;
}

function finish(r: Room, winners: string[]) {
  r.phase = "end";
  r.nextAt = null;
  r.phaseEndsAt = null;
  r.winners = winners;
  r.draw = winners.length === 0;
  for (const id of winners) find(r, id)!.wins += 1;
  if (r.draw) say(r, ["🏜️ Plus personne à bord… partie nulle !", "🏜️ Nobody left on board… it's a draw!"]);
  else say(r, [`🏆 ${winners.map((id) => find(r, id)!.name).join(" et ")} ${winners.length > 1 ? "gagnent" : "gagne"} la partie !`, `🏆 ${winners.map((id) => find(r, id)!.name).join(" and ")} ${winners.length > 1 ? "win" : "wins"} the game!`]);
}

export function doStep(r: Room) {
  const idx = r.stepIndex++;
  const step = r.steps[idx];
  if (!step) return;
  const p = find(r, step.playerId);
  if (!p || p.status === "eliminated" || !p.plan) return;
  r.curStep = idx;
  try {
    applyCard(r, p, p.plan[step.pass]);
  } finally {
    r.curStep = null;
  }
}

function endRound(r: Room, now: number) {
  for (const p of r.players)
    if (p.status === "ejected") {
      p.status = "eliminated";
      say(r, [`☠️ ${p.name} reste au bord des rails : éliminé·e.`, `☠️ ${p.name} is left by the tracks: eliminated.`], { playerId: p.id });
    }
  // détachement du wagon de queue
  const tail = lastCar(r);
  r.detached = null;
  if (tail > 0) {
    const riders = [0, 1].flatMap((f) => r.zones[zk(tail, f)] ?? []);
    for (const f of [0, 1])
      for (const id of r.zones[zk(tail, f)] ?? []) {
        const p = find(r, id)!;
        p.status = "eliminated";
        say(r, [`🪝 ${p.name} part avec le wagon détaché : éliminé·e.`, `🪝 ${p.name} goes away with the detached car: eliminated.`], { playerId: p.id });
      }
    delete r.zones[zk(tail, 0)];
    delete r.zones[zk(tail, 1)];
    const loot = r.cars.pop()!;
    // butin au survivant le plus à gauche (le plus près de la locomotive) ; dans un même wagon, celui qui est
    // entré par la gauche, quel que soit l'étage
    const best = aboard(r).sort((a, b) => a.car - b.car || (a.slot ?? 0) - (b.slot ?? 0))[0];
    if (best && loot) {
      best.loot.push(loot);
      say(r, [`💰 ${best.name} récupère le butin du wagon (${loot} $).`, `💰 ${best.name} grabs the loot of the car ($${loot}).`], { playerId: best.id });
    } else if (loot) say(r, [`💸 Le butin du wagon (${loot} $) est perdu.`, `💸 The loot of the car ($${loot}) is lost.`]);
    r.detached = { car: tail, loot, to: best && loot ? best.id : null, riders };
    say(r, [`🚃 Le wagon ${tail} est détaché du train.`, `🚃 Car ${tail} is detached from the train.`]);
  }
  if (checkWinner(r)) return;
  if (r.cars.length === 1) {
    // seule la locomotive reste : comparaison des butins
    const on = aboard(r);
    const key = (p: Player) => [p.loot.length, Math.max(0, ...p.loot)];
    const best = on.reduce((a, p) => {
      const [c, m] = key(p);
      return c > a[0] || (c === a[0] && m > a[1]) ? [c, m] : a;
    }, [-1, -1]);
    finish(r, on.filter((p) => key(p)[0] === best[0] && key(p)[1] === best[1]).map((p) => p.id));
    return;
  }
  // rotation du premier joueur
  const n = r.order.length;
  for (let i = 1; i <= n; i++) {
    const idx = (r.firstIdx + i) % n;
    if (find(r, r.order[idx])?.status !== "eliminated") {
      r.firstIdx = idx;
      break;
    }
  }
  r.round += 1;
  r.players.forEach((p) => (p.plan = null));
  r.phase = "roundEnd";
  r.nextAt = null;
  r.phaseEndsAt = now + ROUND_END_MS;
  say(r, [`➡️ Manche ${r.round} : ${find(r, r.order[r.firstIdx])!.name} devient premier joueur.`, `➡️ Round ${r.round}: ${find(r, r.order[r.firstIdx])!.name} plays first.`]);
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits => {
  const until = r.timer?.endsAt ?? null;
  if (r.phase === "planning") return { who: inGame(r).filter((p) => !p.bot && !p.plan).map((p) => [p.id]), until };
  return waitFor(r.phase === "resolving" && r.stepIndex < r.steps.length && r.nextAt === null ? find(r, r.steps[r.stepIndex].playerId) : null, until);
};

/** Avance le temps : révèle les cartes dues, passe à la manche suivante. */
export function advance(r: Room, now = Date.now()): boolean {
  // partie terminée : nouvelle partie 20 s après le bilan, s'il reste assez de joueurs
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x), now)) return true;
  let changed = false;
  let guard = 0;
  while (guard++ < 100) {
    // toutes les cartes révélées : fin de manche une fois la dernière animation jouée
    if (r.phase === "resolving" && r.stepIndex >= r.steps.length && r.nextAt !== null && now >= r.nextAt) {
      endRound(r, r.nextAt);
      changed = true;
      continue;
    }
    // joueurs virtuels : programment tout de suite, révèlent à leur tour après l'animation précédente
    if (r.phase === "planning" && inGame(r).some((p) => p.bot && !p.plan)) {
      for (const p of inGame(r)) if (p.bot && !p.plan) p.plan = botPlan(r, p);
      maybeResolve(r, now);
      changed = true;
      continue;
    }
    if (r.phase === "resolving" && r.stepIndex < r.steps.length && find(r, r.steps[r.stepIndex].playerId)?.bot && now >= (r.revealedAt ?? 0) + BOT_MS) {
      reveal(r, null, now);
      changed = true;
      continue;
    }
    if (r.phase === "roundEnd" && r.phaseEndsAt !== null && now >= r.phaseEndsAt) {
      r.phase = "planning";
      r.phaseEndsAt = null;
      changed = true;
      continue;
    }
    // chrono : programmation trop longue (cartes tirées au hasard) ou révélation trop longue (révélée pour le joueur)
    const tick = tickTimer(r, timerKey(r), timerMs(r), now);
    if (tick.changed) changed = true;
    if (tick.expired) {
      try {
        skipTimedStep(r, now);
      } catch {
        retryLater(r, now);
        break;
      }
      continue;
    }
    break;
  }
  return changed;
}

/* ------------------------------ chrono des étapes ------------------------------ */

/** Durées au rythme « normal » (secondes) : programmer ses cartes, révéler une carte (plus long au niveau 4e : il faut écrire le verbe). */
export const PLAN_SECONDS = 60;
export const REVEAL_SECONDS = 20;
export const REVEAL_SECONDS_4E = 35;

/** Étape chronométrée en cours : programmation (tant qu'un vrai joueur n'a pas programmé), révélation d'un vrai joueur. */
function timerKey(r: Room): string | null {
  if (untimed(r)) return null; // seul contre des robots, ou tempo « sans limite » : chacun prend son temps
  if (r.phase === "planning" && inGame(r).some((p) => !p.bot && !p.plan)) return `${r.round}:plan`;
  if (r.phase === "resolving" && r.stepIndex < r.steps.length && r.nextAt === null && !find(r, r.steps[r.stepIndex].playerId)?.bot)
    return `${r.round}:step:${r.stepIndex}`;
  return null;
}
const timerMs = (r: Room) => stepMs(r.phase === "planning" ? PLAN_SECONDS : r.level === "4e" ? REVEAL_SECONDS_4E : REVEAL_SECONDS, r.speed);

/** Fin du temps (ou l'hôte passe l'étape) : cartes au hasard pour ceux qui n'ont pas programmé, ou carte révélée. */
function skipTimedStep(r: Room, now: number) {
  if (r.phase === "planning") autoPlan(r, Math.random, now);
  else if (r.phase === "resolving") reveal(r, null, now);
  else throw new GameError("Aucune étape à passer.");
}

export function timerSkip(r: Room, now = Date.now()) {
  skipTimedStep(r, now);
}
export function timerPause(r: Room) {
  if (!r.timer) throw new GameError("Aucun chrono en cours.");
  r.timerPaused = true;
  tickTimer(r, timerKey(r), timerMs(r), Date.now());
}
export function timerResume(r: Room) {
  r.timerPaused = false;
  tickTimer(r, timerKey(r), timerMs(r), Date.now());
}
export function timerAdd(r: Room) {
  if (!r.timer) throw new GameError("Aucun chrono en cours.");
  addTime(r);
}

/** Le formateur retire / élimine un joueur. */
export function kick(r: Room, id: string, now = Date.now()) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (r.phase === "lobby" || r.phase === "end") {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    return;
  }
  removeFromZone(r, p);
  p.status = "eliminated";
  say(r, [`🚪 ${p.name} quitte la partie.`, `🚪 ${p.name} leaves the game.`], { playerId: p.id });
  if (checkWinner(r)) return;
  if (r.phase === "planning") maybeResolve(r, now);
  else if (r.phase === "resolving") {
    skipEliminated(r);
    if (r.stepIndex >= r.steps.length && r.nextAt === null) r.nextAt = now + STEP_MS;
  }
}

/* -------------------------------- vues -------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const revealed = r.phase === "resolving" ? r.steps.slice(0, r.stepIndex) : [];
  return {
    id: r.id,
    name: r.name,
    maxPlayers: r.maxPlayers,
    autoStart: r.autoStart,
    solo: !!r.solo,
    ext: r.ext,
    level: r.level ?? "2nd",
    planSize: planSize(r),
    phase: r.phase,
    round: r.round,
    // la valeur des wagons reste secrète (dévoilée quand le wagon se détache)
    cars: r.cars.map((v) => (admin ? v : null)) as (number | null)[],
    detached: r.phase === "roundEnd" || r.phase === "end" ? r.detached ?? null : null,
    zones: r.zones,
    firstPlayer: r.order[r.firstIdx] ?? null,
    order: r.order,
    players: r.players.map((p) => ({
      id: p.id,
      name: p.name,
      look: p.look ?? null,
      car: p.car,
      floor: p.floor,
      dir: p.dir,
      stunned: p.stunned,
      hit: p.hit ?? null,
      status: p.status,
      loot: p.loot,
      wins: p.wins,
      bot: !!p.bot,
      slot: p.slot ?? 0,
      avatar: p.avatar ?? AVATARS[Math.max(0, r.players.indexOf(p)) % AVATARS.length],
      ready: !!p.plan,
      // cartes déjà révélées pendant la résolution (tout pour le formateur) ; son propre programme est dans `me.plan`
      shown: admin ? p.plan : p.plan ? p.plan.map((c, i) => (revealed.some((s) => s.playerId === p.id && s.pass === i) ? c : null)) : null,
    })),
    current: r.phase === "resolving" ? r.steps[r.lastIdx ?? r.stepIndex - 1] ?? null : null,
    /** la prochaine carte à révéler (et qui doit la révéler) */
    turn: r.phase === "resolving" ? r.steps[r.stepIndex] ?? null : null,
    lastPhrase: r.phase === "resolving" ? r.lastPhrase ?? null : null,
    /** ordre des cartes de la manche (qui révèle quelle carte, dans l'ordre) */
    steps: r.phase === "resolving" ? r.steps : [],
    stepIndex: r.stepIndex,
    stepCount: r.steps.length,
    nextAt: r.nextAt,
    phaseEndsAt: r.phaseEndsAt,
    timer: timerView(r),
    timerPaused: !!r.timerPaused,
    speed: speedOf(r.speed),
    /** partie terminée : heure de la nouvelle partie automatique */
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(),
    log: r.log.slice(-40),
    winners: r.winners,
    draw: r.draw,
    hand: hand(r),
    me: me ? { id: me.id, name: me.name, status: me.status, plan: me.plan } : null,
  };
}

/** `screenOn` : l'écran de classe est ouvert (ajouté par la route, voir lib/gameApi.ts) */
export type RoomView = ReturnType<typeof viewFor> & { screenOn?: boolean };
