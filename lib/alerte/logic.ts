/**
 * « Alerte au Val » — 2 à 4 joueurs, tous ensemble pour protéger la vallée (lib/alerte/data.ts).
 *
 *  - Chacun choisit son métier. À son tour : 4 actions (bouger, intervenir, donner une carte, construire un poste, trouver une solution).
 *  - Fin du tour : on pioche 2 cartes (7 au plus en main), puis des lieux s'aggravent. La météo annonce le prochain lieu touché.
 *  - Un lieu au niveau 3 qui s'aggrave déborde : un cœur de la vallée est perdu et tous ses voisins s'aggravent.
 *  - Une tempête dans la pioche : un lieu passe au niveau 3, les lieux déjà touchés reviennent, le rythme peut accélérer.
 *  - Une solution : 4 cartes du même matériel, d'un seul joueur, dans un poste. Ensuite, intervenir là-bas règle tout, et un quartier nettoyé est sauvé pour de bon.
 *  - Les 4 solutions trouvées : victoire de tous. Plus de cœur, ou plus de cartes : défaite de tous.
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import { speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { BOOST_IDS, BOOSTS, DANGERS, GEAR_COPIES, JOB_IDS, JOBS, KINDS, LEVEL_IDS, LEVELS, NEAR, PLACES, type BoostId, type JobId, type Kind, type LevelId, type Txt } from "./data.ts";

export * from "./data.ts";
export const MIN_PLAYERS = 2, MAX_PLAYERS = 4;
export const ACTIONS = 4, DRAW = 2, HAND_MAX = 7, MAX = 3, NEED = 4, POSTS = 5, HOME = "village";
export const TURN_MS = 90_000, BOT_DELAY_MS = 1500;
/** Bulletin d'alerte : l'écran le montre NEWS_SHOW_MS avant ses effets ; le temps du tour et les robots attendent NEWS_MS. */
export const NEWS_MS = 5200, NEWS_SHOW_MS = 4500;
export const BOT_NAMES = ["Robot Max", "Robot Ada", "Robot Léo"];

export type Player = {
  look?: AvatarConfig | null; id: string; token: string; name: string; joinedAt: number;
  job: JobId | null; at: string; hand: string[];
  /** dangers réglés, solutions trouvées */
  fixed: number; solved: number; wins: number; away?: boolean; bot?: boolean; staff?: boolean;
};
export type Phase = "lobby" | "pick" | "play" | "end";
/** Ce qui s'est passé entre deux tours : lieux touchés (`to` : niveau atteint, `over` : a débordé, `safe` : protégé). */
export type Hit = { place: string; to: number; over: boolean; safe: boolean };
export type News = { n: number; storms: number; hits: Hit[]; calm: boolean; by: string };
export type Room = {
  id: string; name: string; maxPlayers: number; autoStart: boolean; fill: boolean; level: LevelId; speed?: Speed;
  phase: Phase; players: Player[]; order: string[]; turnIdx: number; turns: number;
  /** actions restantes ; premier pas gratuit encore disponible ; doit jeter des cartes avant la fin du tour */
  left: number; free: boolean; drop: boolean; calm: boolean;
  /** tempêtes piochées ce tour : elles éclatent avec les alertes, jamais avant le bulletin */
  pending: number;
  danger: Record<string, number>; posts: string[]; solved: Kind[]; safe: Kind[]; hearts: number; storms: number; drawn: number;
  deck: string[]; trash: string[]; alerts: string[]; past: string[]; news: News | null;
  actBy: number | null; lastActionAt: number; log: Txt[]; logged: number;
  won: boolean; why: "solved" | "hearts" | "deck" | null; gamesPlayed: number; solo?: boolean;
  chat?: import("../chat.ts").ChatMessage[]; createdAt: number; updatedAt: number;
};
type Rng = () => number;

