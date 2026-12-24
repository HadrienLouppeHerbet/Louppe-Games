/**
 * Mission Codée : deux équipes (Renards, Hiboux), 25 mots. Le chef de chaque équipe voit la couleur des mots et fait deviner les siens
 * avec un indice d'un mot et un nombre. Le piège fait perdre tout de suite.
 * lobby (équipes) → clue (le chef) → guess (son équipe vote) → clue (l'autre)… → end
 */
import { GameError } from "../imposter/logic.ts";
import { hasBadWord } from "../chatFilter.ts";
import { clean, ids, joinParty, needPlayers, newParty, parseWords, partyView, plain, shuffle, wordKey, type Party, type PartyPlayer, type Rng } from "../party/common.ts";
import { CODE_PACK_IDS, CODE_PACKS, type CodePack } from "../party/words.ts";
import { turnMs } from "../timer.ts";

export const MIN_PLAYERS = 4, MAX_PLAYERS = 30, SIZE = 25;
export type Team = 0 | 1;
/** 0 et 1 : mots des équipes, 2 : neutre, 3 : piège */
export type Kind = Team | 2 | 3;
export const TEAMS = [{ fr: "Renards", en: "Foxes", emoji: "🦊" }, { fr: "Hiboux", en: "Owls", emoji: "🦉" }] as const;
export const CLUE_S = 90, GUESS_S = 60, PASS = -1;
type Player = PartyPlayer & { team: Team | null; captain: boolean };
type Log = { team: Team; clue?: string; n?: number; word?: string; kind?: Kind };
type Reason = "words" | "trap" | "left" | "stop";
export type Room = Omit<Party<Player>, "phase"> & {
  phase: "lobby" | "clue" | "guess" | "end"; packs: CodePack[]; custom: string[]; used: string[];
  grid: { w: string; k: Kind; open: boolean }[]; team: Team; clue: { word: string; n: number } | null; left: number;
  /** vote de chacun : numéro du mot, ou PASS */
  votes: Record<string, number>; log: Log[]; winner: Team | null; reason: Reason | null; oldCaptains: string[];
};
type Opts = { name: string; maxPlayers?: unknown; autoStart?: unknown; speed?: unknown; packs?: unknown; custom?: unknown };
const other = (t: Team): Team => (t ? 0 : 1);

export function createRoom(o: Opts): Room {
  const custom = parseWords(o.custom);
  return { ...newParty(o, MIN_PLAYERS, MAX_PLAYERS, 8), players: [], packs: ids(o.packs, CODE_PACK_IDS, custom.length >= SIZE ? [] : ["general"]) as CodePack[], custom, used: [],
    grid: [], team: 0, clue: null, left: 0, votes: {}, log: [], winner: null, reason: null, oldCaptains: [] };
}
export const join = (r: Room, name: string) => joinParty<Player>(r, name, { team: null, captain: false }, () => start(r));
const waiting = (r: Room) => { if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé."); };
export function pickTeam(r: Room, pid: string, team: unknown) {
  waiting(r);
  const p = r.players.find((x) => x.id === pid)!;
  p.team = team === 0 || team === 1 ? team : null; p.captain = false;
}
/** Volontaire pour être chef (un par équipe). */
export function volunteer(r: Room, pid: string, on: boolean) {
  waiting(r);
  const p = r.players.find((x) => x.id === pid)!;
  if (p.team === null) throw new GameError("Choisis d'abord ton équipe.");
  if (on && r.players.some((x) => x !== p && x.team === p.team && x.captain)) throw new GameError("Ton équipe a déjà un chef.");
  p.captain = on;
}
const members = (r: Room, t: Team) => r.players.filter((p) => p.team === t);
/** ceux qui devinent */
export const guessers = (r: Room, t: Team) => members(r, t).filter((p) => !p.captain);

export function start(r: Room, now = Date.now(), rng: Rng = Math.random) {
  needPlayers(r, MIN_PLAYERS);
  // revanche : mêmes équipes, nouveaux chefs
  if (r.phase === "end") { r.oldCaptains = r.players.filter((p) => p.captain).map((p) => p.id); for (const p of r.players) p.captain = false; }
  for (const p of shuffle(r.players.filter((x) => x.team === null), rng)) p.team = members(r, 0).length <= members(r, 1).length ? 0 : 1;
  for (const t of [0, 1] as Team[]) {
    while (members(r, t).length < 2) { const p = shuffle(members(r, other(t)), rng).sort((a, b) => Number(a.captain) - Number(b.captain))[0]; p.team = t; p.captain = false; }
  }
  for (const t of [0, 1] as Team[]) if (!members(r, t).some((p) => p.captain)) {
    const all = shuffle(members(r, t), rng);
    (all.find((p) => !r.oldCaptains.includes(p.id)) ?? all[0]).captain = true;
  }
  const words = [...new Map([...r.packs.flatMap((p) => CODE_PACKS[p].words as readonly string[]), ...r.custom].map((w) => [wordKey(w), w])).values()];
  let free = words.filter((w) => !r.used.includes(w));
  if (free.length < SIZE) { r.used = []; free = words; }
  r.team = rng() < 0.5 ? 0 : 1;
  const kinds = shuffle<Kind>([...Array<Kind>(9).fill(r.team), ...Array<Kind>(8).fill(other(r.team)), ...Array<Kind>(7).fill(2), 3], rng);
  r.grid = shuffle(free, rng).slice(0, SIZE).map((w, i) => ({ w, k: kinds[i], open: false }));
  r.used.push(...r.grid.map((g) => g.w));
  Object.assign(r, { log: [], winner: null, reason: null, gamesPlayed: r.gamesPlayed + 1 });
  for (const p of r.players) p.score = 0;
  toClue(r, r.team, now);
}
function toClue(r: Room, t: Team, now: number) { r.team = t; r.phase = "clue"; r.clue = null; r.votes = {}; r.left = 0; r.endsAt = now + turnMs(r, CLUE_S * 1000); }
function win(r: Room, t: Team, reason: Reason) { r.phase = "end"; r.winner = t; r.reason = reason; r.endsAt = null; r.votes = {}; }

export function giveClue(r: Room, pid: string, raw: unknown, num: unknown, now = Date.now()) {
  const p = r.players.find((x) => x.id === pid)!;
  if (r.phase !== "clue" || p.team !== r.team || !p.captain) throw new GameError("Ce n'est pas à toi de donner l'indice.");
  const word = clean(raw, 24), k = plain(word).replace(/ /g, ""), n = Number(num);
  if (k.length < 2 || /\s/.test(word)) throw new GameError("L'indice doit être un seul mot.");
  if (hasBadWord(word)) throw new GameError("Pas d'insultes ni de gros mots.");
  if (!Number.isInteger(n) || n < 1 || n > 9) throw new GameError("Choisis un nombre de 1 à 9.");
  for (const g of r.grid) {
    const w = plain(g.w).replace(/ /g, "");
    if (!g.open && (w === k || (Math.min(w.length, k.length) >= 4 && (w.includes(k) || k.includes(w))))) throw new GameError(`Ton indice ressemble trop à « ${g.w} », qui est sur la grille.`);
  }
  r.clue = { word, n }; r.left = n + 1; r.votes = {}; r.phase = "guess"; r.endsAt = now + turnMs(r, GUESS_S * 1000);
  r.log.push({ team: r.team, clue: word, n });
}
function flip(r: Room, i: number, now: number) {
  const g = r.grid[i];
  g.open = true; r.votes = {};
  r.log.push({ team: r.team, word: g.w, kind: g.k });
  if (g.k === 3) return win(r, other(r.team), "trap");
  for (const t of [0, 1] as Team[]) if (r.grid.every((x) => x.k !== t || x.open)) return win(r, t, "words");
  if (g.k !== r.team || --r.left <= 0) return toClue(r, other(r.team), now);
  r.endsAt = now + turnMs(r, GUESS_S * 1000);
}
/** Un mot est retourné quand plus de la moitié de l'équipe (sans le chef) l'a choisi ; pareil pour s'arrêter (PASS). */
export function vote(r: Room, pid: string, raw: unknown, now = Date.now()) {
  const p = r.players.find((x) => x.id === pid)!, i = Number(raw);
  if (r.phase !== "guess" || p.team !== r.team) throw new GameError("Ce n'est pas le tour de ton équipe.");
  if (p.captain) throw new GameError("Le chef ne peut pas deviner.");
  if (i !== PASS && (!Number.isInteger(i) || !r.grid[i] || r.grid[i].open)) throw new GameError("Mot inconnu.");
  if (r.votes[pid] === i) { delete r.votes[pid]; return; }
  r.votes[pid] = i;
  count(r, now);
}
function count(r: Room, now: number) {
  const need = guessers(r, r.team).length / 2;
  for (const i of new Set(Object.values(r.votes))) if (Object.values(r.votes).filter((v) => v === i).length > need) return i === PASS ? toClue(r, other(r.team), now) : flip(r, i, now);
}
export function advance(r: Room, now: number): boolean {
  if (!r.endsAt || now < r.endsAt) return false;
  if (r.phase === "clue") { r.log.push({ team: r.team }); toClue(r, other(r.team), now); return true; }
  if (r.phase !== "guess") return false;
  // temps écoulé : le mot le plus choisi, sinon le tour passe
  const n = new Map<number, number>();
  for (const v of Object.values(r.votes)) if (v !== PASS) n.set(v, (n.get(v) ?? 0) + 1);
  const best = [...n].sort((a, b) => b[1] - a[1])[0];
  if (best) flip(r, best[0], now); else toClue(r, other(r.team), now);
  return true;
}
export function leave(r: Room, pid: string, now = Date.now()) {
  const p = r.players.find((x) => x.id === pid);
  if (!p) return;
  r.players = r.players.filter((x) => x.id !== pid);
  delete r.votes[pid];
  if (r.phase === "lobby" || r.phase === "end" || p.team === null) return;
  const rest = members(r, p.team);
  if (rest.length < 2) return win(r, other(p.team), "left");
  if (p.captain) { const next = shuffle(rest)[0]; next.captain = true; delete r.votes[next.id]; }
  if (r.phase === "guess") count(r, now);
}
export function skip(r: Room, now = Date.now()) { if (r.phase !== "clue" && r.phase !== "guess") throw new GameError("Aucun tour à passer."); toClue(r, other(r.team), now); }
export function lobby(r: Room) { Object.assign(r, { phase: "lobby", endsAt: null, grid: [], clue: null, votes: {}, log: [], winner: null, reason: null }); for (const p of r.players) p.captain = false; }

export function viewFor(r: Room, id: string | null, admin = false) {
  const me = r.players.find((p) => p.id === id), all = admin || r.phase === "end" || (!!me?.captain && r.phase !== "lobby");
  const base = partyView(r, id);
  // votes : visibles de tous (écran de classe, suspense)
  return { ...base, phase: r.phase, packs: r.packs, customCount: r.custom.length, players: base.players.map((p, i) => ({ ...p, team: r.players[i].team, captain: r.players[i].captain })),
    me: me ? { id: me.id, team: me.team, captain: me.captain } : null,
    grid: r.grid.map((g) => ({ w: g.w, open: g.open, k: g.open || all ? g.k : null })), team: r.team, clue: r.clue, left: r.left,
    votes: r.votes, need: Math.floor(guessers(r, r.team).length / 2) + 1, log: r.log.slice(-40),
    remaining: [0, 1].map((t) => r.grid.filter((g) => g.k === t && !g.open).length), winner: r.winner, reason: r.reason };
}
export type RoomView = ReturnType<typeof viewFor>;
export const summarize = (r: Room) => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase });
