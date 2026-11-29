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

export type Card = "move" | "floor" | "turn" | "shoot" | "reflex" | "horse";
export type Phase = "lobby" | "planning" | "resolving" | "roundEnd" | "end";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 7;
export const STEP_MS = 2600;
export const ROUND_END_MS = 9000;

export const CARDS: Record<Card, { name: string; emoji: string; text: string }> = {
  move: { name: "Avancer", emoji: "👣", text: "Avance d'un wagon dans la direction où tu regardes. Attention à ne pas tomber du train !" },
  floor: { name: "Étage", emoji: "🪜", text: "Monte sur le toit ou redescends à l'intérieur, sans te retourner." },
  turn: { name: "Demi-tour", emoji: "🔄", text: "Retourne-toi : tu regardes dans l'autre sens, sans bouger." },
  shoot: { name: "Tir", emoji: "💥", text: "Touche le premier adversaire debout devant toi au même niveau : il recule d'un wagon et tombe à terre." },
  reflex: { name: "Réflexe", emoji: "⚡", text: "À terre : tu te relèves et tires aussitôt. Debout : tu te jettes au sol pour esquiver." },
  horse: { name: "Cheval", emoji: "🐎", text: "Tu sautes dans la locomotive, à l'intérieur, tout devant. Te sauve aussi si tu viens d'être éjecté !" },
};

export type Player = {
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  car: number;
  floor: 0 | 1; // 0 intérieur, 1 toit
  dir: -1 | 1; // -1 vers la locomotive (avant), +1 vers l'arrière
  stunned: boolean;
  status: "active" | "ejected" | "eliminated";
  loot: number[];
  plan: Card[] | null;
  wins: number;
};

export type Step = { playerId: string; pass: number };
export type LogEntry = { round: number; text: string; playerId?: string; card?: Card };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  ext: { reflex: boolean; horse: boolean };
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
  phaseEndsAt: number | null;
  log: LogEntry[];
  winners: string[];
  draw: boolean;
  gamesPlayed: number;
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

export function createRoom(opts: { name: string; maxPlayers: number; autoStart?: boolean; reflex?: boolean; horse?: boolean }): Room {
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

function say(r: Room, text: string, extra: Partial<LogEntry> = {}) {
  r.log.push({ round: r.round, text, ...extra });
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
  r.players.push(p);
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, rng);
  return p;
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
    p.status = "active";
    p.loot = [];
    p.plan = null;
    r.zones[zk(p.car, 0)].push(p.id);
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
  say(r, `🚂 Le train démarre ! ${find(r, r.order[0])!.name} est premier joueur.`);
}

export function backToLobby(r: Room) {
  r.phase = "lobby";
  r.cars = [];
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
  });
}

/* ---------------------------- programmation ---------------------------- */

export function program(r: Room, playerId: string, plan: Card[], now = Date.now()) {
  if (r.phase !== "planning") throw new GameError("Ce n'est pas le moment de programmer.");
  const p = find(r, playerId);
  if (!p || p.status === "eliminated") throw new GameError("Tu es éliminé·e de cette partie.");
  const h = hand(r);
  if (!Array.isArray(plan) || plan.length !== 3) throw new GameError("Choisis exactement 3 cartes.");
  if (new Set(plan).size !== 3) throw new GameError("Les 3 cartes doivent être différentes.");
  if (!plan.every((c) => h.includes(c))) throw new GameError("Carte invalide.");
  p.plan = [...plan];
  maybeResolve(r, now);
}

/** Le formateur complète au hasard les programmes manquants. */
export function autoPlan(r: Room, rng: Rng = Math.random, now = Date.now()) {
  if (r.phase !== "planning") throw new GameError("Ce n'est pas la phase de programmation.");
  for (const p of inGame(r)) if (!p.plan) p.plan = shuffle(hand(r), rng).slice(0, 3);
  maybeResolve(r, now);
}

