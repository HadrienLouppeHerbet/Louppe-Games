/**
 * Logique pure du « Loup-Garou » (sans accès réseau, facile à tester).
 *
 * Déroulement :
 *   lobby → (salle pleine + MJ présent, ou lancement manuel) → nuit 1
 *   nuit : voyante → loups → sorcière → (MJ) lever le jour
 *   jour : annonce des morts, vote des joueurs, le MJ valide l'élimination → nuit suivante
 *   chasseur : s'il meurt, le MJ enregistre sa cible avant de continuer
 * Victoire : plus de loups → village ; loups ≥ autres vivants → loups.
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import { restartAt } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";

export type Role = "wolf" | "villager" | "seer" | "witch" | "hunter" | "girl";
export type Phase = "lobby" | "night" | "day" | "hunter" | "end";
export type NightStep = "seer" | "wolves" | "witch" | "done";
export type DeathCause = "wolves" | "poison" | "vote" | "hunter" | "kicked";

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 20;

export const ROLES: Record<Role, { name: string; en: string; emoji: string; team: "wolves" | "village"; text: string; textEn: string }> = {
  wolf: { name: "Loup-Garou", en: "Werewolf", emoji: "🐺", team: "wolves", text: "Chaque nuit, avec les autres loups, tu choisis une victime. Le jour, fais-toi passer pour un villageois !", textEn: "Every night, with the other werewolves, you choose a victim. During the day, pretend to be a villager!" },
  villager: { name: "Villageois", en: "Villager", emoji: "🧑‍🌾", team: "village", text: "Tu n'as pas de pouvoir, mais ton vote compte : démasque les loups-garous !", textEn: "You have no special power, but your vote counts: unmask the werewolves!" },
  seer: { name: "Voyante", en: "Seer", emoji: "🔮", team: "village", text: "Chaque nuit, tu découvres le vrai rôle d'un joueur. Sers-t'en sans te faire repérer.", textEn: "Every night, you discover the true role of one player. Use it without getting caught." },
  witch: { name: "Sorcière", en: "Witch", emoji: "🧪", team: "village", text: "Tu as une potion de vie et une potion de mort, utilisables une seule fois chacune.", textEn: "You have a healing potion and a death potion, each usable only once." },
  hunter: { name: "Chasseur", en: "Hunter", emoji: "🏹", team: "village", text: "Si tu meurs, tu tires une dernière flèche et emportes un joueur avec toi.", textEn: "If you die, you shoot one last arrow and take a player down with you." },
  girl: { name: "Petite fille", en: "Little Girl", emoji: "👧", team: "village", text: "La nuit, tu peux entrouvrir les yeux pour espionner les loups… sans te faire prendre !", textEn: "At night, you may peek to spy on the werewolves… without getting caught!" },
};

export type Player = { id: string; token: string; name: string; alive: boolean; role: Role | null; joinedAt: number; look?: AvatarConfig | null };
export type Gm = { id: string; token: string; name: string };
export type Death = { round: number; playerId: string; role: Role; cause: DeathCause };
export type Vision = { round: number; target: string; role: Role };

export type Config = { wolves: number | null; seer: boolean; witch: boolean; hunter: boolean; girl: boolean };

export type Room = {
  id: string;
  name: string;
  /** salle d'élève : nom de l'élève hôte (voir lib/hosted.ts) */
  host?: string | null;
  /** tchat de la salle (voir lib/chat.ts), maître du jeu compris */
  chat?: import("../chat.ts").ChatMessage[];
  maxPlayers: number;
  autoStart: boolean;
  config: Config;
  presetName?: string | null;
  phase: Phase;
  gm: Gm | null;
  players: Player[];
  round: number;
  nightStep: NightStep;
  night: { victim: string | null; saved: boolean; poisoned: string | null; seerTarget: string | null };
  potions: { heal: boolean; poison: boolean };
  visions: Vision[];
  deaths: Death[];
  /** morts annoncées au dernier lever du jour / vote */
  lastDeaths: string[];
  votes: Record<string, string>;
  hunterPending: string | null;
  /** chasseurs ayant déjà tiré */
  huntersShot: string[];
  afterHunter: "day" | "night";
  winner: "village" | "wolves" | null;
  gamesPlayed: number;
  createdAt: number;
  updatedAt: number;
};

type Rng = () => number;

export function defaultWolves(n: number) {
  return Math.max(1, Math.floor((n + 1) / 4));
}

export function createRoom(opts: { name: string; maxPlayers: number; autoStart?: boolean; config?: Partial<Config>; presetName?: string | null }): Room {
  const name = opts.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(opts.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS))
    throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const c = opts.config ?? {};
  const wolves = c.wolves == null ? null : Math.floor(Number(c.wolves));
  if (wolves !== null && !(wolves >= 1 && wolves <= Math.floor((maxPlayers - 1) / 2)))
    throw new GameError("Nombre de loups invalide pour cette taille de salle.");
  const now = Date.now();
  return {
    id: randomId(8),
    name,
    maxPlayers,
    autoStart: opts.autoStart ?? true,
    config: { wolves, seer: c.seer ?? true, witch: c.witch ?? true, hunter: c.hunter ?? true, girl: c.girl ?? false },
    presetName: opts.presetName ?? null,
    phase: "lobby",
    gm: null,
    players: [],
    round: 0,
    nightStep: "done",
    night: { victim: null, saved: false, poisoned: null, seerTarget: null },
    potions: { heal: true, poison: true },
    visions: [],
    deaths: [],
    lastDeaths: [],
    votes: {},
    hunterPending: null,
    huntersShot: [],
    afterHunter: "day",
    winner: null,
    gamesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
export const alive = (r: Room) => r.players.filter((p) => p.alive);
const aliveWith = (r: Room, role: Role) => r.players.some((p) => p.alive && p.role === role);

/* ------------------------------ rejoindre ------------------------------ */

export type JoinResult = { kind: "gm" | "player"; id: string; token: string } | { kind: "ask" };

/**
 * Un élève rejoint la salle. Tant qu'il n'y a pas de MJ, on lui demande s'il veut l'être
 * (wantGm undefined → réponse « ask »).
 */
export function join(r: Room, rawName: string, wantGm: boolean | undefined, rng: Rng = Math.random): JoinResult {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) throw new GameError("Ton nom doit contenir au moins 2 caractères.");
  const lower = name.toLowerCase();
  // retour d'un élève déjà inscrit
  if (r.gm && r.gm.name.toLowerCase() === lower) return { kind: "gm", id: r.gm.id, token: r.gm.token };
  const existing = r.players.find((p) => p.name.toLowerCase() === lower);
  if (existing) return { kind: "player", id: existing.id, token: existing.token };

  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  const full = r.players.length >= r.maxPlayers;
  if (!r.gm) {
    if (wantGm === undefined) return { kind: "ask" };
    if (wantGm) {
      r.gm = { id: randomId(10, rng), token: randomId(24, rng), name };
      maybeAutoStart(r, rng);
      return { kind: "gm", id: r.gm.id, token: r.gm.token };
    }
  }
  if (full) throw new GameError(r.gm ? "Cette salle est complète." : "Il ne reste que la place du maître du jeu.");
  const p: Player = { id: randomId(10, rng), token: randomId(24, rng), name, alive: true, role: null, joinedAt: Date.now() };
  r.players.push(p);
  maybeAutoStart(r, rng);
  return { kind: "player", id: p.id, token: p.token };
}

function maybeAutoStart(r: Room, rng: Rng) {
  if (r.autoStart && r.gm && r.players.length === r.maxPlayers && r.phase === "lobby") startGame(r, rng);
}

export function leave(r: Room, id: string) {
  if (r.phase !== "lobby") throw new GameError("Tu ne peux pas quitter une partie en cours.");
  if (r.gm?.id === id) r.gm = null;
  else r.players = r.players.filter((p) => p.id !== id);
}

/* ------------------------------ lancement ------------------------------ */

export function composition(n: number, c: Config): Role[] {
  const wolves = Math.min(c.wolves ?? defaultWolves(n), Math.floor((n - 1) / 2));
  const roles: Role[] = Array(wolves).fill("wolf");
  for (const special of ["seer", "witch", "hunter", "girl"] as const) {
    if (c[special] && roles.length < n) roles.push(special);
  }
  while (roles.length < n) roles.push("villager");
  return roles;
}