/** « feu3 » → « feu » ; les coups de pouce n'ont pas de numéro. */
export const gearOf = (card: string): Kind | null => { const k = card.replace(/\d+$/, "") as Kind; return KINDS.includes(k) ? k : null; };
const levelOf = (x: unknown): LevelId => (LEVEL_IDS.includes(x as LevelId) ? (x as LevelId) : "calme");
const FRESH = () => ({ job: null as JobId | null, at: HOME, hand: [] as string[], fixed: 0, solved: 0, away: false });
const EMPTY = () => ({
  order: [] as string[], turnIdx: 0, turns: 0, left: ACTIONS, free: false, drop: false, calm: false, pending: 0, danger: {} as Record<string, number>, posts: [HOME], solved: [] as Kind[], safe: [] as Kind[],
  hearts: 0, storms: 0, drawn: 0, deck: [] as string[], trash: [] as string[], alerts: [] as string[], past: [] as string[], news: null, actBy: null, log: [] as Txt[], logged: 0, won: false, why: null,
});

export function createRoom(o: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; fill?: boolean; level?: unknown }): Room {
  const name = o.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(o.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS)) throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const now = Date.now();
  return { id: randomId(8), name, maxPlayers, autoStart: o.autoStart ?? true, fill: !!o.fill, level: levelOf(o.level), speed: speedOf(o.speed), phase: "lobby", players: [], ...EMPTY(), lastActionAt: now, gamesPlayed: 0, createdAt: now, updatedAt: now };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const must = (r: Room, id: string) => find(r, id)!;
const playing = (r: Room) => r.phase === "play" || r.phase === "pick";
/** joueur dont c'est le tour (null pendant le choix des métiers : tous choisissent en même temps) */
export const currentId = (r: Room) => (r.phase === "play" ? (r.order[r.turnIdx] ?? null) : null);
const say = (r: Room, fr: string, en: string) => {
  r.log.push([fr, en]);
  r.logged++;
  if (r.log.length > 60) r.log.shift();
};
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
  if (r.fill && !r.solo) for (let i = 0; r.players.length < r.maxPlayers; i++) r.players.push(newPlayer(BOT_NAMES[i], rng, true));
  for (const p of r.players) Object.assign(p, FRESH());
  Object.assign(r, EMPTY(), { phase: "pick", gamesPlayed: r.gamesPlayed + 1, lastActionAt: now, actBy: now + turnMs(r, TURN_MS) });
}

/** Choisir son métier ; quand tous les vrais joueurs ont choisi, les robots prennent les autres et la partie commence. */
export function pick(r: Room, id: string, j: unknown, now = Date.now(), rng: Rng = Math.random) {
  const p = find(r, id);
  if (r.phase !== "pick" || !p) throw new GameError("Ce n'est pas le moment.");
  if (!JOB_IDS.includes(j as JobId)) throw new GameError("Métier inconnu.");
  if (r.players.some((x) => x.id !== id && x.job === j)) throw new GameError("Ce métier est déjà pris.");
  p.job = j as JobId;
  if (r.players.every((x) => x.bot || x.job)) begin(r, now, rng);
}
function begin(r: Room, now: number, rng: Rng) {
  const L = LEVELS[r.level];
  for (const p of r.players) p.job ??= shuffle(JOB_IDS.filter((j) => !r.players.some((x) => x.job === j)), rng)[0];
  const cards = shuffle([...KINDS.flatMap((k) => Array.from({ length: GEAR_COPIES }, (_, i) => `${k}${i + 1}`)), ...BOOST_IDS], rng);
  for (const p of r.players) p.hand = cards.splice(0, r.players.length === 2 ? 4 : 3);
  // une tempête dans chaque part de la pioche : jamais deux tout de suite au début
  const size = cards.length / L.storms;
  r.deck = Array.from({ length: L.storms }, (_, i) => shuffle([...cards.slice(Math.round(i * size), Math.round((i + 1) * size)), `storm${i + 1}`], rng)).flat();
  r.alerts = shuffle(Object.keys(PLACES).filter((p) => p !== HOME), rng);
  for (const n of L.start) {
    const p = r.alerts.shift()!;
    r.danger[p] = n;
    r.past.push(p);
  }
  r.hearts = L.hearts;
  r.order = shuffle(r.players.map((p) => p.id), rng);
  r.phase = "play";
  say(r, "📻 Alerte dans le Val ! Trouvez les 4 solutions, tous ensemble.", "📻 Alert in the valley! Find the 4 solutions, all together.");
  startTurn(r, now);
}
function startTurn(r: Room, now: number) {
  const p = must(r, r.order[r.turnIdx]);
  Object.assign(r, { left: ACTIONS, free: p.job === "meca", drop: false, calm: false, pending: 0, lastActionAt: now, actBy: now + turnMs(r, TURN_MS) });
}
function finish(r: Room, won: boolean, why: Room["why"]) {
  Object.assign(r, { phase: "end", won, why, actBy: null });
  if (won) r.players.forEach((p) => p.wins++);
  if (won) say(r, "🌈 Les 4 solutions sont trouvées : le Val est sauvé !", "🌈 All 4 solutions are found: the valley is safe!");
  else if (why === "hearts") say(r, "💔 Trop de débordements : le Val est submergé…", "💔 Too many overflows: the valley is overwhelmed…");
  else say(r, "📦 Plus de cartes : la saison est finie…", "📦 No cards left: the season is over…");
}

/* ------------------------------- les alertes ------------------------------- */

/** Alertes à la fin d'un tour, en ce moment. */
export const rateOf = (r: Pick<Room, "level" | "storms">) => { const l = LEVELS[r.level].rate; return l[Math.min(r.storms, l.length - 1)]; };
/** Lieu où rien ne peut arriver : quartier sauvé, ou Tom à côté. */
export function shielded(r: Pick<Room, "players" | "safe">, place: string) {
  const k = PLACES[place].kind, v = r.players.find((p) => p.job === "veto");
  return !k || r.safe.includes(k) || (!!v && (v.at === place || NEAR[v.at].includes(place)));
}
/** Un lieu s'aggrave de `n` ; au-delà de 3 il déborde chez ses voisins (chaque lieu une fois par alerte). */
function worsen(r: Room, place: string, n: number, hits: Hit[]) {
  const done = new Set<string>(), queue: [string, number][] = [[place, n]];
  while (queue.length) {
    const [p, k] = queue.shift()!;
    if (!PLACES[p].kind || done.has(p)) continue;
    if (shielded(r, p)) { hits.push({ place: p, to: r.danger[p] ?? 0, over: false, safe: true }); done.add(p); continue; }
    const v = (r.danger[p] ?? 0) + k;
    r.danger[p] = Math.min(MAX, v);
    hits.push({ place: p, to: r.danger[p], over: v > MAX, safe: false });
    if (v <= MAX) continue;
    done.add(p);
    r.hearts = Math.max(0, r.hearts - 1);
    say(r, `💥 ${PLACES[p].name[0]} déborde chez ses voisins !`, `💥 ${PLACES[p].name[1]} overflows to its neighbours!`);
    queue.push(...NEAR[p].map((x): [string, number] => [x, 1]));
  }
}
function nextAlert(r: Room, rng: Rng) {
  if (!r.alerts.length) { r.alerts = shuffle(r.past, rng); r.past = []; }
  const p = r.alerts.shift()!;
  r.past.push(p);
  return p;
}
function storm(r: Room, hits: Hit[], rng: Rng) {
  r.storms++;
  say(r, "⛈️ Tempête ! Les lieux déjà touchés vont l'être à nouveau.", "⛈️ Storm! Places already hit will be hit again.");
  if (!r.alerts.length) { r.alerts = shuffle(r.past, rng); r.past = []; }
  const p = r.alerts.pop()!;
  r.past.push(p);
  worsen(r, p, MAX, hits);
  r.alerts = [...shuffle(r.past, rng), ...r.alerts];
  r.past = [];
}

/* --------------------------------- jouer --------------------------------- */

function turnOf(r: Room, id: string, cost = 0) {
  if (r.phase !== "play") throw new GameError("Ce n'est pas le moment.");
  if (currentId(r) !== id) throw new GameError("Ce n'est pas ton tour.");
  if (r.drop) throw new GameError("Jette d'abord des cartes.");
  if (r.left < cost) throw new GameError("Tu n'as plus assez d'actions.");
  return must(r, id);
}
/** Nombre de pas depuis `from` vers chaque lieu ; d'un poste à un autre poste : 1 pas. */
export function steps(posts: string[], from: string) {
  const d: Record<string, number> = { [from]: 0 }, q = [from];
  for (let p; (p = q.shift()); ) for (const x of [...NEAR[p], ...(posts.includes(p) ? posts : [])]) if (d[x] === undefined) { d[x] = d[p] + 1; q.push(x); }
  return d;
}
/** Prix en actions pour aller dans un lieu. */
export const moveCost = (r: Pick<Room, "posts" | "free">, from: string, to: string) => Math.max(0, steps(r.posts, from)[to] - (r.free ? 1 : 0));
export function move(r: Room, id: string, to: unknown, now = Date.now()) {
  const p = turnOf(r, id);
  if (!Object.hasOwn(PLACES, String(to)) || to === p.at) throw new GameError("Choisis un autre lieu.");
  const cost = moveCost(r, p.at, to as string);
  if (cost > r.left) throw new GameError("C'est trop loin pour ce tour.");
  r.left -= cost;
  r.free = false;
  p.at = to as string;
  r.lastActionAt = now;
  say(r, `👣 ${p.name} va : ${PLACES[p.at].name[0]}.`, `👣 ${p.name} goes to: ${PLACES[p.at].name[1]}.`);
}
/** Un quartier dont la solution est trouvée et qui n'a plus aucun danger est sauvé pour de bon. */
function secure(r: Room) {
  for (const k of r.solved)
    if (!r.safe.includes(k) && Object.keys(PLACES).every((p) => PLACES[p].kind !== k || !r.danger[p])) {
      r.safe.push(k);
      say(r, `🛡️ Plus aucun danger « ${DANGERS[k].name[0]} » : ce quartier est sauvé pour de bon.`, `🛡️ No more “${DANGERS[k].name[1]}” danger: this area is safe for good.`);
    }
}
function clear(r: Room, p: Player, place: string, n: number) {
  const k = Math.min(n, r.danger[place] ?? 0);
  r.danger[place] -= k;
  p.fixed += k;
  secure(r);
}
export function treat(r: Room, id: string, now = Date.now()) {
  const p = turnOf(r, id, 1), kind = PLACES[p.at].kind;
  if (!r.danger[p.at]) throw new GameError("Il n'y a aucun danger ici.");
  r.left--;
  r.lastActionAt = now;
  say(r, `🛠️ ${p.name} intervient : ${PLACES[p.at].name[0]}.`, `🛠️ ${p.name} steps in: ${PLACES[p.at].name[1]}.`);
  clear(r, p, p.at, p.job === "pompier" || r.solved.includes(kind!) ? MAX : 1);
}
export const needFor = (p: Pick<Player, "job">) => NEED - (p.job === "agro" ? 1 : 0);
export function solve(r: Room, id: string, k: unknown, now = Date.now()) {
  const p = turnOf(r, id, 1);
  if (!KINDS.includes(k as Kind) || r.solved.includes(k as Kind)) throw new GameError("Cette solution est déjà trouvée.");
  if (!r.posts.includes(p.at)) throw new GameError("Il faut être dans un poste.");
  const cards = p.hand.filter((c) => gearOf(c) === k).slice(0, needFor(p));
  if (cards.length < needFor(p)) throw new GameError("Tu n'as pas assez de cartes de ce matériel.");
  p.hand = p.hand.filter((c) => !cards.includes(c));
  r.trash.push(...cards);
  r.left--;
  r.lastActionAt = now;
  p.solved++;
  r.solved.push(k as Kind);
  const d = DANGERS[k as Kind];
  say(r, `💡 ${p.name} trouve une solution : ${d.plan[0]} !`, `💡 ${p.name} finds a solution: ${d.plan[1]}!`);
  if (r.solved.length === KINDS.length) return finish(r, true, "solved");
  secure(r);
}
function canBuild(r: Room, p: Player) {
  if (r.posts.includes(p.at)) throw new GameError("Il y a déjà un poste ici.");
  if (r.posts.length >= POSTS) throw new GameError(`Il y a déjà ${POSTS} postes.`);
}
/** Construire un poste : une carte de matériel au choix (gratuit pour Rose). */
export function build(r: Room, id: string, card: unknown, now = Date.now()) {
  const p = turnOf(r, id, 1);
  canBuild(r, p);
  if (p.job !== "macon") {
    if (!p.hand.includes(card as string) || !gearOf(card as string)) throw new GameError("Choisis une carte de matériel à dépenser.");
    p.hand = p.hand.filter((c) => c !== card);
    r.trash.push(card as string);
  }
  r.left--;
  r.lastActionAt = now;
  r.posts.push(p.at);
  say(r, `🏠 ${p.name} construit un poste : ${PLACES[p.at].name[0]}.`, `🏠 ${p.name} builds a station: ${PLACES[p.at].name[1]}.`);
}
export function give(r: Room, id: string, card: unknown, to: unknown, now = Date.now()) {
  const p = turnOf(r, id, 1), q = find(r, String(to));
  if (!q || q === p) throw new GameError("Choisis un camarade.");
  if (!p.hand.includes(card as string)) throw new GameError("Cette carte n'est pas dans ta main.");
  if (q.at !== p.at && p.job !== "facteur") throw new GameError("Il faut être au même endroit.");
  if (q.hand.length >= HAND_MAX) throw new GameError("Sa main est pleine.");
  p.hand = p.hand.filter((c) => c !== card);
  q.hand.push(card as string);
  r.left--;
  r.lastActionAt = now;
  const k = gearOf(card as string), n = k ? DANGERS[k].gear : BOOSTS[card as BoostId].name;
  say(r, `🤝 ${p.name} donne « ${n[0]} » à ${q.name}.`, `🤝 ${p.name} gives “${n[1]}” to ${q.name}.`);
}
/** Coup de pouce : ne coûte pas d'action. */
export function use(r: Room, id: string, card: unknown, place?: unknown, now = Date.now()) {
  const p = turnOf(r, id), b = BOOST_IDS.find((x) => x === card);
  if (!b || !p.hand.includes(b)) throw new GameError("Cette carte n'est pas dans ta main.");
  const where = String(place), ok = Object.hasOwn(PLACES, where);
  if (b === "helico") { if (!ok || where === p.at) throw new GameError("Choisis un autre lieu."); p.at = where; }
  else if (b === "renfort") { if (!ok || !r.danger[where]) throw new GameError("Il n'y a aucun danger ici."); clear(r, p, where, MAX); }
  else if (b === "chantier") { canBuild(r, p); r.posts.push(p.at); }
  else if (b === "repit") r.calm = true;
  p.hand = p.hand.filter((c) => c !== b);
  r.trash.push(b);
  // le colis ne contient jamais de tempête : elle reste à sa place dans la pioche
  if (b === "colis") for (let i = 0; i < 2; i++) { const j = r.deck.findIndex((c) => !c.startsWith("storm")); if (j >= 0) p.hand.push(...r.deck.splice(j, 1)); }
  r.lastActionAt = now;
  say(r, `${BOOSTS[b].e} ${p.name} joue « ${BOOSTS[b].name[0]} ».`, `${BOOSTS[b].e} ${p.name} plays “${BOOSTS[b].name[1]}”.`);
}

/** Fin du tour : 2 cartes, puis les alertes (après avoir jeté les cartes en trop). */
export function endTurn(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id);
  for (let i = 0; i < DRAW; i++) {
    const c = r.deck.shift();
    if (!c) return finish(r, false, "deck");
    r.drawn++;
    if (c.startsWith("storm")) r.pending++;
    else p.hand.push(c);
  }
  r.left = 0;
  if (p.hand.length > HAND_MAX) {
    r.drop = true;
    r.lastActionAt = now;
    r.actBy = now + turnMs(r, TURN_MS);
    return;
  }
  aftermath(r, now, rng);
}
function aftermath(r: Room, now: number, rng: Rng) {
  const news: News = { n: (r.news?.n ?? 0) + 1, storms: r.pending, hits: [], calm: r.calm, by: r.order[r.turnIdx] };
  r.news = news;
  for (let i = r.pending; i > 0; i--) {
    storm(r, news.hits, rng);
    if (!r.hearts) return finish(r, false, "hearts");
  }
  if (!r.calm) for (let i = rateOf(r); i > 0; i--) {
    const p = nextAlert(r, rng);
    say(r, `📻 Alerte : ${PLACES[p].name[0]}.`, `📻 Alert: ${PLACES[p].name[1]}.`);
    worsen(r, p, 1, news.hits);
    if (!r.hearts) return finish(r, false, "hearts");
  }
  if (!r.alerts.length) { r.alerts = shuffle(r.past, rng); r.past = []; }
  r.turnIdx = (r.turnIdx + 1) % r.order.length;
  r.turns++;
  startTurn(r, now + NEWS_MS);
}
/** Jeter une carte en trop. */
export function drop(r: Room, id: string, card: unknown, now = Date.now(), rng: Rng = Math.random) {
  const p = find(r, id);
  if (!p || currentId(r) !== id || !r.drop) throw new GameError("Ce n'est pas le moment.");
  if (!p.hand.includes(card as string)) throw new GameError("Cette carte n'est pas dans ta main.");
  p.hand = p.hand.filter((c) => c !== card);
  r.trash.push(card as string);
  r.lastActionAt = now;
  if (p.hand.length <= HAND_MAX) aftermath(r, now, rng);
}

/* ------------------------ robots, temps et conseils ------------------------ */

export type Move = { a: "move"; to: string; why?: string } | { a: "treat" } | { a: "solve"; kind: Kind } | { a: "build"; card: string | null } | { a: "give"; card: string; to: string }
  | { a: "use"; card: BoostId; place?: string } | { a: "drop"; card: string } | { a: "end" };
const countOf = (p: Pick<Player, "hand">, k: Kind) => p.hand.filter((c) => gearOf(c) === k).length;
/** Pour chaque solution à trouver : qui devrait rassembler les cartes (le plus avancé, l'agronome d'abord à égalité). */
function collector(r: Room, k: Kind) {
  return [...r.players].sort((a, b) => (countOf(b, k) - needFor(b)) - (countOf(a, k) - needFor(a)) || a.hand.length - b.hand.length || a.id.localeCompare(b.id))[0];
}
/** Le coup que jouerait un robot : aussi le conseil 💡 donné au joueur. */
export function bestMove(r: Room, p: Player): Move {
  const open = KINDS.filter((k) => !r.solved.includes(k));
  if (r.drop) {
    const value = (c: string) => { const k = gearOf(c); return !k ? 5 : r.solved.includes(k) ? -9 : countOf(p, k) + (collector(r, k) === p ? 2 : 0); };
    return { a: "drop", card: [...p.hand].sort((a, b) => value(a) - value(b))[0] };
  }
  const d = steps(r.posts, p.at), cost = (x: string) => Math.max(0, d[x] - (r.free ? 1 : 0)), level = (x: string) => r.danger[x] ?? 0;
  const has = (b: BoostId) => p.hand.includes(b), full = p.hand.length >= HAND_MAX - 1;
  const danger = Object.keys(PLACES).filter((x) => level(x) && !shielded(r, x));
  const critical = danger.filter((x) => level(x) === MAX);
  const post = [...r.posts].sort((a, b) => d[a] - d[b])[0], ready = open.find((k) => countOf(p, k) >= needFor(p));
  if (ready) {
    if (r.left && d[post] === 0) return { a: "solve", kind: ready };
    if (cost(post) + 1 <= r.left) return { a: "move", to: post };
    if (r.left && has("chantier") && r.posts.length < POSTS) return { a: "use", card: "chantier" };
    if (r.left && has("helico")) return { a: "use", card: "helico", place: post };
  }
  if (has("colis") && p.hand.length <= HAND_MAX - 3) return { a: "use", card: "colis" };
  if (has("renfort") && critical.length && (critical.length > 1 || full || r.hearts <= 3)) {
    const far = [...critical].sort((a, b) => NEAR[b].filter((x) => level(x) === MAX).length - NEAR[a].filter((x) => level(x) === MAX).length || d[b] - d[a])[0];
    return { a: "use", card: "renfort", place: far };
  }
  if (r.left) {
    if (level(p.at) === MAX || (level(p.at) && (p.job === "pompier" || r.solved.includes(PLACES[p.at].kind!)) && level(p.at) > 1)) return { a: "treat" };
    // donner une carte utile à celui qui rassemble
    for (const k of open) {
      const c = collector(r, k), card = p.hand.find((x) => gearOf(x) === k);
      if (card && c !== p && (c.at === p.at || p.job === "facteur") && c.hand.length < HAND_MAX && countOf(c, k) >= 1 && countOf(c, k) < needFor(c)) return { a: "give", card, to: c.id };
    }
    const reach = critical.filter((x) => cost(x) < r.left).sort((a, b) => (a === r.alerts[0] ? -1 : 0) - (b === r.alerts[0] ? -1 : 0) || cost(a) - cost(b));
    if (reach.length) return { a: "move", to: reach[0] };
    if (level(p.at) > 1) return { a: "treat" };
    // un poste au loin raccourcit les trajets
    const spare = p.hand.find((c) => { const k = gearOf(c); return k && r.solved.includes(k); });
    if (r.posts.length < 4 && Math.min(...r.posts.map((x) => steps([], x)[p.at])) >= 2 && (p.job === "macon" || spare)) return { a: "build", card: p.job === "macon" ? null : spare! };
    // apporter la carte qui manque
    if (!critical.length || r.hearts > 3) {
      const trips = open.flatMap((k) => { const c = collector(r, k); return c !== p && countOf(p, k) && countOf(c, k) + countOf(p, k) >= needFor(c) && c.hand.length < HAND_MAX && p.job !== "facteur" ? [c.at] : []; }).filter((x) => x !== p.at && cost(x) < r.left).sort((a, b) => cost(a) - cost(b));
      if (trips.length) return { a: "move", to: trips[0] };
      if (ready && cost(post) <= r.left && post !== p.at) return { a: "move", to: post };
    }
    if (level(p.at)) return { a: "treat" };
    const next = danger.filter((x) => cost(x) < r.left).sort((a, b) => level(b) - level(a) || cost(a) - cost(b));
    if (next.length) return { a: "move", to: next[0] };
    // rien à portée : se rapprocher du plus grave
    const far = [...danger].sort((a, b) => level(b) - level(a) || d[a] - d[b])[0];
    if (far) {
      const from = steps(r.posts, far), way = Object.keys(PLACES).filter((x) => x !== p.at && cost(x) <= r.left && from[x] < d[far]).sort((a, b) => from[a] - from[b] || cost(a) - cost(b));
      if (way.length) return { a: "move", to: way[0] };
    }
  }
  if (has("repit") && !r.calm && (critical.length > 1 || (critical.length && r.hearts <= 3) || full)) return { a: "use", card: "repit" };
  return { a: "end" };
}
export function doMove(r: Room, id: string, m: Move, now = Date.now(), rng: Rng = Math.random) {
  if (m.a === "move") move(r, id, m.to, now);
  else if (m.a === "treat") treat(r, id, now);
  else if (m.a === "solve") solve(r, id, m.kind, now);
  else if (m.a === "build") build(r, id, m.card, now);
  else if (m.a === "give") give(r, id, m.card, m.to, now);
  else if (m.a === "use") use(r, id, m.card, m.place, now);
  else if (m.a === "drop") drop(r, id, m.card, now, rng);
  else endTurn(r, id, now, rng);
}
export const botStep = (r: Room, id: string, now = Date.now(), rng: Rng = Math.random) => doMove(r, id, bestMove(r, must(r, id)), now, rng);
/** Finit le tour en cours à la place du joueur. */
function finishTurn(r: Room, id: string, now: number, rng: Rng) {
  const t = r.turns;
  for (let i = 0; i < 40 && r.phase === "play" && r.turns === t; i++) botStep(r, id, now, rng);
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits =>
  r.phase === "pick" ? { who: r.players.filter((p) => !p.bot && !p.job).map((p) => [p.id]), until: untimed(r) ? null : r.actBy } : waitFor(find(r, currentId(r)), untimed(r) ? null : r.actBy);

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng, now), now)) return true;
  if (r.phase === "pick") {
    if (untimed(r) || r.actBy === null || now < r.actBy) return false;
    begin(r, now, rng);
    return true;
  }
  const p = find(r, currentId(r));
  if (!p) return false;
  if (p.bot) {
    if (now < r.lastActionAt + BOT_DELAY_MS) return false;
    botStep(r, p.id, now, rng);
    return true;
  }
  if (untimed(r) || r.actBy === null || now < r.actBy) return false;
  if (!p.away) {
    p.away = true;
    say(r, `⏱️ ${p.name} n'a pas joué à temps.`, `⏱️ ${p.name} ran out of time.`);
  }
  finishTurn(r, p.id, now, rng);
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

export function createSolo(studentName: string, bots = 1, level: unknown = "calme", rng: Rng = Math.random) {
  const n = Math.min(MAX_PLAYERS - 1, Math.max(1, Math.floor(bots) || 1));
  const r = createRoom({ name: `Solo · ${studentName}`, maxPlayers: n + 1, autoStart: false, level });
  r.solo = true;
  const me = join(r, studentName, rng);
  for (const b of BOT_NAMES.slice(0, n)) r.players.push(newPlayer(b, rng, true));
  startGame(r, rng);
  return { room: r, me };
}
/** Seul avec des robots : le robot en cours finit son tour d'un coup (un seul à la fois, pour voir chaque bulletin). */
export function skipBots(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  if (!r.solo || !find(r, id)) throw new GameError("Ce n'est pas le moment.");
  if (r.phase === "play" && must(r, currentId(r)!).bot) finishTurn(r, currentId(r)!, now, rng);
}
export function replaySolo(r: Room, playerId: string, rng: Rng = Math.random) {
  if (!r.solo) throw new GameError("Seul le formateur peut relancer cette partie.");
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  if (!find(r, playerId)) throw new GameError("Tu ne fais pas partie de cette salle.");
  startGame(r, rng);
}
export function backToLobby(r: Room) {
  Object.assign(r, EMPTY(), { phase: "lobby" });
  if (!r.solo) r.players = r.players.filter((p) => !p.bot);
  for (const p of r.players) Object.assign(p, FRESH());
}
/** Retirer un joueur ; en pleine partie, un robot prend sa place. */
export function kick(r: Room, id: string, rng: Rng = Math.random, now = Date.now()) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (!playing(r)) {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    return;
  }
  if (p.bot) throw new GameError("C'est déjà un robot.");
  say(r, `🤖 Un robot remplace ${p.name}.`, `🤖 A robot replaces ${p.name}.`);
  Object.assign(p, { name: `Robot (${p.name.split(" ")[0]})`, bot: true, look: null, away: false, token: randomId(24, rng) });
  if (r.players.every((x) => x.bot)) return backToLobby(r);
  if (r.phase === "pick" && r.players.every((x) => x.bot || x.job)) begin(r, now, rng);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

/** Jeu d'équipe : les mains sont visibles de tous les joueurs ; l'ordre des pioches, jamais (sauf le prochain lieu, annoncé par la météo). */
export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId), cur = currentId(r), mine = !!me && cur === me.id, inside = !!me || admin;
  return {
    id: r.id, name: r.name, maxPlayers: r.maxPlayers, autoStart: r.autoStart, fill: r.fill, solo: !!r.solo, speed: speedOf(r.speed), level: r.level,
    phase: r.phase, current: cur, order: r.order, turns: r.turns, won: r.won, why: r.why, left: r.left, free: r.free, drop: r.drop, calm: r.calm,
    danger: r.danger, posts: r.posts, solved: r.solved, safe: r.safe, hearts: r.hearts, maxHearts: LEVELS[r.level].hearts, storms: r.storms, rate: rateOf(r),
    deck: r.deck.length, next: r.phase === "play" ? (r.alerts[0] ?? null) : null, news: r.news,
    players: r.players.map((p) => ({
      id: p.id, name: p.name, look: p.look ?? null, bot: !!p.bot, away: !!p.away, wins: p.wins, job: p.job, at: p.at, fixed: p.fixed, solved: p.solved, cards: p.hand.length, hand: inside ? p.hand : [],
    })),
    actBy: untimed(r) ? null : r.actBy, restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }), serverNow: Date.now(),
    log: r.log.slice(-25), logged: r.logged,
    me: me ? { id: me.id, name: me.name, hint: mine ? bestMove(r, me) : null } : null,
  };
}
export type RoomView = ReturnType<typeof viewFor>;
