/**
 * Rural Empire V2 : chaque équipe aménage une commune rurale (campagne, montagne ou littoral).
 * Le serveur est seul juge : budgets, propositions, votes, placements, événements et scores sont calculés ici.
 *
 * Une année = 8 phases ; chacune a un chrono (lib/timer.ts) qui passe à la suivante à la fin du temps, et l'enseignant
 * peut la passer plus tôt (parties de test : pas de chrono, le joueur passe lui-même) :
 *   1. Événement  2. Habitants  3. Mon idée (propositions privées)  4. Concertation (propositions visibles par l'équipe)
 *   5. Vote → achat (les bâtiments vont dans la réserve)  6. Placement (brouillon partagé, validé par toute l'équipe)
 *   7. Installation (effets de l'événement, conditions des habitants)  8. Bilan (revenus versés)
 *
 * Choix d'implémentation :
 *  - Une idée = 1 à `maxPurchases` bâtiments, ou aucun (« économiser » : on garde l'argent). « Ne rien acheter » est toujours
 *    proposé au vote (coût 0 : il gagne les égalités) ; une voix pour une idée « économiser » compte pour « ne rien acheter ».
 *  - Au placement, un seul élève par commune décide : l'« architecte » de l'année. Le rôle tourne chaque année entre les
 *    élèves de la commune (ordre d'arrivée ; les IA seulement s'il n'y a qu'elles). Les autres voient la carte en direct et
 *    le conseillent. Le serveur refuse les chevauchements ; quand l'architecte valide, les bâtiments sont construits.
 *    S'il quitte la commune, l'élève suivant prend la main. Si l'enseignant passe la phase avant, les bâtiments
 *    restants sont placés au meilleur endroit.
 *  - Les effets de l'événement sur les indicateurs ne durent que l'année (ils comptent pour les habitants, pas pour le score).
 *  - Chaque commune qui remplit les conditions d'un profil accueille « son » exemplaire du profil.
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";
import { addTime, alone, retryLater, speedOf, stepMs, tickTimer, timerView, type Speed, type StepTimer } from "../timer.ts";
import type { Waits } from "../standby.ts";
import {
  BOT, BUILDINGS, buildingsFor, COMMUNES, DEFAULT_ROUNDS, EVENTS, EVENT_IDS, FIRST_YEAR_EVENTS, INDICATORS, MAP_VARIANTS, MAX_PLAYERS, MAX_TEAMS, MIN_PLAYERS, MIN_TEAMS,
  PHASE_INFO, PHASE_SECONDS, PROFILE_HELP_UNTIL, PROFILE_IDS, PROFILES, PROFILES_PER_YEAR, RULES, grantFor, tiersFor, TERRITORIES, TERRITORY_IDS, YEAR_PHASES, phasesFor,
  type BuildingId, type EventId, type Ind, type Phase, type ProfileId, type Territory,
} from "./config.ts";
import {
  activeRules, around, bestSpot, cellsFor, landOf, checkProfile, computeStats, fitsAll, indSum, placeError, preview, profileGap, scoreOf, spots,
  type ActiveRule, type Dir, type Placed, type ProfileCheck, type Stats,
} from "./board.ts";

export { MAX_PLAYERS, MIN_PLAYERS, MAX_TEAMS, MIN_TEAMS };
export type { Phase };

export const PHASE_NAMES: Record<Phase, string> = {
  lobby: "Salle d'attente", end: "Partie terminée",
  ...(Object.fromEntries(YEAR_PHASES.map((p) => [p, PHASE_INFO[p].name])) as Record<(typeof YEAR_PHASES)[number], string>),
};

/** Une idée : les bâtiments à acheter (liste vide = économiser cette année). */
export type Proposal = { id: string; teamId: string; playerId: string; buildings: BuildingId[]; at: number };
export type ReserveItem = { id: string; b: BuildingId };
/** `flip` : façade retournée (bâtiment de 2 parcelles tourné de 180° ou 270°) */
export type Draft = { cells: number[]; by: string; flip?: boolean };

export type Team = {
  id: string;
  name: string;
  color: string;
  symbol: string;
  territory: Territory;
  /** configuration de la carte (0, 1 ou 2) */
  variant: number;
  budget: number;
  population: number;
  /** bâtiments construits (sur la carte) */
  buildings: Placed[];
  /** achetés cette année, pas encore construits */
  reserve: ReserveItem[];
  /** placement en cours : id du bâtiment de la réserve → parcelles choisies */
  drafts: Record<string, Draft>;
  /** « architecte » de l'année : le seul élève qui place les bâtiments (change chaque année) */
  placer?: string | null;
  /** effets de l'événement de l'année sur les indicateurs (remis à zéro chaque année) */
  mods: Partial<Record<Ind, number>>;
  score: number;
};

export type Player = { id: string; token: string; name: string; look?: AvatarConfig | null; teamId: string | null; joinedAt: number; bot?: boolean };

/** Ce qui s'est passé pour une commune pendant une année. */
export type TeamRound = {
  teamId: string;
  /** indicateurs, budget, habitants et score au début de l'année */
  before: { ind: Record<Ind, number>; budget: number; population: number; score: number };
  /** plan retenu (null = rien acheté) et voix */
  winner: string | null;
  votes: number;
  voters: number;
  bought: BuildingId[];
  /** bâtiments placés automatiquement (équipe qui n'avait pas fini) */
  autoPlaced: BuildingId[];
  /** effets de l'événement pour cette commune (texte), et argent gagné ou perdu */
  eventNotes: string[];
  eventMoney: number;
  income: number;
  /** dotation de l'État de l'année (absente dans les anciennes parties) */
  grant?: number;
  /** habitants arrivés (profil, ou null pour l'événement « citadins ») */
  arrivals: { profile: ProfileId | null; people: number }[];
  /** profils qui ne sont pas venus, avec les conditions manquantes */
  missed: { profile: ProfileId; reasons: string[] }[];
  /** bonus et nuisances de placement à la fin de l'année */
  rules: ActiveRule[];
  notes: string[];
  after: { ind: Record<Ind, number>; budget: number; population: number; score: number } | null;
};

export type RoundLog = { round: number; event: EventId; profiles: ProfileId[]; teams: TeamRound[] };
export type LogEntry = { round: number; text: string };
/** teamChoice : les élèves choisissent eux-mêmes leur commune dans la salle d'attente (absent = oui). */
/** oneEach : une commune par joueur (partie « chacun sa commune ») ; speed : rythme du chrono des étapes. */
export type Settings = { teams: number; rounds: number; maxPurchases: number; teamChoice?: boolean; oneEach?: boolean; speed?: Speed };

export type Room = {
  /** version des règles (2 : refonte) */
  v: 2;
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  settings: Settings;
  phase: Phase;
  round: number;
  paused: boolean;
  /** chrono de l'étape en cours (voir lib/timer.ts) */
  timer?: StepTimer | null;
  timerPaused?: boolean;
  seed: number;
  deck: EventId[];
  profileDeck: ProfileId[];
  teams: Team[];
  players: Player[];
  proposals: Proposal[];
  /** vote de chaque joueur : id d'une proposition ou « none » */
  votes: Record<string, string>;
  rounds: RoundLog[];
  /** journal de l'année en cours */
  pending: TeamRound[] | null;
  log: LogEntry[];
  ranking: string[];
  winners: string[];
  gamesPlayed: number;
  /** partie de test : un joueur seul dans sa commune, les autres communes jouées par des IA */
  solo?: boolean;
  historyLogged?: number;
  createdAt: number;
  updatedAt: number;
};

type Rng = () => number;

/** Générateur pseudo-aléatoire déterministe (graine enregistrée dans la salle). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const teamOf = (r: Room, id: string | null | undefined) => r.teams.find((t) => t.id === id);
const members = (r: Room, teamId: string) => r.players.filter((p) => p.teamId === teamId);
const inGame = (r: Room) => r.phase !== "lobby" && r.phase !== "end";

/** Élèves qui peuvent être architecte : les vrais élèves de la commune (les IA seulement s'il n'y a qu'elles), par ordre d'arrivée. */
function placerPool(r: Room, teamId: string) {
  const ms = members(r, teamId).sort((a, b) => a.joinedAt - b.joinedAt);
  const humans = ms.filter((p) => !p.bot);
  return humans.length ? humans : ms;
}