function maybeResolve(r: Room, now: number) {
  if (!inGame(r).every((p) => p.plan)) return;
  const n = r.order.length;
  r.steps = [];
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < n; i++) {
      const id = r.order[(r.firstIdx + i) % n];
      if (find(r, id)?.status !== "eliminated") r.steps.push({ playerId: id, pass });
    }
  r.stepIndex = 0;
  r.phase = "resolving";
  r.nextAt = now + 1200;
  say(r, `🃏 Manche ${r.round} : les cartes sont révélées une à une…`);
}

/* ------------------------------ déplacements ------------------------------ */

function removeFromZone(r: Room, p: Player) {
  const z = r.zones[zk(p.car, p.floor)];
  if (z) r.zones[zk(p.car, p.floor)] = z.filter((id) => id !== p.id);
}

function placeIn(r: Room, p: Player, car: number, floor: 0 | 1, atFront: boolean) {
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
    say(r, `🌵 ${p.name} est éjecté·e du train !`, { playerId: p.id });
  } else {
    p.status = "eliminated";
    say(r, `🌵 ${p.name} est éjecté·e du train et éliminé·e !`, { playerId: p.id });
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
    say(r, `💥 ${p.name} tire… dans le vide.`, { playerId: p.id, card: "shoot" });
    return;
  }
  const dest = t.car + p.dir;
  say(r, `💥 ${p.name} touche ${t.name} !`, { playerId: p.id, card: "shoot" });
  removeFromZone(r, t);
  if (dest < 0 || dest > lastCar(r)) {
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
      placeIn(r, p, 0, 0, true);
      p.dir = -1;
      say(r, `🐎 ${p.name} rattrape le train à cheval et saute dans la locomotive !`, { playerId: p.id, card });
    } else {
      p.status = "eliminated";
      say(r, `☠️ ${p.name} n'a pas pu remonter : éliminé·e.`, { playerId: p.id, card });
    }
    return;
  }
  if (p.stunned) {
    p.stunned = false;
    if (card === "reflex") {
      say(r, `⚡ ${p.name} se relève d'un bond…`, { playerId: p.id, card });
      shoot(r, p);
    } else {
      say(r, `😵 ${p.name} se relève (sa carte « ${CARDS[card].name} » est perdue).`, { playerId: p.id, card });
    }
    return;
  }
  switch (card) {
    case "move": {
      const dest = p.car + p.dir;
      removeFromZone(r, p);
      if (dest < 0 || dest > lastCar(r)) {
        say(r, `${label} avance… et saute dans le vide !`, { playerId: p.id, card });
        eject(r, p);
      } else {
        placeIn(r, p, dest, p.floor, p.dir === 1);
        say(r, `${label} avance ${dest === 0 ? "dans la locomotive" : `au wagon ${dest}`}.`, { playerId: p.id, card });
      }
      break;
    }
    case "floor": {
      removeFromZone(r, p);
      const f = (1 - p.floor) as 0 | 1;
      placeIn(r, p, p.car, f, p.dir === 1);
      say(r, `${label} ${f === 1 ? "grimpe sur le toit" : "redescend à l'intérieur"}.`, { playerId: p.id, card });
      break;
    }
    case "turn":
      p.dir = (p.dir === 1 ? -1 : 1) as -1 | 1;
      say(r, `${label} fait demi-tour.`, { playerId: p.id, card });
      break;
    case "shoot":
      shoot(r, p);
      break;
    case "reflex":
      p.stunned = true;
      say(r, `${label} se jette au sol pour esquiver.`, { playerId: p.id, card });
      break;
    case "horse":
      removeFromZone(r, p);
      placeIn(r, p, 0, 0, true);
      p.dir = -1;
      say(r, `${label} saute à cheval jusqu'à la locomotive.`, { playerId: p.id, card });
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
  if (r.draw) say(r, "🏜️ Plus personne à bord… partie nulle !");
  else say(r, `🏆 ${winners.map((id) => find(r, id)!.name).join(" et ")} ${winners.length > 1 ? "gagnent" : "gagne"} la partie !`);
}

export function doStep(r: Room) {
  const step = r.steps[r.stepIndex++];
  if (!step) return;
  const p = find(r, step.playerId);
  if (!p || p.status === "eliminated" || !p.plan) return;
  applyCard(r, p, p.plan[step.pass]);
}

function endRound(r: Room, now: number) {
  for (const p of r.players)
    if (p.status === "ejected") {
      p.status = "eliminated";
      say(r, `☠️ ${p.name} reste au bord des rails : éliminé·e.`, { playerId: p.id });
    }
  // détachement du wagon de queue
  const tail = lastCar(r);
  if (tail > 0) {
    for (const f of [0, 1])
      for (const id of r.zones[zk(tail, f)] ?? []) {
        const p = find(r, id)!;
        p.status = "eliminated";
        say(r, `🪝 ${p.name} part avec le wagon détaché : éliminé·e.`, { playerId: p.id });
      }
    delete r.zones[zk(tail, 0)];
    delete r.zones[zk(tail, 1)];
    const loot = r.cars.pop()!;
    // butin au survivant le plus proche de l'arrière (toit prioritaire)
    const rank = (p: Player) => {
      const z = r.zones[zk(p.car, p.floor)] ?? [];
      return p.car * 10000 + p.floor * 1000 + z.indexOf(p.id);
    };
    const best = aboard(r).sort((a, b) => rank(b) - rank(a))[0];
    if (best && loot) {
      best.loot.push(loot);
      say(r, `💰 ${best.name} récupère le butin du wagon (${loot} $).`, { playerId: best.id });
    }
    say(r, `🚃 Le wagon ${tail} est détaché du train.`);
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
  say(r, `➡️ Manche ${r.round} : ${find(r, r.order[r.firstIdx])!.name} devient premier joueur.`);
}

/** Avance le temps : révèle les cartes dues, passe à la manche suivante. */
export function advance(r: Room, now = Date.now()): boolean {
  let changed = false;
  let guard = 0;
  while (guard++ < 100) {
    if (r.phase === "resolving" && r.nextAt !== null && now >= r.nextAt) {
      const at = r.nextAt;
      doStep(r);
      changed = true;
      if (checkWinner(r)) break;
      if (r.stepIndex >= r.steps.length) endRound(r, at + STEP_MS);
      else r.nextAt = at + STEP_MS;
      continue;
    }
    if (r.phase === "roundEnd" && r.phaseEndsAt !== null && now >= r.phaseEndsAt) {
      r.phase = "planning";
      r.phaseEndsAt = null;
      changed = true;
      continue;
    }
    break;
  }
  return changed;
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
  say(r, `🚪 ${p.name} quitte la partie.`, { playerId: p.id });
  if (!checkWinner(r) && r.phase === "planning") maybeResolve(r, now);
}

/* -------------------------------- vues -------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const revealed = r.phase === "resolving" ? r.steps.slice(0, r.stepIndex) : [];
  return {
    id: r.id,
    name: r.name,
    maxPlayers: r.maxPlayers,
    autoStart: r.autoStart,
    ext: r.ext,
    phase: r.phase,
    round: r.round,
    cars: r.cars,
    zones: r.zones,
    firstPlayer: r.order[r.firstIdx] ?? null,
    order: r.order,
    players: r.players.map((p) => ({
      id: p.id,
      name: p.name,
      car: p.car,
      floor: p.floor,
      dir: p.dir,
      stunned: p.stunned,
      status: p.status,
      loot: p.loot,
      wins: p.wins,
      ready: !!p.plan,
      // cartes déjà révélées pendant la résolution (ou tout pour le formateur / en fin)
      shown: admin || p.id === me?.id ? p.plan : p.plan ? p.plan.map((c, i) => (revealed.some((s) => s.playerId === p.id && s.pass === i) ? c : null)) : null,
    })),
    current: r.phase === "resolving" ? r.steps[r.stepIndex - 1] ?? null : null,
    stepIndex: r.stepIndex,
    stepCount: r.steps.length,
    nextAt: r.nextAt,
    phaseEndsAt: r.phaseEndsAt,
    serverNow: Date.now(),
    log: r.log.slice(-40),
    winners: r.winners,
    draw: r.draw,
    hand: hand(r),
    me: me ? { id: me.id, name: me.name, status: me.status, plan: me.plan } : null,
  };
}

export type RoomView = ReturnType<typeof viewFor>;