export function startGame(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (r.players.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs (sans compter le MJ).`);
  const roles = shuffle(composition(r.players.length, r.config), rng);
  r.players.forEach((p, i) => {
    p.alive = true;
    p.role = roles[i];
  });
  r.round = 1;
  r.potions = { heal: true, poison: true };
  r.visions = [];
  r.deaths = [];
  r.lastDeaths = [];
  r.votes = {};
  r.hunterPending = null;
  r.huntersShot = [];
  r.winner = null;
  r.gamesPlayed += 1;
  beginNight(r, true);
}

export function backToLobby(r: Room) {
  r.phase = "lobby";
  r.players.forEach((p) => {
    p.alive = true;
    p.role = null;
  });
  r.round = 0;
  r.nightStep = "done";
  r.visions = [];
  r.deaths = [];
  r.lastDeaths = [];
  r.votes = {};
  r.hunterPending = null;
  r.huntersShot = [];
  r.winner = null;
}

/* -------------------------------- nuit -------------------------------- */

const STEPS: NightStep[] = ["seer", "wolves", "witch", "done"];

function stepActive(r: Room, s: NightStep) {
  if (s === "seer") return aliveWith(r, "seer");
  if (s === "witch") return aliveWith(r, "witch") && (r.potions.heal || r.potions.poison);
  return true;
}

function nextStep(r: Room) {
  let i = STEPS.indexOf(r.nightStep) + 1;
  while (i < STEPS.length - 1 && !stepActive(r, STEPS[i])) i++;
  r.nightStep = STEPS[i];
}

function beginNight(r: Room, first = false) {
  if (!first) r.round += 1;
  r.phase = "night";
  r.night = { victim: null, saved: false, poisoned: null, seerTarget: null };
  r.votes = {};
  r.nightStep = "seer";
  if (!stepActive(r, "seer")) nextStep(r);
}

function requireStep(r: Room, s: NightStep) {
  if (r.phase !== "night" || r.nightStep !== s) throw new GameError("Ce n'est pas le moment de cette action.");
}

function requireAlive(r: Room, id: string | null | undefined) {
  const p = find(r, id);
  if (!p || !p.alive) throw new GameError("Joueur invalide.");
  return p;
}

export function seerLook(r: Room, target: string) {
  requireStep(r, "seer");
  const p = requireAlive(r, target);
  if (p.role === "seer") throw new GameError("La voyante ne peut pas se choisir elle-même.");
  r.night.seerTarget = target;
  r.visions.push({ round: r.round, target, role: p.role! });
  nextStep(r);
}

export function wolvesKill(r: Room, target: string) {
  requireStep(r, "wolves");
  const p = requireAlive(r, target);
  if (p.role === "wolf") throw new GameError("Les loups ne peuvent pas dévorer un loup.");
  r.night.victim = target;
  nextStep(r);
}

export function witchAct(r: Room, save: boolean, poison: string | null) {
  requireStep(r, "witch");
  if (save) {
    if (!r.potions.heal) throw new GameError("La potion de vie a déjà été utilisée.");
    if (!r.night.victim) throw new GameError("Personne à sauver cette nuit.");
    r.night.saved = true;
    r.potions.heal = false;
  }
  if (poison) {
    if (!r.potions.poison) throw new GameError("La potion de mort a déjà été utilisée.");
    requireAlive(r, poison);
    r.night.poisoned = poison;
    r.potions.poison = false;
  }
  nextStep(r);
}

/** Le MJ passe l'étape (personne ne fait rien). */
export function skipStep(r: Room) {
  if (r.phase !== "night" || r.nightStep === "done") throw new GameError("Aucune étape à passer.");
  nextStep(r);
}

function kill(r: Room, id: string, cause: DeathCause) {
  const p = find(r, id);
  if (!p || !p.alive) return;
  p.alive = false;
  r.deaths.push({ round: r.round, playerId: id, role: p.role!, cause });
  r.lastDeaths.push(id);
}

export function checkWinner(r: Room): boolean {
  const wolves = alive(r).filter((p) => p.role === "wolf").length;
  const others = alive(r).length - wolves;
  if (wolves === 0) r.winner = "village";
  else if (wolves >= others) r.winner = "wolves";
  if (r.winner) {
    r.phase = "end";
    r.hunterPending = null;
    return true;
  }
  return false;
}

/** Après des morts : chasseur ? fin de partie ? sinon on continue vers `next`. */
function afterDeaths(r: Room, next: "day" | "night") {
  const hunter = r.lastDeaths.map((id) => find(r, id)).find((p) => p?.role === "hunter" && !r.huntersShot.includes(p.id));
  if (hunter) {
    // Le chasseur tire même si la partie semble finie : son tir peut tout changer.
    r.hunterPending = hunter.id;
    r.afterHunter = next;
    r.phase = "hunter";
    return;
  }
  if (checkWinner(r)) return;
  if (next === "day") {
    r.phase = "day";
    r.votes = {};
  } else beginNight(r);
}

/** Le MJ lève le jour : application des morts de la nuit. */
export function dawn(r: Room) {
  requireStep(r, "done");
  r.lastDeaths = [];
  if (r.night.victim && !r.night.saved) kill(r, r.night.victim, "wolves");
  if (r.night.poisoned) kill(r, r.night.poisoned, "poison");
  afterDeaths(r, "day");
}

/* -------------------------------- jour -------------------------------- */

export function vote(r: Room, voter: string, target: string) {
  if (r.phase !== "day") throw new GameError("Ce n'est pas le moment de voter.");
  const v = find(r, voter);
  if (!v?.alive) throw new GameError("Tu es mort·e, tu ne peux plus voter.");
  requireAlive(r, target);
  if (voter === target) throw new GameError("Tu ne peux pas voter contre toi.");
  r.votes[voter] = target;
}

export function tally(r: Room) {
  const t: Record<string, number> = {};
  for (const target of Object.values(r.votes)) t[target] = (t[target] ?? 0) + 1;
  return t;
}

/** Le MJ valide l'élimination du jour (target null = personne). */
export function lynch(r: Room, target: string | null) {
  if (r.phase !== "day") throw new GameError("Ce n'est pas la phase de vote.");
  r.lastDeaths = [];
  if (target) {
    requireAlive(r, target);
    kill(r, target, "vote");
  }
  afterDeaths(r, "night");
}

export function hunterShoot(r: Room, target: string | null) {
  if (r.phase !== "hunter" || !r.hunterPending) throw new GameError("Le chasseur n'a pas à tirer.");
  const hunter = r.hunterPending;
  if (target === hunter) throw new GameError("Le chasseur ne peut pas se viser.");
  r.huntersShot.push(hunter);
  r.hunterPending = null;
  const before = r.lastDeaths;
  r.lastDeaths = [];
  if (target) {
    requireAlive(r, target);
    kill(r, target, "hunter");
  }
  const shot = r.lastDeaths;
  r.lastDeaths = [...before, ...shot];
  // la cible peut elle-même être… un autre chasseur : on repasse par afterDeaths
  afterDeaths(r, r.afterHunter);
}

/** Le formateur ou le MJ retire un joueur. */
export function kick(r: Room, id: string) {
  const p = find(r, id);
  if (r.gm?.id === id) {
    // en cours de partie, le formateur reprend la main depuis son espace
    r.gm = null;
    return;
  }
  if (!p) throw new GameError("Joueur introuvable.");
  if (r.phase === "lobby" || r.phase === "end") {
    r.players = r.players.filter((x) => x.id !== id);
    return;
  }
  if (!p.alive) return;
  p.alive = false;
  r.deaths.push({ round: r.round, playerId: id, role: p.role!, cause: "kicked" });
  delete r.votes[id];
  for (const [v, t] of Object.entries(r.votes)) if (t === id) delete r.votes[v];
  if (r.night.victim === id) r.night.victim = null;
  if (r.hunterPending === id) r.hunterPending = null;
  if (!checkWinner(r) && r.phase === "night" && r.nightStep !== "done" && !stepActive(r, r.nightStep)) nextStep(r);
}

/* ------------------------------- vues ------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; hasGm: boolean; host?: string | null };

export const summarize = (r: Room): RoomSummary => ({
  id: r.id,
  name: r.name,
  players: r.players.length,
  maxPlayers: r.maxPlayers,
  phase: r.phase,
  hasGm: !!r.gm,
});

/** Vue filtrée : le MJ et le formateur voient tout, un joueur ne voit que ce qu'il doit savoir. */
export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const isGm = !!viewerId && r.gm?.id === viewerId;
  const all = admin || isGm || r.phase === "end";
  const me = find(r, viewerId);
  const myRole = me?.role ?? null;
  const knowsWolves = myRole === "wolf";

  return {
    id: r.id,
    name: r.name,
    /** partie terminée : heure de la nouvelle partie automatique */
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(),
    maxPlayers: r.maxPlayers,
    autoStart: r.autoStart,
    config: r.config,
    presetName: r.presetName ?? null,
    host: r.host ?? null,
    chat: me || isGm || admin ? r.chat ?? [] : null,
    phase: r.phase,
    round: r.round,
    gmName: r.gm?.name ?? null,
    gmId: admin || isGm ? r.gm?.id ?? null : null,
    hasGm: !!r.gm,
    isGm,
    nightStep: all ? r.nightStep : null,
    players: r.players.map((p) => ({
      id: p.id,
      name: p.name,
      look: p.look ?? null,
      alive: p.alive,
      role: all || !p.alive || p.id === me?.id || (knowsWolves && p.role === "wolf") ? p.role : null,
      voted: r.phase === "day" && !!r.votes[p.id],
    })),
    deaths: r.deaths,
    lastDeaths: r.lastDeaths,
    votes: r.phase === "day" || all ? r.votes : {},
    tally: tally(r),
    myVote: me ? r.votes[me.id] ?? null : null,
    me: me ? { id: me.id, name: me.name, alive: me.alive, role: me.role } : null,
    // pouvoirs privés
    visions: all || myRole === "seer" ? r.visions : [],
    witchInfo:
      (all || (myRole === "witch" && me?.alive)) && r.phase === "night" && r.nightStep === "witch"
        ? { victim: r.night.victim, potions: r.potions }
        : null,
    night: all ? r.night : null,
    potions: all || myRole === "witch" ? r.potions : null,
    hunterPending: r.hunterPending,
    winner: r.winner,
    composition: composition(Math.max(r.players.length, MIN_PLAYERS), r.config),
  };
}

export type RoomView = ReturnType<typeof viewFor>;
