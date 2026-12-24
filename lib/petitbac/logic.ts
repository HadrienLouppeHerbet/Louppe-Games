/**
 * Petit Bac : une lettre, des catégories, une réponse par catégorie qui commence par la lettre.
 * lobby → write (jusqu'au « Stop ! » ou à la fin du temps) → vote (catégorie par catégorie, on conteste les réponses douteuses) → scores → write… → end
 */
import { GameError } from "../imposter/logic.ts";
import { hasBadWord } from "../chatFilter.ts";
import { clean, joinParty, needPlayers, newParty, noArticle, partyView, plain, shuffle, wordKey, type Party, type PartyPlayer, type Rng } from "../party/common.ts";
import { stepMs, turnMs } from "../timer.ts";

export const MIN_PLAYERS = 2, MAX_PLAYERS = 30, MAX_ROUNDS = 8, DEFAULT_ROUNDS = 4, MIN_CATS = 3, MAX_CATS = 8;
export const WRITE_S = 90, VOTE_S = 25, STOP_MS = 15_000, SCORES_MS = 12_000;
export const CATS = {
  prenom: ["Prénom", "First name", "🙋"], animal: ["Animal", "Animal", "🐾"], metier: ["Métier", "Job", "👷"], ville: ["Ville ou pays", "City or country", "🌍"],
  plat: ["Aliment ou plat", "Food or dish", "🍽️"], plante: ["Fruit, légume ou plante", "Fruit, vegetable or plant", "🌱"], objet: ["Objet de la maison", "Household object", "🏠"],
  outil: ["Outil ou machine", "Tool or machine", "🧰"], ferme: ["À la ferme", "On the farm", "🚜"], cuisine: ["Dans la cuisine", "In the kitchen", "🍳"], sport: ["Sport ou loisir", "Sport or hobby", "⚽"],
  vetement: ["Vêtement", "Clothing", "👕"], marque: ["Marque", "Brand", "🏷️"], celebre: ["Personne célèbre", "Famous person", "⭐"], film: ["Film, série ou jeu", "Film, series or game", "🎬"],
  corps: ["Corps ou santé", "Body or health", "🩺"], verbe: ["Verbe", "Verb", "🏃"], anglais: ["Mot en anglais", "English word", "🇬🇧"],
} as const;
export type Cat = keyof typeof CATS;
export const CAT_IDS = Object.keys(CATS) as Cat[];
export const DEFAULT_CATS: Cat[] = ["prenom", "animal", "metier", "ville", "plat", "objet"];
/** sans les lettres trop difficiles (K, Q, U, W, X, Y, Z) */
export const LETTERS = [..."ABCDEFGHIJLMNOPRSTV"];
type Line = { cat: number; text: string; pts: number };
export type Room = Omit<Party<PartyPlayer>, "phase"> & {
  phase: "lobby" | "write" | "vote" | "scores" | "end"; rounds: number; round: number;
  /** identifiant connu (CATS) ou texte du créateur */
  cats: string[]; letter: string; usedLetters: string[];
  answers: Record<string, string[]>; done: string[]; stopBy: string | null;
  /** catégorie qu'on relit ; contestations « joueur:catégorie » → qui conteste ; décision de l'hôte ; joueurs prêts à passer */
  cat: number; contests: Record<string, string[]>; forced: Record<string, boolean>; ready: string[];
  lines: Record<string, Line[]>; winners: string[];
};
type Opts = { name: string; maxPlayers?: unknown; autoStart?: unknown; speed?: unknown; rounds?: unknown; cats?: unknown; custom?: unknown };