/** L'architecte de l'année d'une commune : celui désigné en début d'année, ou le suivant s'il n'est plus là. */
export function placerOf(r: Room, t: Team): Player | undefined {
  const pool = placerPool(r, t.id);
  if (!pool.length) return undefined;
  const cur = pool.find((p) => p.id === t.placer);
  if (cur) return cur;
  // chacun son tour : l'année 1 le premier arrivé, l'année 2 le suivant…
  return pool[(Math.max(1, r.round) - 1) % pool.length];
}

function say(r: Room, text: string) {
  r.log.push({ round: r.round, text });
  if (r.log.length > 200) r.log.splice(0, r.log.length - 200);
}

function freshTeam(i: number, name?: string, territory?: Territory, variant?: number): Team {
  const c = COMMUNES[i % COMMUNES.length];
  const land = territory ?? TERRITORY_IDS[i % TERRITORY_IDS.length];
  const t: Team = {
    id: `t${i + 1}`, name: name ?? c.name, color: c.color, symbol: c.symbol, territory: land, variant: variant ?? Math.floor(i / TERRITORY_IDS.length) % MAP_VARIANTS,
    budget: RULES.startBudget, population: RULES.startPopulation, buildings: [], reserve: [], drafts: {}, placer: null, mods: {}, score: 0,
  };
  t.score = scoreOf(t);
  return t;
}

export const statsOf = (t: Team, withMods = true): Stats => computeStats(t, withMods ? t.mods : {});

/* ------------------------------ création / salon ------------------------------ */

const int = (v: unknown, def: number, min: number, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
export const MIN_ROUNDS = 4;
export const MAX_ROUNDS = 12;
export const ROUND_OPTIONS = Array.from({ length: MAX_ROUNDS - MIN_ROUNDS + 1 }, (_, i) => MIN_ROUNDS + i);

/**
 * Durée d'une partie en minutes : chaque phase dure tout son chrono (elle ne s'arrête pas quand tout le monde a fini,
 * seul l'hôte ou le formateur peut la passer). Rythme normal : ~9 min par année, ~75 min pour 8 ans.
 */
export const gameMinutes = (rounds: number, speed?: Speed, oneEach?: boolean) =>
  Math.round((rounds * phasesFor(oneEach).reduce((s, p) => s + stepMs(PHASE_SECONDS[p], speed), 0)) / 60_000);

export function lobbyRules(r: Room, b: { rounds?: unknown; maxPurchases?: unknown }) {
  if (r.phase !== "lobby") throw new GameError("La partie a déjà commencé.");
  setSettings(r, { rounds: b.rounds, maxPurchases: b.maxPurchases });
}

export function createRoom(opts: { name: string; maxPlayers: number; autoStart?: boolean; teams?: unknown; rounds?: unknown; maxPurchases?: unknown; speed?: unknown }): Room {
  const name = opts.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(opts.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS)) throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const teams = int(opts.teams, 3, MIN_TEAMS, MAX_TEAMS);
  const now = Date.now();
  return {
    v: 2,
    id: randomId(8),
    name,
    maxPlayers,
    autoStart: opts.autoStart ?? false,
    settings: { teams, rounds: int(opts.rounds, DEFAULT_ROUNDS, MIN_ROUNDS, MAX_ROUNDS), maxPurchases: int(opts.maxPurchases, RULES.maxPurchases, 1, 3), speed: opts.speed === "libre" ? "normal" : speedOf(opts.speed) },
    phase: "lobby",
    round: 0,
    paused: false,
    seed: 0,
    deck: [],
    profileDeck: [],
    teams: Array.from({ length: teams }, (_, i) => freshTeam(i)),
    players: [],
    proposals: [],
    votes: {},
    rounds: [],
    pending: null,
    log: [],
    ranking: [],
    winners: [],
    gamesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** L'équipe qui a le moins de membres (la première en cas d'égalité). */
const smallestTeam = (r: Room) => [...r.teams].sort((a, b) => members(r, a.id).length - members(r, b.id).length)[0];

export function join(r: Room, rawName: string, rng: Rng = Math.random) {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) throw new GameError("Ton nom doit contenir au moins 2 caractères.");
  const existing = r.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length >= r.maxPlayers) throw new GameError("Cette salle est complète.");
  const p: Player = { id: randomId(10, rng), token: randomId(24, rng), name, teamId: smallestTeam(r).id, joinedAt: Date.now() };
  r.players.push(p);
  syncOneEach(r);
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, rng);
  return p;
}

/** Les élèves peuvent-ils choisir leur commune ? */
export const teamChoiceOpen = (r: Room) => r.phase === "lobby" && !r.solo && !r.settings.oneEach && r.settings.teamChoice !== false;
/** Taille maximale d'une commune quand les élèves choisissent : une personne de plus qu'une répartition égale. */
export const teamCap = (r: Room) => Math.ceil(r.players.length / r.teams.length) + 1;

/** Un élève choisit sa commune (salle d'attente, si l'enseignant le permet). */
export function pickTeam(r: Room, playerId: string, teamId: string) {
  const p = find(r, playerId);
  if (!p) throw new GameError("Joueur introuvable.");
  if (!teamChoiceOpen(r)) throw new GameError(r.phase === "lobby" ? "C'est l'enseignant qui compose les équipes." : "Les équipes ne changent plus pendant la partie.");
  if (!teamOf(r, teamId)) throw new GameError("Équipe introuvable.");
  if (p.teamId === teamId) return;
  if (members(r, teamId).length >= teamCap(r)) throw new GameError("Cette commune est complète : choisis-en une autre.");
  p.teamId = teamId;
}

export function leave(r: Room, id: string) {
  if (inGame(r)) throw new GameError("Tu ne peux pas quitter une partie en cours.");
  r.players = r.players.filter((p) => p.id !== id);
  syncOneEach(r);
}

/** Répartition automatique et équilibrée des élèves (ordre mélangé). */
export function autoTeams(r: Room, rng: Rng = Math.random) {
  if (inGame(r)) throw new GameError("Les équipes ne peuvent pas changer pendant la partie.");
  shuffle(r.players, rng).forEach((p, i) => (p.teamId = r.teams[i % r.teams.length].id));
}

/** L'enseignant change un élève de commune, y compris pendant la partie (absent, équipe déséquilibrée…). */
export function moveToTeam(r: Room, playerId: string, teamId: string) {
  const p = find(r, playerId);
  if (!p) throw new GameError("Joueur introuvable.");
  const t = teamOf(r, teamId);
  if (!t) throw new GameError("Équipe introuvable.");
  if (p.teamId === teamId) return;
  if (inGame(r)) {
    const from = p.teamId;
    if (from && members(r, from).length <= 1) throw new GameError("Une commune ne peut pas rester sans élève pendant la partie.");
    forgetPlayer(r, p.id);
    p.teamId = teamId;
    if (from) refreshPlacer(r, from);
    say(r, `🔁 ${p.name} rejoint ${t.symbol} ${t.name}.`);
    return;
  }
  p.teamId = teamId;
}

/**
 * Nombre de communes : 2, 3… jusqu'à une de moins que le nombre de joueurs, puis une commune par joueur
 * (ex. 22 élèves : de 2 à 21 communes partagées, puis 22 communes). Renvoie le plus grand nombre de communes partagées.
 */
export const maxSharedTeams = (r: Room) => Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, r.players.filter((p) => !p.bot).length - 1));

/** Configuration de carte la moins utilisée par les autres communes de ce territoire. */
function freeVariant(r: Room, t: Team, land: Territory) {
  const used = (v: number) => r.teams.filter((o) => o !== t && o.territory === land && o.variant === v).length;
  return [...Array(MAP_VARIANTS).keys()].sort((a, b) => used(a) - used(b) || a - b)[0];
}

/** Nouvelle commune : première place libre (nom, couleur et symbole qui ne sont pas déjà pris). */
function newTeam(r: Room) {
  let i = 0;
  while (r.teams.some((t) => t.id === `t${i + 1}` || t.symbol === COMMUNES[i % COMMUNES.length].symbol)) i++;
  const t = freshTeam(i);
  t.variant = freeVariant(r, t, t.territory);
  t.score = scoreOf(t);
  r.teams.push(t);
  r.settings.teams = r.teams.length;
  return t;
}

/** Une commune par joueur : autant de communes que de joueurs (au moins 2), chacun la sienne. */
function syncOneEach(r: Room) {
  if (!r.settings.oneEach || r.phase !== "lobby") return;
  const target = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, r.players.length));
  const taken = new Set<string>();
  const homeless: Player[] = [];
  for (const p of r.players) {
    if (p.teamId && teamOf(r, p.teamId) && !taken.has(p.teamId)) taken.add(p.teamId);
    else homeless.push(p);
  }
  for (const t of [...r.teams].reverse()) if (r.teams.length > target && !taken.has(t.id)) r.teams = r.teams.filter((x) => x !== t);
  while (r.teams.length < target) newTeam(r);
  for (const p of homeless) {
    const free = r.teams.find((t) => !taken.has(t.id));
    if (!free) break;
    p.teamId = free.id;
    taken.add(free.id);
  }
  r.settings.teams = r.teams.length;
}

/** L'enseignant (ou l'hôte) ajoute une commune, avant la partie : arrivé au nombre de joueurs, une commune par joueur. */
export function addTeam(r: Room) {
  if (inGame(r)) throw new GameError("Les communes se modifient avant la partie.");
  if (r.settings.oneEach) throw new GameError("Il y a déjà une commune par joueur.");
  if (r.teams.length + 1 > maxSharedTeams(r)) {
    r.settings.oneEach = true;
    syncOneEach(r);
    return null;
  }
  return newTeam(r);
}

/** L'enseignant retire une commune (avant la partie) : ses élèves vont dans les communes les moins nombreuses. */
export function removeTeam(r: Room, teamId: string) {
  if (inGame(r)) throw new GameError("Les communes se modifient avant la partie.");
  if (r.settings.oneEach) {
    // retour aux communes partagées : une commune de moins que de joueurs
    r.settings.oneEach = false;
    const target = Math.max(MIN_TEAMS, Math.min(maxSharedTeams(r), r.teams.length - 1));
    while (r.teams.length > target) {
      const t = [...r.teams].sort((a, b) => members(r, a.id).length - members(r, b.id).length)[0];
      r.teams = r.teams.filter((x) => x !== t);
      for (const p of r.players) if (p.teamId === t.id) p.teamId = smallestTeam(r).id;
    }
    r.settings.teams = r.teams.length;
    return;
  }
  if (!teamOf(r, teamId)) throw new GameError("Équipe introuvable.");
  if (r.teams.length <= MIN_TEAMS) throw new GameError(`Il faut au moins ${MIN_TEAMS} communes.`);
  r.teams = r.teams.filter((t) => t.id !== teamId);
  r.settings.teams = r.teams.length;
  for (const p of r.players) if (p.teamId === teamId) p.teamId = smallestTeam(r).id;
}

export function renameTeam(r: Room, teamId: string, raw: string) {
  const t = teamOf(r, teamId);
  if (!t) throw new GameError("Équipe introuvable.");
  const name = raw.replace(/\s+/g, " ").trim().slice(0, 30);
  if (name.length < 2) throw new GameError("Le nom de la commune doit contenir au moins 2 caractères.");
  t.name = name;
}

/** Un élève de la commune (ou l'enseignant, `playerId` null) choisit le territoire, avant la partie. */
export function chooseTerritory(r: Room, playerId: string | null, teamId: string, land: string) {
  if (inGame(r)) throw new GameError("Le territoire se choisit avant la partie.");
  if (!TERRITORY_IDS.includes(land as Territory)) throw new GameError("Territoire inconnu.");
  const t = teamOf(r, teamId);
  if (!t) throw new GameError("Équipe introuvable.");
  if (playerId !== null && find(r, playerId)?.teamId !== teamId) throw new GameError("Tu ne peux choisir que le territoire de ta commune.");
  if (t.territory !== land) {
    t.territory = land as Territory;
    t.variant = freeVariant(r, t, t.territory);
  }
  t.score = scoreOf(t);
}

/** L'enseignant choisit la configuration de carte d'une commune (avant la partie). */
export function setMapVariant(r: Room, teamId: string, variant: unknown) {
  if (inGame(r)) throw new GameError("La carte se choisit avant la partie.");
  const t = teamOf(r, teamId);
  if (!t) throw new GameError("Équipe introuvable.");
  const v = Math.floor(Number(variant));
  if (!(v >= 0 && v < MAP_VARIANTS)) throw new GameError("Carte inconnue.");
  t.variant = v;
  t.score = scoreOf(t);
}

/** L'enseignant répartit les territoires : un de chaque, dans l'ordre, pour comparer en fin de partie. */
export function spreadTerritories(r: Room) {
  if (inGame(r)) throw new GameError("Le territoire se choisit avant la partie.");
  r.teams.forEach((t, i) => chooseTerritory(r, null, t.id, TERRITORY_IDS[i % TERRITORY_IDS.length]));
}

/** Paramètres modifiables (nombre d'années pendant la partie, achats par an et choix des équipes avant). */
export function setSettings(r: Room, b: { rounds?: unknown; maxPurchases?: unknown; teamChoice?: unknown }) {
  if (b.rounds !== undefined) r.settings.rounds = int(b.rounds, r.settings.rounds, Math.max(MIN_ROUNDS, r.round), MAX_ROUNDS);
  if (b.maxPurchases !== undefined) r.settings.maxPurchases = int(b.maxPurchases, r.settings.maxPurchases, 1, 3);
  if (b.teamChoice !== undefined) r.settings.teamChoice = b.teamChoice === true;
}

/* ------------------------------ partie ------------------------------ */

export function startGame(r: Room, rng: Rng = Math.random) {
  if (inGame(r)) throw new GameError("La partie est déjà en cours.");
  syncOneEach(r);
  if (r.players.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  if (r.players.length < r.teams.length) throw new GameError("Il faut au moins un élève par commune.");
  for (const p of r.players) if (!teamOf(r, p.teamId)) p.teamId = smallestTeam(r).id;
  // communes vides : un élève (le dernier arrivé) d'une des communes les plus nombreuses, les autres choix sont gardés
  for (const t of r.teams)
    if (!members(r, t.id).length) {
      const big = [...r.teams].sort((a, b) => members(r, b.id).length - members(r, a.id).length)[0];
      const p = members(r, big.id).reduce((last, x) => (x.joinedAt >= last.joinedAt ? x : last));
      p.teamId = t.id;
    }
  resetTeams(r);
  r.seed = Math.floor(rng() * 2 ** 31);
  const deckRng = seeded(r.seed);
  // événements : en priorité ceux qui concernent les territoires en jeu
  const lands = new Set(r.teams.map((t) => t.territory));
  const usable = EVENT_IDS.filter((e) => !EVENTS[e].land || lands.has(EVENTS[e].land!));
  // 1re année : toujours l'un des événements « formation et animaux » (FIRST_YEAR_EVENTS) ; les autres peuvent revenir plus tard
  const first = FIRST_YEAR_EVENTS[Math.floor(deckRng() * FIRST_YEAR_EVENTS.length)];
  r.deck = [first, ...shuffle(usable.filter((e) => e !== first), deckRng)].slice(0, MAX_ROUNDS);
  r.profileDeck = buildProfileDeck(deckRng);
  r.rounds = [];
  r.pending = null;
  r.log = [];
  r.ranking = [];
  r.winners = [];
  r.paused = false;
  r.round = 0;
  r.gamesPlayed += 1;
  say(r, `🚜 La partie commence : ${r.teams.length} communes, ${r.settings.rounds} années.`);
  nextRound(r);
}

/** Chaque commune repart de zéro (budget, bâtiments, score) en gardant son nom, son territoire et sa carte. */
const resetTeams = (r: Room) => {
  r.teams = r.teams.map((t, i) => ({ ...freshTeam(i, t.name, t.territory, t.variant), id: t.id, color: t.color, symbol: t.symbol }));
};

const BOT_NAMES = ["Martin (IA)", "Léa (IA)", "Hugo (IA)", "Chloé (IA)", "Nathan (IA)", "Manon (IA)", "Louis (IA)", "Jade (IA)", "Gabin (IA)", "Inès (IA)", "Tom (IA)", "Lina (IA)"];

/** Complète les communes données jusqu'à 2 membres avec des joueurs virtuels. */
function addBots(r: Room, teams: Team[], now = Date.now()) {
  const names = BOT_NAMES.filter((n) => !r.players.some((p) => p.name === n));
  const size = r.settings.oneEach ? 1 : 2;
  for (const t of teams)
    while (members(r, t.id).length < size && names.length)
      r.players.push({ id: randomId(10), token: randomId(24), name: names.shift()!, teamId: t.id, joinedAt: now, bot: true });
}

/** Partie de test en classe : chaque commune reçoit au moins deux joueurs (IA si besoin), puis la partie démarre. */
export function startWithBots(r: Room, rng: Rng = Math.random) {
  if (inGame(r)) throw new GameError("La partie est déjà en cours.");
  if (!r.players.some((p) => !p.bot)) throw new GameError("Il faut au moins un vrai joueur dans la salle.");
  addBots(r, r.teams);
  startGame(r, rng);
}

/** Partie de test déjà lancée : le joueur est seul dans sa commune, chaque autre commune est jouée par 2 IA. */
export function createSolo(playerName: string, opts: { teams?: unknown; rounds?: unknown; territory?: unknown }, rng: Rng = Math.random) {
  const r = createRoom({ name: `Test · ${playerName}`.slice(0, 40), maxPlayers: MAX_PLAYERS, teams: opts.teams ?? 3, rounds: opts.rounds });
  r.solo = true;
  const me = join(r, playerName, rng);
  me.teamId = r.teams[0].id;
  const mine = TERRITORY_IDS.includes(opts.territory as Territory) ? (opts.territory as Territory) : "campagne";
  // les autres territoires d'abord, pour comparer les trois
  const others = [...TERRITORY_IDS.filter((l) => l !== mine), mine];
  r.teams.forEach((t, i) => {
    t.territory = i === 0 ? mine : others[(i - 1) % others.length];
    t.variant = Math.floor(rng() * MAP_VARIANTS);
  });
  addBots(r, r.teams.slice(1));
  startGame(r, rng);
  return { room: r, me };
}

const soloPlayer = (r: Room, playerId: string) => {
  if (!r.solo) throw new GameError("Seul l'enseignant peut faire ça dans cette salle.");
  const p = find(r, playerId);
  if (!p || p.bot) throw new GameError("Tu ne fais pas partie de cette salle.");
  return p;
};

/** Partie de test : le joueur passe lui-même à la phase suivante. */
export function soloNext(r: Room, playerId: string) {
  // un élève seul avec des robots avance aussi à son rythme
  if (!(inGame(r) && alone(r) && find(r, playerId))) soloPlayer(r, playerId);
  nextPhase(r);
}

export function soloReplay(r: Room, playerId: string, rng: Rng = Math.random) {
  soloPlayer(r, playerId);
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  startGame(r, rng);
}

export function backToLobby(r: Room) {
  r.players = r.players.filter((p) => !p.bot);
  r.phase = "lobby";
  r.round = 0;
  r.paused = false;
  r.proposals = [];
  r.votes = {};
  r.rounds = [];
  r.pending = null;
  r.log = [];
  r.ranking = [];
  r.winners = [];
  resetTeams(r);
}

/** Profils de l'année (niveau d'exigence de cette année, voir `tiersFor`). */
const profilesForYear = (round: number) => PROFILE_IDS.filter((p) => tiersFor(round).includes(PROFILES[p].tier));

/**
 * Pioche des habitants : PROFILES_PER_YEAR profils différents par année, pris dans le niveau de l'année,
 * en faisant tourner chaque niveau pour éviter les répétitions d'une année sur l'autre.
 */
function buildProfileDeck(rng: Rng): ProfileId[] {
  const deck: ProfileId[] = [];
  const bags = new Map<string, ProfileId[]>();
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const pool = profilesForYear(round);
    const key = tiersFor(round).join(",");
    const year: ProfileId[] = [];
    while (year.length < PROFILES_PER_YEAR) {
      let bag = bags.get(key) ?? [];
      if (!bag.length) bag = shuffle(pool, rng);
      const i = bag.findIndex((p) => !year.includes(p));
      if (i < 0) { bags.set(key, []); continue; }
      year.push(bag.splice(i, 1)[0]);
      bags.set(key, bag);
    }
    deck.push(...year);
  }
  return deck;
}

export const currentEvent = (r: Room): EventId | null => (r.round >= 1 ? r.deck[r.round - 1] ?? null : null);
export const currentProfiles = (r: Room): ProfileId[] =>
  r.round >= 1 ? r.profileDeck.slice((r.round - 1) * PROFILES_PER_YEAR, r.round * PROFILES_PER_YEAR) : [];

/* ------------------------------ habitants accessibles ------------------------------ */

/**
 * Ce que pourrait devenir la commune à la fin de l'année : sans rien acheter, ou avec chaque achat possible
 * (1 à `maxPurchases` bâtiments disponibles, posés au meilleur endroit), SANS tenir compte du budget.
 * Effets de l'événement de l'année et arrivées qu'il provoque compris.
 */
function yearOutcomes(r: Room, t: Team) {
  const ev = currentEvent(r);
  const E = ev ? EVENTS[ev] : null;
  const outcome = (buildings: Placed[]) => {
    const tb = { ...t, buildings };
    const hit = !!ev && concerned(tb, ev);
    let population = t.population;
    if (hit && E!.people) population += Math.max(0, Math.min(E!.people, computeStats(tb).capacity - population));
    const after = { ...tb, population };
    return { team: after, stats: computeStats(after, hit && E!.ind ? E!.ind : {}) };
  };
  const out = [outcome(t.buildings)];
  const cands = available(t.territory, r.round).filter((b) => !(BUILDINGS[b].unique && owned(t, b)));
  const singles: { b: BuildingId; placed: Placed }[] = [];
  for (const b of cands) {
    const spot = bestSpot(t, b);
    if (!spot) continue;
    const placed = { id: "?r1", b, cells: spot.cells };
    singles.push({ b, placed });
    out.push(outcome([...t.buildings, placed]));
  }
  if (r.settings.maxPurchases >= 2)
    for (let i = 0; i < singles.length; i++)
      for (let j = i; j < singles.length; j++) {
        const a = singles[i], b = singles[j];
        if (i === j && BUILDINGS[a.b].unique) continue;
        const with1 = [...t.buildings, a.placed];
        // le 2e à sa meilleure place si elle est libre, sinon à la meilleure place restante
        const cells = placeError(t, b.b, b.placed.cells, with1) ? bestSpot(t, b.b, with1)?.cells : b.placed.cells;
        if (cells) out.push(outcome([...with1, { id: "?r2", b: b.b, cells }]));
      }
  return out;
}

/** Habitants que la commune peut accueillir cette année si elle a l'argent qu'il faut. */
export function reachableProfiles(r: Room, t: Team, among: readonly ProfileId[] = PROFILE_IDS): Set<ProfileId> {
  const outs = yearOutcomes(r, t);
  return new Set(among.filter((p) => outs.some((o) => checkProfile(p, o.team, o.stats).ok)));
}

/**
 * Début d'année : chaque commune doit pouvoir accueillir au moins un des habitants présentés (si l'argent le permet).
 * Sinon, on échange un habitant de l'année contre un profil accessible (pris plus loin dans la pioche quand c'est possible),
 * en gardant ceux dont une autre commune a besoin.
 */
export function ensureReachableProfiles(r: Room) {
  // après les premières années, plus d'aide : c'est aux communes d'avoir préparé l'arrivée des habitants exigeants
  if (r.round < 1 || r.round > PROFILE_HELP_UNTIL) return;
  const start = (r.round - 1) * PROFILES_PER_YEAR;
  const reach = new Map(r.teams.map((t) => [t.id, reachableProfiles(r, t)]));
  for (let guard = 0; guard < PROFILES_PER_YEAR; guard++) {
    const year = currentProfiles(r);
    const lacking = r.teams.filter((t) => reach.get(t.id)!.size > 0 && !year.some((p) => reach.get(t.id)!.has(p)));
    if (!lacking.length) return;
    // profil qui sert au plus grand nombre de communes en manque (puis au plus de communes en tout)
    const score = (p: ProfileId, list: Team[]) => list.filter((t) => reach.get(t.id)!.has(p)).length;
    const pick = profilesForYear(r.round).filter((p) => !year.includes(p) && score(p, lacking) > 0)
      .sort((a, b) => score(b, lacking) - score(a, lacking) || score(b, r.teams) - score(a, r.teams))[0];
    if (!pick) return;
    // place remplacée : le profil dont le moins de communes dépendent (seul profil accessible pour elles)
    const needed = (p: ProfileId) => r.teams.filter((t) => { const s = reach.get(t.id)!; return s.has(p) && year.filter((q) => s.has(q)).length === 1; }).length;
    const slot = year.map((p, i) => ({ i, n: needed(p), all: score(p, r.teams) })).sort((a, b) => a.n - b.n || a.all - b.all)[0].i;
    const old = r.profileDeck[start + slot];
    const later = r.profileDeck.indexOf(pick, start + PROFILES_PER_YEAR);
    if (later >= 0) r.profileDeck[later] = old;
    r.profileDeck[start + slot] = pick;
  }
}

function snapshot(t: Team) {
  return { ind: statsOf(t, false).ind, budget: t.budget, population: t.population, score: t.score };
}

function nextRound(r: Room) {
  r.round += 1;
  r.proposals = [];
  r.votes = {};
  for (const t of r.teams) {
    t.mods = {};
    t.reserve = [];
    t.drafts = {};
    t.placer = null;
    t.placer = placerOf(r, t)?.id ?? null;
  }
  r.pending = r.teams.map((t) => ({
    teamId: t.id, before: snapshot(t), winner: null, votes: 0, voters: 0, bought: [], autoPlaced: [], eventNotes: [], eventMoney: 0,
    income: 0, grant: 0, arrivals: [], missed: [], rules: [], notes: [], after: null,
  }));
  const ev = EVENTS[currentEvent(r)!];
  say(r, `📅 Année ${r.round} : ${ev.emoji} ${ev.name}.`);
  r.phase = "event";
  ensureReachableProfiles(r);
}

const pendingOf = (r: Room, teamId: string) => r.pending!.find((x) => x.teamId === teamId)!;

/** Phase suivante : l'enseignant, le joueur d'une partie de test, ou le chrono à la fin du temps. */
export function nextPhase(r: Room) {
  if (!inGame(r)) throw new GameError("Aucune partie en cours.");
  r.paused = false;
  switch (r.phase) {
    case "event": r.phase = "profiles"; break;
    case "profiles": r.phase = "proposals"; break;
    // une commune par élève : pas de concertation, on passe directement au vote
    case "proposals": r.phase = r.settings.oneEach ? "vote" : "discussion"; break;
    case "discussion": r.phase = "vote"; break;
    case "vote": resolvePurchases(r); r.phase = "placement"; break;
    case "placement": resolvePlacement(r); resolveSettle(r); r.phase = "settle"; break;
    case "settle": resolveSummary(r); r.phase = "summary"; break;
    case "summary":
      if (r.round >= r.settings.rounds) finish(r);
      else nextRound(r);
      break;
  }
}

/** L'enseignant remplace l'événement de l'année (avant que ses effets s'appliquent). */
export function setEvent(r: Room, id: string) {
  if (!EVENT_IDS.includes(id as EventId)) throw new GameError("Événement inconnu.");
  if (!["event", "profiles", "proposals", "discussion", "vote"].includes(r.phase)) throw new GameError("L'événement se change en début d'année.");
  r.deck[r.round - 1] = id as EventId;
  // les habitants ne sont pas encore présentés : on revérifie qu'ils restent accessibles avec le nouvel événement
  if (r.phase === "event") ensureReachableProfiles(r);
  say(r, `🔁 Nouvel événement : ${EVENTS[id as EventId].emoji} ${EVENTS[id as EventId].name}.`);
}

export function pause(r: Room) {
  if (!inGame(r)) throw new GameError("Aucune partie en cours.");
  r.paused = true;
}
export function resume(r: Room) {
  r.paused = false;
}

/* ------------------------------ chrono des étapes ------------------------------ */

/** Étape chronométrée : chaque phase de chaque année (pas dans les parties de test, ni pour un élève seul avec des robots : il avance lui-même). */
const timerKey = (r: Room) => (inGame(r) && !alone(r) ? `${r.round}:${r.phase}` : null);
const phaseMs = (r: Room) => stepMs(PHASE_SECONDS[r.phase as keyof typeof PHASE_SECONDS] ?? 60, r.settings.speed);

/** Le chrono avance ; à la fin du temps, phase suivante. */
function tickPhaseTimer(r: Room, now: number): boolean {
  let changed = false;
  for (let guard = 0; guard < 3; guard++) {
    const tick = tickTimer(r, timerKey(r), phaseMs(r), now, r.paused);
    changed ||= tick.changed;
    if (!tick.expired) break;
    try {
      nextPhase(r);
      say(r, "⏱ Temps écoulé : étape suivante.");
    } catch {
      retryLater(r, now);
      break;
    }
  }
  return changed;
}

export function timerPause(r: Room) {
  if (!r.timer) throw new GameError("Aucun chrono en cours.");
  r.timerPaused = true;
  tickPhaseTimer(r, Date.now());
}
export function timerResume(r: Room) {
  r.timerPaused = false;
  tickPhaseTimer(r, Date.now());
}
export function timerAdd(r: Room) {
  if (!r.timer) throw new GameError("Aucun chrono en cours.");
  addTime(r);
}

/* ------------------------------ propositions et vote ------------------------------ */

/** Prix d'un bâtiment cette année (événement « moitié prix »). */
type PriceCtx = { round: number; deck?: EventId[]; event?: EventId | null };
export function priceOf(r: PriceCtx, b: BuildingId) {
  const id = r.event !== undefined ? r.event : r.round >= 1 ? r.deck?.[r.round - 1] : null;
  const ev = id ? EVENTS[id] : null;
  const f = (ev?.discount?.b.includes(b) ? ev.discount.factor : 1) * (ev?.priceAll ?? 1);
  return Math.round(BUILDINGS[b].cost * f);
}
export const planCost = (r: PriceCtx, list: BuildingId[]) => list.reduce((s, b) => s + priceOf(r, b), 0);

/** Bâtiments qu'une commune peut acheter cette année (territoire + découverte progressive). */
export const available = (land: Territory, round: number) => buildingsFor(land).filter((b) => BUILDINGS[b].from <= Math.max(1, round));

const owned = (t: Team, b: BuildingId) => t.buildings.some((x) => x.b === b) || t.reserve.some((x) => x.b === b);

/** Vérifie une idée pour une commune ; renvoie le message d'erreur ou null. */
export function planError(r: Room, t: Team, list: unknown): string | null {
  if (!Array.isArray(list) || list.length < 1) return "Choisis au moins un bâtiment.";
  if (list.length > r.settings.maxPurchases) return `Au maximum ${r.settings.maxPurchases} bâtiment${r.settings.maxPurchases > 1 ? "s" : ""} par an.`;
  const seen = new Set<BuildingId>();
  for (const b of list as BuildingId[]) {
    const B = BUILDINGS[b];
    if (!B) return "Bâtiment inconnu.";
    if (B.land && !B.land.includes(t.territory)) return `« ${B.name} » n'existe qu'en ${B.land.map((l) => TERRITORIES[l].name.toLowerCase()).join(" et ")}.`;
    if (B.from > r.round) return `« ${B.name} » sera disponible en année ${B.from}.`;
    if (B.unique && (owned(t, b) || seen.has(b))) return `Une seule « ${B.name} » par commune.`;
    seen.add(b);
  }
  if (planCost(r, list as BuildingId[]) > t.budget) return "Budget insuffisant.";
  if (!fitsAll(t, list as BuildingId[])) return "Pas assez de place compatible sur la carte.";
  return null;
}

/** Un joueur dépose ou modifie son idée (phases « Mon idée » et « Concertation ») ; une liste vide = économiser. */
export function propose(r: Room, playerId: string, buildings: unknown, now = Date.now()) {
  if (r.phase !== "proposals" && r.phase !== "discussion") throw new GameError("Ce n'est pas le moment de proposer.");
  if (r.paused) throw new GameError("La partie est en pause.");
  const p = find(r, playerId);
  const t = teamOf(r, p?.teamId);
  if (!p || !t) throw new GameError("Tu n'as pas d'équipe.");
  const list = Array.isArray(buildings) ? buildings.map(String) : buildings;
  const save = Array.isArray(list) && list.length === 0;
  const err = save ? null : planError(r, t, list);
  if (err) throw new GameError(err);
  const mine = r.proposals.find((x) => x.playerId === playerId);
  if (mine) mine.buildings = [...(list as BuildingId[])];
  else r.proposals.push({ id: randomId(8), teamId: t.id, playerId, buildings: [...(list as BuildingId[])], at: now });
}

export function withdraw(r: Room, playerId: string) {
  if (r.phase !== "proposals" && r.phase !== "discussion") throw new GameError("Ce n'est pas le moment de proposer.");
  r.proposals = r.proposals.filter((x) => x.playerId !== playerId);
}

export function vote(r: Room, playerId: string, choice: string) {
  if (r.phase !== "vote") throw new GameError("Ce n'est pas le moment de voter.");
  if (r.paused) throw new GameError("La partie est en pause.");
  const p = find(r, playerId);
  if (!p?.teamId) throw new GameError("Tu n'as pas d'équipe.");
  const idea = choice === "none" ? null : r.proposals.find((x) => x.id === choice && x.teamId === p.teamId);
  if (choice !== "none" && !idea) throw new GameError("Cette idée n'existe pas dans ton équipe.");
  // voter pour une idée « économiser », c'est voter « ne rien acheter »
  r.votes[playerId] = idea && idea.buildings.length ? idea.id : "none";
}

/** Idée gagnante d'une équipe : le plus de voix, puis la moins chère, puis la première déposée. Aucun vote : rien. */
export function winningPlan(r: Room, teamId: string): { winner: Proposal | null; votes: number; voters: number } {
  const voters = members(r, teamId).filter((p) => r.votes[p.id]);
  if (!voters.length) return { winner: null, votes: 0, voters: 0 };
  const count = new Map<string, number>();
  for (const p of voters) count.set(r.votes[p.id], (count.get(r.votes[p.id]) ?? 0) + 1);
  const options = [
    { id: "none", cost: 0, at: -Infinity, prop: null as Proposal | null },
    ...r.proposals.filter((x) => x.teamId === teamId && x.buildings.length).map((x) => ({ id: x.id, cost: planCost(r, x.buildings), at: x.at, prop: x as Proposal | null })),
  ].map((o) => ({ ...o, n: count.get(o.id) ?? 0 }));
  options.sort((a, b) => b.n - a.n || a.cost - b.cost || a.at - b.at);
  return { winner: options[0].prop, votes: options[0].n, voters: voters.length };
}

/** Fin du vote : l'idée gagnante est payée et ses bâtiments vont dans la réserve (pas encore sur la carte). */
function resolvePurchases(r: Room) {
  for (const t of r.teams) {
    const tr = pendingOf(r, t.id);
    const { winner, votes, voters } = winningPlan(r, t.id);
    Object.assign(tr, { winner: winner?.id ?? null, votes, voters });
    if (!winner) {
      tr.notes.push(voters ? "L'équipe a choisi de ne rien acheter." : "Aucun vote : aucun achat.");
      continue;
    }
    const err = planError(r, t, winner.buildings); // revérifié au moment d'acheter
    if (err) {
      tr.notes.push(`Achat refusé : ${err}`);
      continue;
    }
    t.budget -= planCost(r, winner.buildings);
    t.reserve = winner.buildings.map((b) => ({ id: randomId(6), b }));
    tr.bought = [...winner.buildings];
    say(r, `🛒 ${t.symbol} ${t.name} achète : ${winner.buildings.map((b) => BUILDINGS[b].name).join(" + ")}.`);
  }
}

/* ------------------------------ placement ------------------------------ */

const draftsAsPlaced = (t: Team, except?: string): Placed[] =>
  Object.entries(t.drafts).filter(([id]) => id !== except).map(([id, d]) => ({ id, b: t.reserve.find((x) => x.id === id)!.b, cells: d.cells }));

/** La commune du joueur, s'il est bien l'architecte de l'année (le seul qui place). */
function placingTeam(r: Room, playerId: string) {
  if (r.phase !== "placement") throw new GameError("Ce n'est pas le moment de placer.");
  if (r.paused) throw new GameError("La partie est en pause.");
  const t = teamOf(r, find(r, playerId)?.teamId);
  if (!t) throw new GameError("Tu n'as pas d'équipe.");
  const placer = placerOf(r, t);
  if (placer?.id !== playerId) throw new GameError(`Cette année, c'est ${placer?.name ?? "un autre élève"} qui place les bâtiments. Conseille-le à voix haute !`);
  return t;
}

/** L'architecte pose (ou déplace) un bâtiment de la réserve sur la carte de son équipe (visible par l'équipe en direct). */
export function place(r: Room, playerId: string, itemId: string, anchor: number, dir: Dir = "x", flip = false) {
  const t = placingTeam(r, playerId);
  const item = t.reserve.find((x) => x.id === itemId);
  if (!item) throw new GameError("Ce bâtiment n'est plus dans la réserve.");
  const cells = cellsFor(item.b, Math.floor(anchor), dir === "y" ? "y" : "x");
  const err = placeError(t, item.b, cells, [...t.buildings, ...draftsAsPlaced(t, itemId)]);
  if (err) throw new GameError(err);
  t.drafts[itemId] = { cells: cells!, by: playerId, ...(flip && cells!.length === 2 ? { flip: true } : {}) };
}

export function unplace(r: Room, playerId: string, itemId: string) {
  const t = placingTeam(r, playerId);
  delete t.drafts[itemId];
}

/** L'architecte valide le placement : les bâtiments sont construits. */
export function approve(r: Room, playerId: string) {
  const t = placingTeam(r, playerId);
  if (!t.reserve.length) throw new GameError("Rien à placer.");
  if (t.reserve.some((x) => !t.drafts[x.id])) throw new GameError("Place d'abord tous les bâtiments de la réserve.");
  build(r, t);
}

/** Construit les bâtiments placés de la réserve. */
function build(r: Room, t: Team) {
  for (const item of t.reserve) {
    const d = t.drafts[item.id];
    if (d) t.buildings.push({ id: item.id, b: item.b, cells: d.cells, ...(d.flip ? { flip: true } : {}) });
  }
  const done = t.reserve.filter((x) => t.drafts[x.id]);
  if (done.length) say(r, `🏗️ ${t.symbol} ${t.name} construit : ${done.map((x) => BUILDINGS[x.b].name).join(" + ")}.`);
  t.reserve = t.reserve.filter((x) => !t.drafts[x.id]);
  t.drafts = {};
  t.score = scoreOf(t);
}

/** Fin du placement : on construit ce qui est placé, et on place automatiquement le reste au meilleur endroit. */
function resolvePlacement(r: Room) {
  for (const t of r.teams) {
    const tr = pendingOf(r, t.id);
    if (t.reserve.length) build(r, t);
    for (const item of [...t.reserve]) {
      const s = bestSpot(t, item.b);
      if (s) {
        t.buildings.push({ id: item.id, b: item.b, cells: s.cells });
        tr.autoPlaced.push(item.b);
      } else {
        t.budget += priceOf(r, item.b);
        tr.notes.push(`${BUILDINGS[item.b].name} : plus de place, remboursé.`);
      }
    }
    if (tr.autoPlaced.length) say(r, `🤖 ${t.symbol} ${t.name} : placé automatiquement (${tr.autoPlaced.map((b) => BUILDINGS[b].name).join(", ")}).`);
    t.reserve = [];
    t.drafts = {};
    t.score = scoreOf(t);
  }
}

/* ------------------------------ installation et bilan ------------------------------ */

const hasAny = (t: Team, list: BuildingId[]) => list.some((b) => t.buildings.some((x) => x.b === b));

/** L'événement de l'année concerne-t-il cette commune ? */
export function concerned(t: Team, ev: EventId) {
  const E = EVENTS[ev];
  if (E.land && E.land !== t.territory) return false;
  if (E.with && !hasAny(t, E.with)) return false;
  if (E.without && hasAny(t, E.without)) return false;
  return true;
}

/** Phase 7 : effets de l'événement sur les indicateurs, puis arrivée des habitants. */
function resolveSettle(r: Room) {
  const ev = currentEvent(r)!;
  const E = EVENTS[ev];
  for (const t of r.teams) {
    const tr = pendingOf(r, t.id);
    if (concerned(t, ev)) {
      if (E.ind) {
        t.mods = { ...E.ind };
        tr.eventNotes.push(`${E.emoji} ${Object.entries(E.ind).map(([k, v]) => `${indName(k as Ind)} ${v! > 0 ? "+" : ""}${v}`).join(", ")} cette année`);
      }
      if (E.people) {
        const s = statsOf(t);
        const add = Math.max(0, Math.min(E.people, s.capacity - t.population));
        if (add) {
          t.population += add;
          tr.arrivals.push({ profile: null, people: add });
        }
        tr.eventNotes.push(add ? `${E.emoji} +${add} habitants` : `${E.emoji} Plus de logements libres pour les citadins`);
      }
    }
    for (const p of currentProfiles(r)) {
      const c = checkProfile(p, t, statsOf(t));
      if (c.ok) {
        t.population += PROFILES[p].people;
        tr.arrivals.push({ profile: p, people: PROFILES[p].people });
        say(r, `${PROFILES[p].emoji} ${PROFILES[p].name} s'installe à ${t.symbol} ${t.name}.`);
      } else tr.missed.push({ profile: p, reasons: c.conditions.filter((x) => !x.ok).map((x) => x.label) });
    }
    t.score = scoreOf(t);
  }
}

const indName = (k: Ind) => ({ mob: "Mobilité", san: "Santé", tou: "Tourisme", tec: "Technologie", vie: "Qualité de vie" })[k];

/** Revenus de l'année (avec les effets de l'événement sur certains revenus). */
export function yearIncome(t: Team, ev: EventId | null) {
  const s = statsOf(t);
  let income = s.income;
  const E = ev ? EVENTS[ev] : null;
  if (E?.income && concerned(t, ev!))
    for (const p of t.buildings) if (E.income.b.includes(p.b)) income -= BUILDINGS[p.b].income * (1 - E.income.factor);
  return Math.round(income);
}

/** Argent gagné ou perdu à cause de l'événement. */
export function eventMoney(t: Team, ev: EventId) {
  const E = EVENTS[ev];
  if (!concerned(t, ev)) return 0;
  let m = E.money ?? 0;
  if (E.moneyPer && E.with) m += E.moneyPer * t.buildings.filter((x) => E.with!.includes(x.b)).length;
  if (E.exposed) m += E.exposed.money * exposedBuildings(t, E.exposed.terrain).length;
  return m;
}

/** Bâtiments qui touchent un terrain à risque (rivière, mer, rochers). */
export function exposedBuildings(t: Pick<Team, "territory" | "variant" | "buildings">, terrain: string) {
  const land = landOf(t);
  return t.buildings.filter((p) => around(p.cells).some((n) => land[n] === terrain));
}

/** Phase 8 : revenus versés, bilan de l'année. */
function resolveSummary(r: Room) {
  const ev = currentEvent(r)!;
  for (const t of r.teams) {
    const tr = pendingOf(r, t.id);
    tr.income = yearIncome(t, ev);
    tr.eventMoney = eventMoney(t, ev);
    const E = EVENTS[ev];
    const hit = concerned(t, ev);
    tr.grant = hit && E.noGrant ? 0 : grantFor(r.round);
    if (hit && E.noGrant) tr.eventNotes.push(`${E.emoji} Pas de dotation de l'État cette année`);
    if (hit && E.tax) {
      // impôt sur le budget de fin d'année (revenus et effets de l'événement compris)
      const tax = Math.round(E.tax * Math.max(0, t.budget + tr.income + tr.eventMoney));
      tr.eventMoney -= tax;
      tr.eventNotes.push(`${E.emoji} Impôt de ${Math.round(E.tax * 100)} % : −${tax.toLocaleString("fr-FR")} €`);
    }
    if (hit && E.income) tr.eventNotes.push(`${E.emoji} Revenus réduits : ${E.income.b.filter((b) => t.buildings.some((x) => x.b === b)).map((b) => BUILDINGS[b].name).join(", ")}`);
    if (tr.eventMoney && !(hit && E.tax)) tr.eventNotes.push(`${E.emoji} ${tr.eventMoney > 0 ? "+" : "−"}${Math.abs(tr.eventMoney).toLocaleString("fr-FR")} €`);
    t.budget = Math.max(0, t.budget + tr.income + tr.grant! + tr.eventMoney);
    t.score = scoreOf(t);
    tr.rules = activeRules(t, t.buildings);
    tr.after = { ind: statsOf(t, false).ind, budget: t.budget, population: t.population, score: t.score };
  }
  r.rounds.push({ round: r.round, event: ev, profiles: currentProfiles(r), teams: structuredClone(r.pending!) });
}

/** Classement : score, puis habitants, puis qualité de vie ; à égalité parfaite, victoire partagée. */
export function rank(teams: Team[]) {
  const key = (t: Team) => [t.score, t.population, statsOf(t, false).ind.vie];
  const cmp = (a: Team, b: Team) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  };
  const sorted = [...teams].sort(cmp);
  return { order: sorted.map((t) => t.id), winners: sorted.filter((t) => cmp(t, sorted[0]) === 0).map((t) => t.id) };
}

function finish(r: Room) {
  const { order, winners } = rank(r.teams);
  r.ranking = order;
  r.winners = winners;
  r.phase = "end";
  r.paused = false;
  const names = winners.map((id) => teamOf(r, id)!).map((t) => `${t.symbol} ${t.name}`);
  say(r, `🏆 ${names.join(" et ")} ${names.length > 1 ? "remportent" : "remporte"} la partie !`);
}

/** Arrête la partie maintenant (l'année en cours n'est pas terminée) et affiche le classement. */
export function endGame(r: Room) {
  if (!inGame(r)) throw new GameError("Aucune partie en cours.");
  if (r.phase === "placement") resolvePlacement(r);
  finish(r);
}

/** Retire l'idée et le vote d'un élève (il quitte la partie ou change de commune). */
function forgetPlayer(r: Room, id: string) {
  const gone = new Set(r.proposals.filter((x) => x.playerId === id).map((x) => x.id));
  r.proposals = r.proposals.filter((x) => x.playerId !== id);
  delete r.votes[id];
  for (const [voter, choice] of Object.entries(r.votes)) if (gone.has(choice)) delete r.votes[voter];
}

/** L'architecte a quitté la commune : l'élève suivant prend la main (le placement en cours est gardé). */
function refreshPlacer(r: Room, teamId: string) {
  const t = teamOf(r, teamId);
  if (t && inGame(r)) t.placer = placerOf(r, t)?.id ?? null;
}

export function kick(r: Room, id: string) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  r.players = r.players.filter((x) => x.id !== id);
  forgetPlayer(r, id);
  if (p.teamId) refreshPlacer(r, p.teamId);
  if (inGame(r)) say(r, `🚪 ${p.name} quitte la partie.`);
  syncOneEach(r);
}

/* ------------------------------ IA ------------------------------ */

/**
 * Intérêt d'un achat pour une commune (en « points de score » estimés) : gain d'indicateurs à la meilleure place,
 * places de logement, habitants qu'il rapproche, revenus sur les années restantes, moins le prix.
 */
export function buildingValue(r: Room, t: Team, b: BuildingId, others: Placed[] = t.buildings): number {
  const spot = bestSpot(t, b, others);
  if (!spot) return -Infinity;
  const B = BUILDINGS[b];
  const yearsLeft = Math.max(0, r.settings.rounds - r.round);
  const before = computeStats({ ...t, buildings: others });
  const after = computeStats({ ...t, buildings: [...others, { id: "?v", b, cells: spot.cells }] });
  let v = indSum(after.ind) - indSum(before.ind);
  // habitants : profils rapprochés (tous les profils, pondérés par la chance qu'ils reviennent)
  const chance = Math.min(1, ((yearsLeft + 1) * PROFILES_PER_YEAR) / PROFILE_IDS.length);
  const tb = { ...t, buildings: others }, ta = { ...t, buildings: [...others, { id: "?v", b, cells: spot.cells }] };
  for (const p of PROFILE_IDS) {
    const g0 = profileGap(p, tb, before), g1 = profileGap(p, ta, after);
    if (g1 < g0) v += (chance * (PROFILES[p].people / 2) * (g0 - g1)) / Math.max(1, g0);
    // bâtiment refusé par ce profil : il ne viendra plus jamais
    else if (g0 < 100 && g1 >= 100) v -= chance * (PROFILES[p].people / 2);
  }
  if (B.capacity && before.capacity - t.population < 8) v += B.capacity / 8;
  v += ((after.income - before.income) * yearsLeft) / 8000;
  return v - priceOf(r, b) / 10000;
}

/**
 * Place choisie par une IA : tirée au hasard parmi la meilleure part (`BOT.spotPool`) des emplacements possibles,
 * pour qu'elle ne joue pas toujours parfaitement. null s'il n'y a pas de place.
 */
function botSpot(t: Team, b: BuildingId, others: Placed[], rng: Rng) {
  const ranked = spots(t, b, others)
    .map((s) => {
      const p = preview(t, b, s.cells, others);
      return { ...s, v: indSum(p.delta) + p.money / 2000 - (p.risk ? 1.5 : 0) };
    })
    .sort((a, c) => c.v - a.v);
  if (!ranked.length) return null;
  const pool = Math.max(1, Math.ceil(ranked.length * BOT.spotPool));
  return ranked[Math.floor(rng() * pool) % pool];
}

function botPlan(r: Room, t: Team, rng: Rng): BuildingId[] | null {
  const chosen: BuildingId[] = [];
  let placed = [...t.buildings];
  for (let n = 0; n < r.settings.maxPurchases; n++) {
    if (n > 0 && rng() < BOT.skipSecond) break;
    const ranked = available(t.territory, r.round)
      .map((b) => ({ b, v: buildingValue(r, t, b, placed) + (rng() - 0.5) * BOT.noise }))
      .filter((x) => x.v > 0 && !planError(r, t, [...chosen, x.b]))
      .sort((a, b) => b.v - a.v);
    if (!ranked.length) break;
    chosen.push(ranked[0].b);
    const s = bestSpot(t, ranked[0].b, placed);
    if (s) placed = [...placed, { id: `?b${n}`, b: ranked[0].b, cells: s.cells }];
  }
  return chosen.length ? chosen : null;
}

const planValue = (r: Room, t: Team, list: BuildingId[]) => {
  let placed = [...t.buildings];
  let v = 0;
  for (const [i, b] of list.entries()) {
    v += buildingValue(r, t, b, placed);
    const s = bestSpot(t, b, placed);
    if (s) placed = [...placed, { id: `?p${i}`, b, cells: s.cells }];
  }
  return v;
};

function runBots(r: Room): boolean {
  let changed = false;
  for (const p of r.players) {
    if (!p.bot || !p.teamId) continue;
    const t = teamOf(r, p.teamId)!;
    if ((r.phase === "proposals" || r.phase === "discussion") && !r.proposals.some((x) => x.playerId === p.id)) {
      const plan = botPlan(r, t, Math.random);
      if (plan) {
        propose(r, p.id, plan);
        changed = true;
      }
    }
    if (r.phase === "vote" && !r.votes[p.id]) {
      const best = r.proposals
        .filter((x) => x.teamId === t.id && !planError(r, t, x.buildings))
        .map((x) => ({ id: x.id, v: planValue(r, t, x.buildings) }))
        .sort((a, b) => b.v - a.v)[0];
      vote(r, p.id, best && best.v > 0 ? best.id : "none");
      changed = true;
    }
    // une IA ne place que si elle est l'architecte (jamais à la place d'un élève : les élèves passent avant les IA)
    if (r.phase === "placement" && t.reserve.length && placerOf(r, t)?.id === p.id) {
      for (const item of t.reserve)
        if (!t.drafts[item.id]) {
          const s = botSpot(t, item.b, [...t.buildings, ...draftsAsPlaced(t, item.id)], Math.random);
          if (s) {
            place(r, p.id, item.id, s.anchor, s.dir);
            changed = true;
          }
        }
      if (t.reserve.every((x) => t.drafts[x.id])) {
        approve(r, p.id);
        changed = true;
      }
    }
  }
  return changed;
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits => ({
  who: inGame(r) ? r.teams.map((t) => r.players.filter((p) => !p.bot && p.teamId === t.id).map((p) => p.id)).filter((g) => g.length) : [],
  until: r.timer?.endsAt ?? null,
});

/** Appelé à chaque lecture et action : les IA jouent, et le chrono passe à la phase suivante à la fin du temps. */
export function advance(r: Room, now = Date.now()): boolean {
  let changed = false;
  if (inGame(r) && !r.paused && r.players.some((p) => p.bot) && runBots(r)) changed = true;
  if (tickPhaseTimer(r, now)) changed = true;
  return changed;
}

/* ------------------------------ vues ------------------------------ */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

/**
 * Vue d'une salle.
 *  - « Mon idée » : chacun ne voit que sa proposition (l'enseignant voit tout).
 *  - À partir de la concertation : les idées et le placement en cours sont visibles par l'équipe et l'enseignant.
 *  - L'écran projeté ne voit que les compteurs et les bâtiments construits.
 */
export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const sameTeam = (teamId: string) => admin || me?.teamId === teamId;
  const canSeeProposal = (x: Proposal) => admin || x.playerId === me?.id || (r.phase !== "proposals" && me?.teamId === x.teamId);
  const nameOfP = (id: string) => find(r, id)?.name ?? "?";
  const profiles = currentProfiles(r);
  return {
    id: r.id,
    name: r.name,
    maxPlayers: r.maxPlayers,
    autoStart: r.autoStart,
    solo: !!r.solo,
    /** un seul vrai joueur : pas de chrono, il passe lui-même à l'étape suivante */
    selfPaced: inGame(r) && alone(r),
    settings: r.settings,
    teamChoice: teamChoiceOpen(r),
    teamCap: teamCap(r),
    phase: r.phase,
    round: r.round,
    paused: r.paused,
    timer: timerView(r),
    timerPaused: !!r.timerPaused,
    oneEach: !!r.settings.oneEach,
    maxSharedTeams: maxSharedTeams(r),
    serverNow: Date.now(),
    event: currentEvent(r),
    profiles,
    teams: r.teams.map((t) => {
      const stats = statsOf(t);
      const ms = members(r, t.id);
      return {
        id: t.id, name: t.name, color: t.color, symbol: t.symbol, territory: t.territory, variant: t.variant ?? 0,
        budget: t.budget, population: t.population, score: t.score, buildings: t.buildings, mods: t.mods,
        reserve: sameTeam(t.id) ? t.reserve : [],
        reserveCount: t.reserve.length,
        drafts: sameTeam(t.id) ? Object.fromEntries(Object.entries(t.drafts).map(([id, d]) => [id, { ...d, byName: nameOfP(d.by) }])) : {},
        placer: inGame(r) ? placerOf(r, t)?.id ?? null : null,
        placerName: inGame(r) ? placerOf(r, t)?.name ?? null : null,
        stats,
        checks: profiles.map((p) => checkProfile(p, t, stats)) as ProfileCheck[],
        members: ms.map((p) => p.id),
        voted: ms.filter((p) => r.votes[p.id]).length,
        /** qui a déjà voté (pas pour quoi : le vote reste secret) */
        votedIds: ms.filter((p) => r.votes[p.id]).map((p) => p.id),
        plans: r.proposals.filter((x) => x.teamId === t.id).length,
      };
    }),
    players: r.players.map((p) => ({ id: p.id, name: p.name, look: p.look ?? null, teamId: p.teamId, bot: !!p.bot })),
    proposals: r.proposals.filter(canSeeProposal).map((x) => ({
      id: x.id, teamId: x.teamId, playerId: x.playerId, author: nameOfP(x.playerId), buildings: x.buildings,
      cost: planCost(r, x.buildings), votes: Object.values(r.votes).filter((v) => v === x.id).length,
    })),
    noneVotes: Object.fromEntries(r.teams.filter((t) => sameTeam(t.id)).map((t) => [t.id, members(r, t.id).filter((p) => r.votes[p.id] === "none").length])),
    pending: r.pending,
    rounds: r.rounds,
    log: r.log.slice(-40),
    ranking: r.ranking,
    winners: r.winners,
    me: me ? { id: me.id, name: me.name, teamId: me.teamId, vote: r.votes[me.id] ?? null } : null,
  };
}

export type RoomView = ReturnType<typeof viewFor>;
export type TeamView = RoomView["teams"][number];
export type ProposalView = RoomView["proposals"][number];
