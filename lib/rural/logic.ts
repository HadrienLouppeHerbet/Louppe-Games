/**
 * « Rural Empire » : chaque équipe dirige une commune rurale fictive (cahier des charges V1).
 * Le serveur est seul juge : budgets, plans, votes, phases, événements et scores sont calculés ici.
 *
 * Choix d'implémentation (points non précisés par le cahier des charges) :
 *  - Les élèves se connectent avec leur compte (comme les autres jeux) ; chacun est placé dans
 *    l'équipe la moins nombreuse en arrivant, le formateur peut ensuite déplacer les élèves.
 *  - Chaque commune choisit son territoire (montagne, campagne, bord de mer) dans la salle d'attente :
 *    jauges et revenus de départ différents, et des bâtiments exclusifs.
 *  - Un plan proposé contient 1 ou 2 bâtiments, placés automatiquement sur les premiers emplacements
 *    libres ; « ne rien acheter » est toujours proposé au vote
 *    (coût 0 : il l'emporte donc en cas d'égalité, règle « le moins cher d'abord »).
 *  - Un élève ne propose qu'un plan (il peut le modifier pendant la concertation) ; un plan
 *    modifié garde son rang de dépôt.
 *  - Le vote se termine dès que tous les élèves ont voté.
 *  - Les effets des bâtiments sont ajoutés une seule fois, à la construction ; les jauges
 *    sont bornées entre 0 et 100 au bilan.
 *  - Chaque année, 2 profils d'habitants cherchent une commune (paquet mélangé des 12 profils).
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";
import {
  BUILDINGS, BUILDING_IDS, buildingsFor, COMMUNES, DEFAULT_DURATIONS, DEFAULT_ROUNDS, EVENTS, EVENT_IDS, INDICATORS, MAX_PLAYERS, MAX_TEAMS,
  MIN_PLAYERS, MIN_TEAMS, PROFILES, PROFILE_IDS, PROFILES_PER_YEAR, RULES, TERRITORIES, TERRITORY_IDS,
  type BuildingId, type Durations, type EventId, type Ind, type ProfileId, type Territory,
} from "./config.ts";

export { MAX_PLAYERS, MIN_PLAYERS, MAX_TEAMS, MIN_TEAMS };

export type Phase = "lobby" | "event" | "discussion" | "vote" | "build" | "summary" | "end";
export const PHASES: Phase[] = ["event", "discussion", "vote", "build", "summary"];
export const PHASE_NAMES: Record<Phase, string> = {
  lobby: "Salle d'attente", event: "Événement", discussion: "Concertation", vote: "Vote", build: "Construction", summary: "Bilan", end: "Partie terminée",
};

export type Purchase = { b: BuildingId; slot: number };
export type Proposal = { id: string; teamId: string; playerId: string; purchases: Purchase[]; at: number };

export type Team = {
  id: string;
  name: string;
  color: string;
  symbol: string;
  /** décor choisi : montagne, campagne ou bord de mer */
  territory: Territory;
  budget: number;
  population: number;
  ind: Record<Ind, number>;
  /** 12 emplacements numérotés (index 0 → emplacement 1) */
  slots: (BuildingId | null)[];
  score: number;
};

export type Player = {
  id: string;
  token: string;
  name: string;
  look?: AvatarConfig | null;
  teamId: string | null;
  joinedAt: number;
  bot?: boolean;
};

/** Bilan d'une commune pour une manche. */
export type TeamRound = {
  teamId: string;
  /** achats réalisés à la construction */
  bought: Purchase[];
  /** plan retenu (null = rien acheté) et nombre de voix */
  winner: string | null;
  votes: number;
  voters: number;
  income: number;
  eventMoney: number;
  popGain: number;
  welcomed: boolean;
  notes: string[];
  ind: Record<Ind, number>;
  budget: number;
  population: number;
  score: number;
};

/** `settled[i]` : la commune où s'installe le profil `profiles[i]` (null : aucune ne convient). */
export type RoundLog = { round: number; event: EventId; profiles: ProfileId[]; settled: (string | null)[]; teams: TeamRound[] };
export type LogEntry = { round: number; text: string };

export type Settings = { teams: number; rounds: number; durations: Durations };