export function createRoom(o: Opts): Room {
  const known = Array.isArray(o.cats) ? CAT_IDS.filter((c) => (o.cats as unknown[]).includes(c)) : [];
  const own = String(o.custom ?? "").split(/[\n,;]+/).map((c) => clean(c, 30)).filter((c) => c.length > 1 && !hasBadWord(c));
  let cats = [...new Set<string>([...known, ...own])].slice(0, MAX_CATS);
  if (cats.length < MIN_CATS) cats = [...new Set<string>([...cats, ...DEFAULT_CATS])].slice(0, Math.max(MIN_CATS, cats.length ? MIN_CATS : DEFAULT_CATS.length));
  return { ...newParty(o, MIN_PLAYERS, MAX_PLAYERS, 6), players: [], rounds: Math.max(1, Math.min(MAX_ROUNDS, Math.floor(Number(o.rounds)) || DEFAULT_ROUNDS)), round: 0, cats, letter: "", usedLetters: [],
    answers: {}, done: [], stopBy: null, cat: 0, contests: {}, forced: {}, ready: [], lines: {}, winners: [] };
}
export const join = (r: Room, name: string) => joinParty<PartyPlayer>(r, name, {}, () => start(r));
export function start(r: Room, now = Date.now(), rng: Rng = Math.random) {
  needPlayers(r, MIN_PLAYERS);
  r.gamesPlayed++; r.round = 0; r.winners = [];
  for (const p of r.players) p.score = 0;
  nextRound(r, now, rng);
}
function nextRound(r: Room, now: number, rng: Rng = Math.random) {
  if (r.round >= r.rounds) return finish(r);
  let free = LETTERS.filter((l) => !r.usedLetters.includes(l));
  if (!free.length) { r.usedLetters = []; free = LETTERS; }
  r.letter = shuffle(free, rng)[0]; r.usedLetters.push(r.letter);
  Object.assign(r, { round: r.round + 1, phase: "write", answers: {}, done: [], stopBy: null, cat: 0, contests: {}, forced: {}, ready: [], lines: {}, endsAt: now + turnMs(r, WRITE_S * 1000) });
}
function finish(r: Room) {
  r.phase = "end"; r.endsAt = null;
  const top = Math.max(0, ...r.players.map((p) => p.score));
  r.winners = top ? r.players.filter((p) => p.score === top).map((p) => p.id) : [];
}
/** La réponse commence par la lettre (article permis : « la girafe » pour G). */
export const starts = (text: string, letter: string) => { const s = plain(text), l = letter.toLowerCase(); return s.length > 1 && (s.startsWith(l) || noArticle(s).startsWith(l)); };
const list = (r: Room, raw: unknown) => r.cats.map((_, i) => clean(Array.isArray(raw) ? raw[i] : "", 40));

/** Réponses en cours, envoyées au fur et à mesure : rien n'est perdu quand le temps s'arrête. */
export function draft(r: Room, pid: string, raw: unknown, round?: unknown) {
  if (r.phase !== "write" || (round !== undefined && Number(round) !== r.round)) return;
  r.answers[pid] = list(r, raw);
}
export function stop(r: Room, pid: string, raw: unknown, now = Date.now()) {
  if (r.phase !== "write") throw new GameError("Trop tard : le temps est écoulé.");
  const a = list(r, raw);
  if (!a.every((x) => starts(x, r.letter))) throw new GameError(`Remplis toutes les catégories avec un mot en ${r.letter}.`);
  r.answers[pid] = a;
  if (!r.done.includes(pid)) r.done.push(pid);
  if (!r.stopBy) { r.stopBy = pid; r.endsAt = Math.min(r.endsAt ?? Infinity, now + STOP_MS); }
  if (r.players.every((p) => r.done.includes(p.id))) toVote(r, -1, now);
}
const key = (pid: string, cat: number) => `${pid}:${cat}`;
const candidate = (r: Room, pid: string, cat: number) => { const t = r.answers[pid]?.[cat] ?? ""; return starts(t, r.letter) && !hasBadWord(t); };
/** Refusée : décision de l'hôte, sinon plus de la moitié des autres joueurs la contestent. */
export function refused(r: Room, pid: string, cat: number) {
  const k = key(pid, cat);
  return !candidate(r, pid, cat) || (k in r.forced ? !r.forced[k] : (r.contests[k]?.length ?? 0) * 2 > r.players.length - 1);
}
/** Passe à la catégorie suivante qui a au moins une réponse ; après la dernière : les points. */
function toVote(r: Room, after: number, now: number) {
  const next = r.cats.findIndex((_, i) => i > after && r.players.some((p) => candidate(r, p.id, i)));
  r.ready = [];
  if (next < 0) return toScores(r, now);
  r.phase = "vote"; r.cat = next; r.endsAt = now + stepMs(VOTE_S, r.speed);
}
/** 10 points si personne d'autre ne l'a, 5 si elle est partagée, 15 si on est seul à avoir trouvé dans la catégorie. */
function toScores(r: Room, now: number) {
  r.lines = Object.fromEntries(r.players.map((p) => [p.id, []]));
  r.cats.forEach((_, i) => {
    const good = r.players.filter((p) => !refused(r, p.id, i)).map((p) => ({ p, k: wordKey(r.answers[p.id][i]) }));
    for (const p of r.players) {
      const mine = good.find((g) => g.p === p), pts = !mine ? 0 : good.length === 1 ? 15 : good.some((g) => g !== mine && g.k === mine.k) ? 5 : 10;
      r.lines[p.id].push({ cat: i, text: shown(r.answers[p.id]?.[i] ?? ""), pts });
      p.score += pts;
    }
  });
  r.phase = "scores"; r.ready = []; r.endsAt = now + SCORES_MS;
}
const shown = (t: string) => (t && hasBadWord(t) ? "•••" : t);

export function contest(r: Room, pid: string, target: string, cat: unknown) {
  if (r.phase !== "vote" || Number(cat) !== r.cat) throw new GameError("Ce n'est pas la phase de vote.");
  if (target === pid) throw new GameError("Tu ne peux pas contester ta réponse.");
  if (!r.players.some((p) => p.id === target) || !candidate(r, target, r.cat)) throw new GameError("Réponse inconnue.");
  const l = (r.contests[key(target, r.cat)] ??= []), i = l.indexOf(pid);
  if (i < 0) l.push(pid); else l.splice(i, 1);
}
/** Hôte ou formateur : accepte ou refuse une réponse, quoi que disent les votes. */
export function judge(r: Room, target: string, ok: boolean) {
  if (r.phase !== "vote" || !candidate(r, target, r.cat)) throw new GameError("Ce n'est pas la phase de vote.");
  r.forced[key(target, r.cat)] = ok;
}
export function ready(r: Room, pid: string, now = Date.now()) {
  if (r.phase !== "vote" && r.phase !== "scores") return;
  if (!r.ready.includes(pid)) r.ready.push(pid);
  settle(r, now);
}
function settle(r: Room, now: number) {
  if (!r.players.every((p) => (r.phase === "write" ? r.done : r.ready).includes(p.id))) return;
  if (r.phase === "write") toVote(r, -1, now); else if (r.phase === "vote") toVote(r, r.cat, now); else if (r.phase === "scores") nextRound(r, now);
}
export function advance(r: Room, now: number): boolean {
  if (!r.endsAt || now < r.endsAt) return false;
  if (r.phase === "write") toVote(r, -1, now); else if (r.phase === "vote") toVote(r, r.cat, now); else if (r.phase === "scores") nextRound(r, now); else return false;
  return true;
}
export function skip(r: Room, now = Date.now()) {
  if (r.phase === "lobby" || r.phase === "end") throw new GameError("Aucune étape à passer.");
  r.endsAt = now; advance(r, now);
}
export function halt(r: Room) { if (r.phase === "lobby" || r.phase === "end") throw new GameError("La partie n'a pas commencé."); finish(r); }
export function leave(r: Room, pid: string, now = Date.now()) {
  r.players = r.players.filter((p) => p.id !== pid);
  if (r.phase === "lobby" || r.phase === "end") return;
  if (r.players.length < 2) return finish(r);
  settle(r, now);
}
export function lobby(r: Room) { Object.assign(r, { phase: "lobby", endsAt: null, round: 0, answers: {}, done: [], lines: {}, winners: [] }); for (const p of r.players) p.score = 0; }

export function viewFor(r: Room, id: string | null, admin = false) {
  const base = partyView(r, id);
  const rows = r.phase !== "vote" ? [] : r.players.filter((p) => r.answers[p.id]?.[r.cat]).map((p) => {
    const c = r.contests[key(p.id, r.cat)] ?? [], ok = candidate(r, p.id, r.cat);
    return { id: p.id, name: p.name, text: shown(r.answers[p.id][r.cat]), can: ok, refused: refused(r, p.id, r.cat), contests: c.length, mine: !!id && c.includes(id) };
  }).sort((a, b) => Number(b.can) - Number(a.can) || a.text.localeCompare(b.text, "fr"));
  return { ...base, phase: r.phase, rounds: r.rounds, round: r.round, cats: r.cats, letter: r.letter, done: r.done, stopBy: r.stopBy, cat: r.cat, rows, ready: r.ready, lines: r.lines, winners: r.winners,
    mine: id && r.phase === "write" ? r.answers[id] ?? null : null, filled: admin ? Object.fromEntries(r.players.map((p) => [p.id, (r.answers[p.id] ?? []).filter(Boolean).length])) : null };
}
export type RoomView = ReturnType<typeof viewFor>;
export const summarize = (r: Room) => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase });
