/**
 * « Rural Empire » : chaque équipe dirige une commune rurale fictive (cahier des charges V1).
 * Le serveur est seul juge : budgets, plans, votes, phases, événements et scores sont calculés ici.
 *
 * Choix d'implémentation (points non précisés par le cahier des charges) :
 *  - Les élèves se connectent avec leur compte (comme les autres jeux) ; chacun est placé dans
 *    l'équipe la moins nombreuse en arrivant, le formateur peut ensuite déplacer les élèves.
 *  - Un plan proposé contient 1 ou 2 bâtiments ; « ne rien acheter » est toujours proposé au vote
 *    (coût 0 : il l'emporte donc en cas d'égalité, règle « le moins cher d'abord »).
 *  - Un élève ne propose qu'un plan (il peut le modifier pendant la concertation) ; un plan
 *    modifié garde son rang de dépôt.
 *  - Le vote se termine dès que tous les élèves ont voté.
 *  - Les effets des bâtiments sont ajoutés une seule fois, à la construction ; les indicateurs
 *    sont bornés entre 0 et 100 au bilan (étape 5).
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";
import {
  BUILDINGS, BUILDING_IDS, COMMUNES, DEFAULT_DURATIONS, DEFAULT_ROUNDS, EVENTS, EVENT_IDS, INDICATORS, MAX_PLAYERS, MAX_TEAMS,
  MIN_PLAYERS, MIN_TEAMS, PROFILES, PROFILE_CYCLE, RULES,
  type BuildingId, type Durations, type EventId, type Ind, type ProfileId,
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

export type RoundLog = { round: number; event: EventId; profile: ProfileId; profileTo: string | null; teams: TeamRound[] };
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

function freshTeam(i: number, name?: string): Team {
  const c = COMMUNES[i % COMMUNES.length];
  return {
    id: `t${i + 1}`,
    name: name ?? c.name,
    color: c.color,
    symbol: c.symbol,
    budget: RULES.startBudget,
    population: RULES.startPopulation,
    ind: Object.fromEntries(INDICATORS.map((k) => [k, RULES.startIndicator])) as Record<Ind, number>,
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

/* ------------------------------ partie ------------------------------ */

export function startGame(r: Room, now = Date.now(), rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (r.players.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  if (r.players.length < r.teams.length) throw new GameError("Il faut au moins un élève par commune.");
  for (const p of r.players) if (!teamOf(r, p.teamId)) p.teamId = smallestTeam(r).id;
  if (r.teams.some((t) => members(r, t.id).length === 0)) autoTeams(r, rng);
  r.teams = r.teams.map((t, i) => ({ ...freshTeam(i, t.name), id: t.id }));
  for (const t of r.teams) t.score = scoreOf(t);
  r.seed = Math.floor(rng() * 2 ** 31);
  r.deck = shuffle(EVENT_IDS, seeded(r.seed)).slice(0, r.settings.rounds);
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
      r.players.push({ id: randomId(10, rng), token: randomId(24, rng), name: names.shift()!, teamId: t.id, joinedAt: now, bot: true });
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
  r.teams = r.teams.map((t, i) => ({ ...freshTeam(i, t.name), id: t.id }));
}

const dur = (r: Room, p: Phase) => (p === "lobby" || p === "end" ? 0 : r.settings.durations[p] * 1000);

function enter(r: Room, phase: Phase, now: number) {
  r.phase = phase;
  r.phaseEndsAt = now + dur(r, phase);
}

export const currentEvent = (r: Room): EventId | null => (r.round >= 1 ? r.deck[r.round - 1] ?? null : null);
export const currentProfile = (r: Room): ProfileId | null => (r.round >= 1 ? PROFILE_CYCLE[(r.round - 1) % PROFILE_CYCLE.length] : null);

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

/** Vérifie un plan pour une commune ; renvoie le message d'erreur ou null. */
export function planError(t: Team, purchases: unknown): string | null {
  if (!Array.isArray(purchases) || purchases.length < 1) return "Choisis au moins un bâtiment.";
  if (purchases.length > RULES.maxPurchases) return `Au maximum ${RULES.maxPurchases} bâtiments par manche.`;
  const seenSlots = new Set<number>();
  const seenUnique = new Set<BuildingId>();
  for (const raw of purchases as Purchase[]) {
    if (!raw || !BUILDING_IDS.includes(raw.b)) return "Bâtiment inconnu.";
    const b = BUILDINGS[raw.b];
    if (!Number.isInteger(raw.slot) || raw.slot < 0 || raw.slot >= RULES.slots) return "Emplacement invalide.";
    if (seenSlots.has(raw.slot)) return "Deux bâtiments ne peuvent pas aller sur le même emplacement.";
    seenSlots.add(raw.slot);
    if (t.slots[raw.slot]) return `L'emplacement ${raw.slot + 1} est déjà occupé.`;
    if (b.unique && (t.slots.includes(raw.b) || seenUnique.has(raw.b))) return `Une seule « ${b.name} » par commune.`;
    if (b.unique) seenUnique.add(raw.b);
  }
  if (planCost(purchases as Purchase[]) > t.budget) return "Budget insuffisant pour ce plan.";
  return null;
}

/** Un élève dépose (ou modifie) son plan pendant la concertation. */
export function submitPlan(r: Room, playerId: string, purchases: unknown, now = Date.now()) {
  if (r.phase !== "discussion") throw new GameError("Les plans se proposent pendant la concertation.");
  if (r.paused !== null) throw new GameError("La partie est en pause.");
  const p = find(r, playerId);
  const t = teamOf(r, p?.teamId);
  if (!p || !t) throw new GameError("Tu n'as pas d'équipe.");
  const err = planError(t, purchases);
  if (err) throw new GameError(err);
  const clean = (purchases as Purchase[]).map((x) => ({ b: x.b, slot: x.slot }));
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
export const capacityOf = (t: Team) => RULES.startCapacity + t.slots.reduce((s, b) => s + (b ? BUILDINGS[b].capacity ?? 0 : 0), 0);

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

/** Étapes 3 à 7 : revenus, carte événement, bornes, profil d'habitants, score. */
function resolveSummary(r: Room) {
  const ev = currentEvent(r)!;
  const pending = r.pending ?? r.teams.map((t) => ({ teamId: t.id, bought: [], winner: null, votes: 0, voters: 0, income: 0, eventMoney: 0, popGain: 0, welcomed: false, notes: [], ind: t.ind, budget: t.budget, population: t.population, score: t.score }) as TeamRound);
  for (const t of r.teams) {
    const tr = pending.find((x) => x.teamId === t.id)!;
    // 3. revenus (sécheresse : fermes à moitié)
    let income = RULES.baseIncome;
    for (const b of t.slots) if (b) income += b === "ferme" && ev === "secheresse" ? BUILDINGS[b].income / 2 : BUILDINGS[b].income;
    t.budget += income;
    tr.income = income;
    // 4. autres effets de la carte
    let money = 0;
    const note = (s: string) => tr.notes.push(s);
    switch (ev) {
      case "exode": {
        const add = Math.max(0, Math.min(20, capacityOf(t) - t.population));
        t.population += add;
        tr.popGain += add;
        note(add ? `🚚 +${add} habitants (exode urbain)` : "🚚 Plus de place pour accueillir de nouveaux habitants");
        break;
      }
      case "fibre":
        if (has(t, "fibre")) { t.ind.A += 8; note("📶 Accessibilité +8"); }
        break;
      case "tourisme":
        money = 5000 * countOf(t, "gite");
        break;
      case "commerce":
        if (!has(t, "boulangerie", "marche")) { t.ind.Q -= 10; note("🏚️ Qualité de vie -10 (ni boulangerie ni marché)"); }
        break;
      case "secheresse":
        if (has(t, "ferme")) note("🌵 Revenu des fermes divisé par deux");
        break;
      case "producteurs":
        money = 3000 * countOf(t, "ferme");
        break;
      case "mobilite":
        if (!has(t, "transport")) { t.ind.Q -= 5; note("🚗 Qualité de vie -5 (pas de transport collectif)"); }
        break;
      case "patrimoine":
        if (has(t, "parc", "sentier")) { t.ind.T += 8; note("🏰 Tourisme +8"); }
        break;
      case "transition":
        if (has(t, "eolienne", "parc")) money = 5000;
        break;
      case "soins":
        if (!has(t, "sante")) { t.ind.Q -= 5; note("🩺 Qualité de vie -5 (pas de maison de santé)"); }
        break;
    }
    if (money) { t.budget += money; note(`${EVENTS[ev].emoji} +${money.toLocaleString("fr-FR")} €`); }
    tr.eventMoney = money;
    // 5. bornes
    for (const k of INDICATORS) t.ind[k] = clamp(t.ind[k]);
    t.budget = Math.max(0, t.budget);
  }
  // 6. profil d'habitants
  const prof = currentProfile(r)!;
  const P = PROFILES[prof];
  const ok = (t: Team) => {
    if (capacityOf(t) - t.population < P.people) return false;
    switch (prof) {
      case "famille": return has(t, "ecole") && t.ind.Q >= 40;
      case "teletravail": return has(t, "fibre") && has(t, "coworking") && t.ind.A >= 40;
      case "artisan": return has(t, "toilettage", "veto") && t.ind.E >= 40;
      case "retraites": return has(t, "sante") && has(t, "boulangerie", "marche") && t.ind.S >= 40;
    }
  };
  const rng = seeded(r.seed + r.round * 7919);
  const draw = new Map(r.teams.map((t) => [t.id, rng()]));
  const cands = r.teams.filter(ok).sort((a, b) => b.ind[P.ind] - a.ind[P.ind] || a.population - b.population || draw.get(a.id)! - draw.get(b.id)!);
  const to = cands[0] ?? null;
  if (to) {
    to.population += P.people;
    const tr = pending.find((x) => x.teamId === to.id)!;
    tr.popGain += P.people;
    tr.welcomed = true;
    say(r, `${P.emoji} ${P.name} s'installe à ${to.symbol} ${to.name} (+${P.people} habitants).`);
  } else say(r, `${P.emoji} ${P.name} ne trouve aucune commune qui lui convient.`);
  // 7. score et journal de manche
  for (const t of r.teams) {
    t.score = scoreOf(t);
    const tr = pending.find((x) => x.teamId === t.id)!;
    tr.ind = { ...t.ind };
    tr.budget = t.budget;
    tr.population = t.population;
    tr.score = t.score;
  }
  r.rounds.push({ round: r.round, event: ev, profile: prof, profileTo: to?.id ?? null, teams: pending });
  r.pending = null;
}

/** Score territorial équilibré sur 100 (non arrondi : on arrondit seulement à l'affichage). */
export function scoreOf(t: Pick<Team, "ind" | "population" | "budget">) {
  const w = RULES.weights;
  const D = Math.min(100, Math.max(0, t.population - 100));
  const B = Math.min(100, t.budget / 1000);
  return w.Q * t.ind.Q + w.E * t.ind.E + w.N * t.ind.N + w.SA * ((t.ind.S + t.ind.A) / 2) + w.D * D + w.B * B;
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
  const free = t.slots.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
  const n = Math.min(free.length, rng() < 0.5 ? 1 : 2);
  for (let tries = 0; tries < 20 && n > 0; tries++) {
    const slots = shuffle(free, rng).slice(0, n);
    const plan = slots.map((slot) => ({ b: BUILDING_IDS[Math.floor(rng() * BUILDING_IDS.length)], slot }));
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
        submitPlan(r, p.id, plan, now);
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
    profile: currentProfile(r),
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