export type Room = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  settings: Settings;
  phase: Phase;
  round: number;
  phaseEndsAt: number | null;
  /** pause : temps restant de la phase (ms) */
  paused: number | null;
  seed: number;
  deck: EventId[];
  /** profils d'habitants, `PROFILES_PER_YEAR` par année */
  profileDeck: ProfileId[];
  teams: Team[];
  players: Player[];
  proposals: Proposal[];
  /** vote de chaque élève : id du plan ou « none » */
  votes: Record<string, string>;
  /** bilans des manches jouées (pour l'écran projeté et le débriefing) */
  rounds: RoundLog[];
  /** construction en cours (manche courante) : utilisée par le bilan */
  pending: TeamRound[] | null;
  log: LogEntry[];
  ranking: string[];
  winners: string[];
  gamesPlayed: number;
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

const clamp = (v: number) => Math.max(0, Math.min(100, v));
const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const teamOf = (r: Room, id: string | null | undefined) => r.teams.find((t) => t.id === id);
const members = (r: Room, teamId: string) => r.players.filter((p) => p.teamId === teamId);

function say(r: Room, text: string) {
  r.log.push({ round: r.round, text });
  if (r.log.length > 200) r.log.splice(0, r.log.length - 200);
}

function freshTeam(i: number, name?: string, territory?: Territory): Team {
  const c = COMMUNES[i % COMMUNES.length];
  const land = territory ?? TERRITORY_IDS[i % TERRITORY_IDS.length];
  return {
    id: `t${i + 1}`,
    name: name ?? c.name,
    color: c.color,
    symbol: c.symbol,
    territory: land,
    budget: RULES.startBudget,
    population: RULES.startPopulation,
    ind: { ...TERRITORIES[land].start },
    slots: Array(RULES.slots).fill(null),
    score: 0,
  };
}

/* ------------------------------ création / salon ------------------------------ */

const int = (v: unknown, def: number, min: number, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};

export function createRoom(opts: {
  name: string; maxPlayers: number; autoStart?: boolean; teams?: unknown; rounds?: unknown; discussion?: unknown; vote?: unknown;
}): Room {
  const name = opts.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(opts.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS))
    throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const teams = int(opts.teams, 4, MIN_TEAMS, MAX_TEAMS);
  const now = Date.now();
  const r: Room = {
    id: randomId(8),
    name,
    maxPlayers,
    autoStart: opts.autoStart ?? false,
    settings: {
      teams,
      rounds: int(opts.rounds, DEFAULT_ROUNDS, 3, EVENT_IDS.length),
      durations: {
        ...DEFAULT_DURATIONS,
        discussion: int(opts.discussion, DEFAULT_DURATIONS.discussion, 20, 300),
        vote: int(opts.vote, DEFAULT_DURATIONS.vote, 10, 180),
      },
    },
    phase: "lobby",
    round: 0,
    phaseEndsAt: null,
    paused: null,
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
  return r;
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
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, Date.now(), rng);
  return p;
}

export function leave(r: Room, id: string) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("Tu ne peux pas quitter une partie en cours.");
  r.players = r.players.filter((p) => p.id !== id);
}

/** Répartition automatique et équilibrée des élèves (ordre mélangé). */
export function autoTeams(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("Les équipes ne peuvent pas changer pendant la partie.");
  shuffle(r.players, rng).forEach((p, i) => (p.teamId = r.teams[i % r.teams.length].id));
}

/** Le formateur place un élève dans une équipe. */
export function moveToTeam(r: Room, playerId: string, teamId: string) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("Les équipes ne peuvent pas changer pendant la partie.");
  const p = find(r, playerId);
  if (!p) throw new GameError("Joueur introuvable.");
  if (!teamOf(r, teamId)) throw new GameError("Équipe introuvable.");
  p.teamId = teamId;
}

/** Le formateur renomme une commune. */
export function renameTeam(r: Room, teamId: string, raw: string) {
  const t = teamOf(r, teamId);
  if (!t) throw new GameError("Équipe introuvable.");
  const name = raw.replace(/\s+/g, " ").trim().slice(0, 30);
  if (name.length < 2) throw new GameError("Le nom de la commune doit contenir au moins 2 caractères.");
  t.name = name;
}

/** Un élève de la commune (ou le formateur, `playerId` null) choisit son territoire, avant la partie. */
export function chooseTerritory(r: Room, playerId: string | null, teamId: string, land: string) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("Le territoire se choisit avant la partie.");
  if (!TERRITORY_IDS.includes(land as Territory)) throw new GameError("Territoire inconnu.");
  const t = teamOf(r, teamId);
  if (!t) throw new GameError("Équipe introuvable.");
  if (playerId !== null && find(r, playerId)?.teamId !== teamId) throw new GameError("Tu ne peux choisir que le territoire de ta commune.");
  t.territory = land as Territory;
  t.ind = { ...TERRITORIES[t.territory].start };
}

/* ------------------------------ partie ------------------------------ */

export function startGame(r: Room, now = Date.now(), rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (r.players.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  if (r.players.length < r.teams.length) throw new GameError("Il faut au moins un élève par commune.");
  for (const p of r.players) if (!teamOf(r, p.teamId)) p.teamId = smallestTeam(r).id;
  if (r.teams.some((t) => members(r, t.id).length === 0)) autoTeams(r, rng);
  r.teams = r.teams.map((t, i) => ({ ...freshTeam(i, t.name, t.territory), id: t.id }));
  for (const t of r.teams) t.score = scoreOf(t);
  r.seed = Math.floor(rng() * 2 ** 31);
  const deckRng = seeded(r.seed);
  r.deck = shuffle(EVENT_IDS, deckRng).slice(0, r.settings.rounds);
  // profils : paquet mélangé, rebattu quand il est épuisé (jamais deux fois le même la même année)
  r.profileDeck = [];
  while (r.profileDeck.length < r.settings.rounds * PROFILES_PER_YEAR) r.profileDeck.push(...shuffle(PROFILE_IDS, deckRng));
  r.profileDeck.length = r.settings.rounds * PROFILES_PER_YEAR;
  r.rounds = [];
  r.pending = null;
  r.log = [];
  r.ranking = [];
  r.winners = [];
  r.paused = null;
  r.round = 0;
  r.gamesPlayed += 1;
  say(r, `🚜 La partie commence : ${r.teams.length} communes, ${r.settings.rounds} années.`);
  nextRound(r, now);
}

const BOT_NAMES = ["Martin (IA)", "Léa (IA)", "Hugo (IA)", "Chloé (IA)", "Nathan (IA)", "Manon (IA)", "Louis (IA)", "Jade (IA)", "Gabin (IA)", "Inès (IA)", "Tom (IA)", "Lina (IA)"];

/** Partie de test : chaque commune reçoit au moins deux joueurs (IA si besoin), puis la partie démarre. */
export function startWithBots(r: Room, now = Date.now(), rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (!r.players.some((p) => !p.bot)) throw new GameError("Il faut au moins un vrai joueur dans la salle.");
  const names = BOT_NAMES.filter((n) => !r.players.some((p) => p.name === n));
  for (const t of r.teams)
    while (members(r, t.id).length < 2 && names.length)
      r.players.push({ id: randomId(10), token: randomId(24), name: names.shift()!, teamId: t.id, joinedAt: now, bot: true }); // identifiants toujours distincts
  startGame(r, now, rng);
}

export function backToLobby(r: Room) {
  r.players = r.players.filter((p) => !p.bot);
  r.phase = "lobby";
  r.round = 0;
  r.phaseEndsAt = null;
  r.paused = null;
  r.proposals = [];
  r.votes = {};
  r.rounds = [];
  r.pending = null;
  r.log = [];
  r.ranking = [];
  r.winners = [];
  r.teams = r.teams.map((t, i) => ({ ...freshTeam(i, t.name, t.territory), id: t.id }));
}

const dur = (r: Room, p: Phase) => (p === "lobby" || p === "end" ? 0 : r.settings.durations[p] * 1000);

function enter(r: Room, phase: Phase, now: number) {
  r.phase = phase;
  r.phaseEndsAt = now + dur(r, phase);
}

export const currentEvent = (r: Room): EventId | null => (r.round >= 1 ? r.deck[r.round - 1] ?? null : null);
export const currentProfiles = (r: Room): ProfileId[] =>
  r.round >= 1 ? (r.profileDeck ?? []).slice((r.round - 1) * PROFILES_PER_YEAR, r.round * PROFILES_PER_YEAR) : [];

function nextRound(r: Room, now: number) {
  r.round += 1;
  r.proposals = [];
  r.votes = {};
  r.pending = null;
  const ev = EVENTS[currentEvent(r)!];
  say(r, `📅 Année ${r.round} : ${ev.emoji} ${ev.name}.`);
  enter(r, "event", now);
}

/* ------------------------------ plans et votes ------------------------------ */

export const planCost = (purchases: Purchase[]) => purchases.reduce((s, p) => s + BUILDINGS[p.b].cost, 0);

/** Place les bâtiments choisis sur les premiers emplacements libres. */
export function placeBuildings(t: Team, buildings: unknown): Purchase[] {
  if (!Array.isArray(buildings)) return [];
  const free = t.slots.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
  return buildings.map((x, i) => ({ b: (typeof x === "string" ? x : (x as Purchase)?.b) as BuildingId, slot: free[i] ?? -1 }));
}

/** Vérifie un plan pour une commune ; renvoie le message d'erreur ou null. */
export function planError(t: Team, purchases: unknown): string | null {
  if (!Array.isArray(purchases) || purchases.length < 1) return "Choisis au moins un bâtiment.";
  if (purchases.length > RULES.maxPurchases) return `Au maximum ${RULES.maxPurchases} bâtiments par manche.`;
  const seenSlots = new Set<number>();
  const seenUnique = new Set<BuildingId>();
  for (const raw of purchases as Purchase[]) {
    if (!raw || !BUILDING_IDS.includes(raw.b)) return "Bâtiment inconnu.";
    const b = BUILDINGS[raw.b];
    if (b.land && b.land !== t.territory) return `« ${b.name} » se construit seulement en ${TERRITORIES[b.land].name.toLowerCase()}.`;
    if (!Number.isInteger(raw.slot) || raw.slot < 0 || raw.slot >= RULES.slots) return "Plus de place dans la commune.";
    if (seenSlots.has(raw.slot)) return "Deux bâtiments ne peuvent pas aller sur le même emplacement.";
    seenSlots.add(raw.slot);
    if (t.slots[raw.slot]) return `L'emplacement ${raw.slot + 1} est déjà occupé.`;
    if (b.unique && (t.slots.includes(raw.b) || seenUnique.has(raw.b))) return `Une seule « ${b.name} » par commune.`;
    if (b.unique) seenUnique.add(raw.b);
  }
  if (planCost(purchases as Purchase[]) > t.budget) return "Budget insuffisant pour ce plan.";
  return null;
}

/** Un élève dépose (ou modifie) son plan pendant la concertation : 1 ou 2 bâtiments (placés automatiquement). */
export function submitPlan(r: Room, playerId: string, buildings: unknown, now = Date.now()) {
  if (r.phase !== "discussion") throw new GameError("Les plans se proposent pendant la concertation.");
  if (r.paused !== null) throw new GameError("La partie est en pause.");
  const p = find(r, playerId);
  const t = teamOf(r, p?.teamId);
  if (!p || !t) throw new GameError("Tu n'as pas d'équipe.");
  const purchases = placeBuildings(t, buildings);
  const err = planError(t, purchases);
  if (err) throw new GameError(err);
  const clean = purchases.map((x) => ({ b: x.b, slot: x.slot }));
  const mine = r.proposals.find((x) => x.playerId === playerId);
  if (mine) mine.purchases = clean;
  else r.proposals.push({ id: randomId(8), teamId: t.id, playerId, purchases: clean, at: now });
}

export function withdrawPlan(r: Room, playerId: string) {
  if (r.phase !== "discussion") throw new GameError("Les plans se proposent pendant la concertation.");
  r.proposals = r.proposals.filter((x) => x.playerId !== playerId);
}

/** Un élève vote pour un plan de son équipe (ou « none »), modifiable jusqu'à la clôture. */
export function vote(r: Room, playerId: string, choice: string, now = Date.now()) {
  if (r.phase !== "vote") throw new GameError("Ce n'est pas le moment de voter.");
  if (r.paused !== null) throw new GameError("La partie est en pause.");
  const p = find(r, playerId);
  if (!p?.teamId) throw new GameError("Tu n'as pas d'équipe.");
  if (choice !== "none" && !r.proposals.some((x) => x.id === choice && x.teamId === p.teamId)) throw new GameError("Ce plan n'existe pas dans ton équipe.");
  r.votes[playerId] = choice;
  // tout le monde a voté : on n'attend pas la fin du chrono
  if (r.players.every((x) => !x.teamId || r.votes[x.id])) r.phaseEndsAt = Math.min(r.phaseEndsAt ?? now, now);
}

/** Plan gagnant d'une équipe : pluralité, puis le moins cher, puis le premier déposé. Aucun vote : rien. */
export function winningPlan(r: Room, teamId: string): { winner: Proposal | null; votes: number; voters: number } {
  const voters = members(r, teamId).filter((p) => r.votes[p.id]);
  if (!voters.length) return { winner: null, votes: 0, voters: 0 };
  const count = new Map<string, number>();
  for (const p of voters) count.set(r.votes[p.id], (count.get(r.votes[p.id]) ?? 0) + 1);
  const options = [
    { id: "none", cost: 0, at: -Infinity, prop: null as Proposal | null },
    ...r.proposals.filter((x) => x.teamId === teamId).map((x) => ({ id: x.id, cost: planCost(x.purchases), at: x.at, prop: x as Proposal | null })),
  ].map((o) => ({ ...o, n: count.get(o.id) ?? 0 }));
  options.sort((a, b) => b.n - a.n || a.cost - b.cost || a.at - b.at);
  return { winner: options[0].prop, votes: options[0].n, voters: voters.length };
}

/* ------------------------------ résolution ------------------------------ */

const has = (t: Team, ...ids: BuildingId[]) => ids.some((id) => t.slots.includes(id));
const countOf = (t: Team, id: BuildingId) => t.slots.filter((x) => x === id).length;
export const capacityOf = (t: Team) => TERRITORIES[t.territory].capacity + t.slots.reduce((s, b) => s + (b ? BUILDINGS[b].capacity ?? 0 : 0), 0);
const countAny = (t: Team, ...ids: BuildingId[]) => t.slots.filter((x) => x && ids.includes(x)).length;
/** Le profil trouve-t-il ce qu'il cherche dans cette commune ? */
export const fitsProfile = (t: Team, prof: ProfileId) =>
  capacityOf(t) - t.population >= PROFILES[prof].people && PROFILES[prof].needs.every((g) => has(t, ...g));

/** Étapes 1 et 2 : valider et débiter les achats, ajouter les effets des bâtiments. */
function resolveBuild(r: Room) {
  r.pending = r.teams.map((t) => {
    const { winner, votes, voters } = winningPlan(r, t.id);
    const tr: TeamRound = {
      teamId: t.id, bought: [], winner: winner?.id ?? null, votes, voters, income: 0, eventMoney: 0, popGain: 0, welcomed: false, notes: [],
      ind: { ...t.ind }, budget: t.budget, population: t.population, score: t.score,
    };
    if (winner) {
      const err = planError(t, winner.purchases); // revérifié à la résolution
      if (err) tr.notes.push(`Plan refusé : ${err}`);
      else {
        t.budget -= planCost(winner.purchases);
        for (const pu of winner.purchases) {
          t.slots[pu.slot] = pu.b;
          for (const [k, v] of Object.entries(BUILDINGS[pu.b].effects)) t.ind[k as Ind] += v!;
        }
        tr.bought = winner.purchases.map((x) => ({ ...x }));
        say(r, `🏗️ ${t.symbol} ${t.name} construit : ${tr.bought.map((x) => BUILDINGS[x.b].name).join(" + ")}.`);
      }
    } else if (!voters) tr.notes.push("Aucun vote : aucun achat.");
    if (winner === null && voters) tr.notes.push("L'équipe a choisi de ne rien acheter.");
    return tr;
  });
}

/** Étapes 3 à 7 : revenus, carte événement, bornes, profils d'habitants, score. */
function resolveSummary(r: Room) {
  const ev = currentEvent(r)!;
  const pending = r.pending ?? r.teams.map((t) => ({ teamId: t.id, bought: [], winner: null, votes: 0, voters: 0, income: 0, eventMoney: 0, popGain: 0, welcomed: false, notes: [], ind: t.ind, budget: t.budget, population: t.population, score: t.score }) as TeamRound);
  for (const t of r.teams) {
    const tr = pending.find((x) => x.teamId === t.id)!;
    // 3. revenus (sécheresse : fermes et coopérative à moitié ; hiver sans neige : station de ski à zéro)
    let income = TERRITORIES[t.territory].baseIncome;
    for (const b of t.slots) {
      if (!b) continue;
      let v = BUILDINGS[b].income;
      if (ev === "secheresse" && (b === "ferme" || b === "cooperative")) v /= 2;
      if (ev === "neige" && b === "ski") v = 0;
      income += v;
    }
    t.budget += income;
    tr.income = income;
    // 4. autres effets de la carte
    let money = 0;
    const note = (s: string) => tr.notes.push(s);
    switch (ev) {
      case "exode": {
        const add = Math.max(0, Math.min(15, capacityOf(t) - t.population));
        t.population += add;
        tr.popGain += add;
        note(add ? `🚚 +${add} habitants` : "🚚 Plus de place pour de nouveaux habitants");
        break;
      }
      case "fibre":
        if (has(t, "fibre")) { t.ind.E += 6; note("📶 Emplois +6"); }
        break;
      case "tourisme":
        money = 4000 * countAny(t, "gite", "refuge", "camping", "nautique", "equestre");
        break;
      case "commerce":
        if (!has(t, "boulangerie", "marche")) { t.ind.Q -= 8; note("🏚️ Bien-être −8 (ni boulangerie ni marché)"); }
        break;
      case "secheresse":
        if (has(t, "ferme", "cooperative")) note("🌵 Fermes et coopérative : revenu divisé par deux");
        break;
      case "producteurs":
        money = 3000 * countAny(t, "ferme", "cooperative", "fromagerie");
        break;
      case "mobilite":
        if (!has(t, "transport")) { t.ind.Q -= 5; note("🚗 Bien-être −5 (pas de bus)"); }
        break;
      case "patrimoine":
        if (has(t, "parc", "sentier")) { t.ind.T += 6; note("🏰 Tourisme +6"); }
        break;
      case "transition":
        if (has(t, "eolienne", "barrage", "methaniseur")) money = 5000;
        break;
      case "soins":
        if (!has(t, "sante")) { t.ind.Q -= 6; note("🩺 Bien-être −6 (pas de maison de santé)"); }
        break;
      case "tempete":
        if (t.territory === "plage" && !has(t, "dunes")) {
          t.ind.N -= 8;
          money = -5000;
          note("🌊 Nature −8 (pas de protection des dunes)");
        }
        break;
      case "neige":
        if (has(t, "ski")) note("🫠 La station de ski ne rapporte rien cette année");
        if (t.territory === "montagne" && !has(t, "refuge", "sentier")) { t.ind.T -= 6; note("🫠 Tourisme −6 (ni refuge ni sentier)"); }
        break;
    }
    if (money) { t.budget += money; note(`${EVENTS[ev].emoji} ${money > 0 ? "+" : "−"}${Math.abs(money).toLocaleString("fr-FR")} €`); }
    tr.eventMoney = money;
    // 5. bornes
    for (const k of INDICATORS) t.ind[k] = clamp(t.ind[k]);
    t.budget = Math.max(0, t.budget);
  }
  // 6. profils d'habitants : chacun choisit une commune qui a ce qu'il cherche et des places (meilleur bien-être d'abord)
  const profiles = currentProfiles(r);
  const rng = seeded(r.seed + r.round * 7919);
  const settled: (string | null)[] = [];
  for (const prof of profiles) {
    const P = PROFILES[prof];
    const draw = new Map(r.teams.map((t) => [t.id, rng()]));
    const cands = r.teams.filter((t) => fitsProfile(t, prof)).sort((a, b) => b.ind.Q - a.ind.Q || a.population - b.population || draw.get(a.id)! - draw.get(b.id)!);
    const to = cands[0] ?? null;
    settled.push(to?.id ?? null);
    if (to) {
      to.population += P.people;
      const tr = pending.find((x) => x.teamId === to.id)!;
      tr.popGain += P.people;
      tr.welcomed = true;
      tr.notes.push(`${P.emoji} ${P.name} s'installe (+${P.people} habitants)`);
      say(r, `${P.emoji} ${P.name} s'installe à ${to.symbol} ${to.name} (+${P.people} habitants).`);
    } else say(r, `${P.emoji} ${P.name} ne trouve aucune commune qui lui convient.`);
  }
  // 7. score et journal de manche
  for (const t of r.teams) {
    t.score = scoreOf(t);
    const tr = pending.find((x) => x.teamId === t.id)!;
    tr.ind = { ...t.ind };
    tr.budget = t.budget;
    tr.population = t.population;
    tr.score = t.score;
  }
  r.rounds.push({ round: r.round, event: ev, profiles, settled, teams: pending });
  r.pending = null;
}

/** Score : moyenne des 4 jauges + 1 point tous les 5 nouveaux habitants (non arrondi : on arrondit à l'affichage). */
export function scoreOf(t: Pick<Team, "ind" | "population">) {
  const mean = INDICATORS.reduce((s, k) => s + clamp(t.ind[k]), 0) / INDICATORS.length;
  return mean + Math.max(0, t.population - RULES.startPopulation) / RULES.newcomersPerPoint;
}

const EPS = 1e-9;
/** Classement : score, puis environnement, puis qualité de vie ; à égalité parfaite, victoire partagée. */
export function rank(teams: Team[]) {
  const cmp = (a: Team, b: Team) =>
    Math.abs(b.score - a.score) > EPS ? b.score - a.score : b.ind.N !== a.ind.N ? b.ind.N - a.ind.N : b.ind.Q - a.ind.Q;
  const sorted = [...teams].sort(cmp);
  const best = sorted[0];
  return { order: sorted.map((t) => t.id), winners: sorted.filter((t) => cmp(t, best) === 0).map((t) => t.id) };
}

function finish(r: Room) {
  const { order, winners } = rank(r.teams);
  r.ranking = order;
  r.winners = winners;
  r.phase = "end";
  r.phaseEndsAt = null;
  r.paused = null;
  const names = winners.map((id) => teamOf(r, id)!).map((t) => `${t.symbol} ${t.name}`);
  say(r, `🏆 ${names.join(" et ")} ${names.length > 1 ? "remportent" : "remporte"} la partie !`);
}

/* ------------------------------ temps et IA ------------------------------ */

/** Plan aléatoire et valide pour un joueur virtuel. */
function botPlan(t: Team, rng: Rng): Purchase[] | null {
  const free = t.slots.filter((b) => !b).length;
  const n = Math.min(free, rng() < 0.5 ? 1 : 2);
  const options = buildingsFor(t.territory);
  for (let tries = 0; tries < 20 && n > 0; tries++) {
    const plan = placeBuildings(t, Array.from({ length: n }, () => options[Math.floor(rng() * options.length)]));
    if (!planError(t, plan)) return plan;
  }
  return null;
}

function runBots(r: Room, now: number): boolean {
  let changed = false;
  for (const p of r.players) {
    if (!p.bot || !p.teamId) continue;
    const t = teamOf(r, p.teamId)!;
    if (r.phase === "discussion" && !r.proposals.some((x) => x.playerId === p.id) && Math.random() < 0.6) {
      const plan = botPlan(t, Math.random);
      if (plan) {
        submitPlan(r, p.id, plan.map((x) => x.b), now);
        changed = true;
      }
    }
    if (r.phase === "vote" && !r.votes[p.id]) {
      const opts = ["none", ...r.proposals.filter((x) => x.teamId === p.teamId).map((x) => x.id)];
      vote(r, p.id, opts[Math.floor(Math.random() * opts.length)], now);
      changed = true;
    }
  }
  return changed;
}

/** Fait avancer la partie selon l'horloge (appelé à chaque lecture et action). */
export function advance(r: Room, now = Date.now()): boolean {
  let changed = false;
  // salle créée avant les territoires : campagne par défaut
  for (const t of r.teams)
    if (!t.territory) {
      t.territory = "campagne";
      for (const k of INDICATORS) t.ind[k] ??= TERRITORIES.campagne.start[k];
      changed = true;
    }
  r.profileDeck ??= [];
  for (let guard = 0; guard < 20; guard++) {
    if (r.phase === "lobby" || r.phase === "end" || r.paused !== null) break;
    if ((r.phase === "discussion" || r.phase === "vote") && r.players.some((p) => p.bot) && runBots(r, now)) changed = true;
    if (r.phaseEndsAt === null || now < r.phaseEndsAt) break;
    // salle restée sans lecture un moment : la phase suivante part de maintenant (pas de rafale de phases)
    const at = Math.max(r.phaseEndsAt, now - 1500);
    switch (r.phase) {
      case "event":
        enter(r, "discussion", at);
        break;
      case "discussion":
        enter(r, "vote", at);
        break;
      case "vote":
        resolveBuild(r);
        enter(r, "build", at);
        break;
      case "build":
        resolveSummary(r);
        enter(r, "summary", at);
        break;
      case "summary":
        if (r.round >= r.settings.rounds) finish(r);
        else nextRound(r, at);
        break;
    }
    changed = true;
  }
  return changed;
}

/* ------------------------------ commandes du formateur ------------------------------ */

export function pause(r: Room, now = Date.now()) {
  if (r.phase === "lobby" || r.phase === "end") throw new GameError("Aucune partie en cours.");
  if (r.paused !== null) return;
  r.paused = Math.max(0, (r.phaseEndsAt ?? now) - now);
  r.phaseEndsAt = null;
  say(r, "⏸️ Pause.");
}

export function resume(r: Room, now = Date.now()) {
  if (r.paused === null) return;
  r.phaseEndsAt = now + r.paused;
  r.paused = null;
  say(r, "▶️ Reprise.");
}

/** Termine la phase en cours tout de suite. */
export function skipPhase(r: Room, now = Date.now()) {
  if (r.phase === "lobby" || r.phase === "end") throw new GameError("Aucune partie en cours.");
  if (r.paused !== null) resume(r, now);
  r.phaseEndsAt = now;
  advance(r, now);
}

/** Ajoute du temps à la phase en cours. */
export function extend(r: Room, seconds: number, now = Date.now()) {
  if (r.phase === "lobby" || r.phase === "end") throw new GameError("Aucune partie en cours.");
  const ms = Math.max(5, Math.min(300, Math.floor(seconds) || 30)) * 1000;
  if (r.paused !== null) r.paused += ms;
  else r.phaseEndsAt = Math.max(r.phaseEndsAt ?? now, now) + ms;
}

/** Arrête la partie maintenant et affiche le classement. */
export function endGame(r: Room) {
  if (r.phase === "lobby" || r.phase === "end") throw new GameError("Aucune partie en cours.");
  if (r.pending) resolveSummary(r); // achats déjà payés : on termine proprement la manche
  finish(r);
}

export function kick(r: Room, id: string, now = Date.now()) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  r.players = r.players.filter((x) => x.id !== id);
  const gone = new Set(r.proposals.filter((x) => x.playerId === id).map((x) => x.id));
  r.proposals = r.proposals.filter((x) => x.playerId !== id);
  delete r.votes[id];
  for (const [voter, choice] of Object.entries(r.votes)) if (gone.has(choice)) delete r.votes[voter];
  if (r.phase !== "lobby" && r.phase !== "end") say(r, `🚪 ${p.name} quitte la partie.`);
  if (r.phase === "vote" && r.players.every((x) => !x.teamId || r.votes[x.id])) r.phaseEndsAt = Math.min(r.phaseEndsAt ?? now, now);
}

/* ------------------------------ vues ------------------------------ */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase });

/**
 * Vue d'une salle. Les plans et les votes ne sont visibles que dans l'équipe (et par le formateur) ;
 * l'écran projeté ne voit que le nombre de votes reçus.
 */
export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId);
  const canSee = (teamId: string) => admin || me?.teamId === teamId;
  const nameOfP = (id: string) => find(r, id)?.name ?? "?";
  return {
    id: r.id,
    name: r.name,
    maxPlayers: r.maxPlayers,
    autoStart: r.autoStart,
    settings: r.settings,
    phase: r.phase,
    round: r.round,
    phaseEndsAt: r.phaseEndsAt,
    paused: r.paused,
    serverNow: Date.now(),
    event: currentEvent(r),
    profiles: currentProfiles(r),
    teams: r.teams.map((t) => ({
      ...t,
      ind: Object.fromEntries(INDICATORS.map((k) => [k, clamp(t.ind[k])])) as Record<Ind, number>,
      capacity: capacityOf(t),
      members: members(r, t.id).map((p) => p.id),
      voted: members(r, t.id).filter((p) => r.votes[p.id]).length,
      plans: r.proposals.filter((x) => x.teamId === t.id).length,
    })),
    players: r.players.map((p) => ({ id: p.id, name: p.name, look: p.look ?? null, teamId: p.teamId, bot: !!p.bot })),
    proposals: r.proposals
      .filter((x) => canSee(x.teamId))
      .map((x) => ({
        id: x.id,
        teamId: x.teamId,
        playerId: x.playerId,
        author: nameOfP(x.playerId),
        purchases: x.purchases,
        cost: planCost(x.purchases),
        votes: Object.values(r.votes).filter((v) => v === x.id).length,
      })),
    /** votes « ne rien acheter » de chaque équipe visible */
    noneVotes: Object.fromEntries(r.teams.filter((t) => canSee(t.id)).map((t) => [t.id, members(r, t.id).filter((p) => r.votes[p.id] === "none").length])),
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
