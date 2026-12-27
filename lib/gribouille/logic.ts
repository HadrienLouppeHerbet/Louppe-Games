/**
 * Gribouille : chacun son tour, un joueur dessine un mot, les autres l'écrivent dès qu'ils ont trouvé.
 * lobby → pick (choix parmi 3 mots) → draw → reveal → pick… → end. Le dessin lui-même est gardé à part (drawing.ts).
 */
import { GameError } from "../imposter/logic.ts";
import { hasBadWord } from "../chatFilter.ts";
import { clean, ids, joinParty, near, needPlayers, newParty, parseWords, partyView, shuffle, wordKey, type Party, type PartyPlayer, type Rng } from "../party/common.ts";
import { PACK_IDS, PACKS, type Pack } from "../party/words.ts";
import { turnMs } from "../timer.ts";

export const MIN_PLAYERS = 3, MAX_PLAYERS = 30, MAX_ROUNDS = 3, DEFAULT_ROUNDS = 1;
/** « 10 dessins » (rounds = 0) : pour une classe entière, tout le monde ne dessine pas */
export const SHORT_TURNS = 10;
export const PICK_MS = 15_000, REVEAL_MS = 7_000, IDLE_MS = 25_000, DRAW_S = 80;
type Player = PartyPlayer & { /** dernière proposition presque juste, dernier envoi */ near?: string | null; at?: number };
export type Feed = { /** absent des salles ouvertes avant la palissade */ id?: string; name: string; text: string; ok?: boolean };
type Reason = "found" | "time" | "idle" | "left" | "skip";
export type Room = Omit<Party<Player>, "phase"> & {
  phase: "lobby" | "pick" | "draw" | "reveal" | "end";
  rounds: number; packs: Pack[]; custom: string[]; used: string[];
  /** dessinateurs à venir, tour en cours, dessin effacé par l'hôte (change la clé du dessin) */
  order: string[]; turn: number; wipes: number; drawer: string | null;
  choices: string[]; word: string | null; startedAt: number; drew: boolean;
  found: { id: string; pts: number }[]; feed: Feed[]; reason: Reason | null; drawerPts: number; winners: string[];
  /** dessins de la partie, revus à la fin */
  gallery: { key: string; name: string; word: string }[];
};
type Opts = { name: string; maxPlayers?: unknown; autoStart?: unknown; speed?: unknown; rounds?: unknown; packs?: unknown; custom?: unknown };

export function createRoom(o: Opts): Room {
  const custom = parseWords(o.custom);
  return { ...newParty(o, MIN_PLAYERS, MAX_PLAYERS, 8), players: [], rounds: [0, 1, 2, 3].includes(Number(o.rounds ?? DEFAULT_ROUNDS)) ? Number(o.rounds ?? DEFAULT_ROUNDS) : DEFAULT_ROUNDS,
    // une vraie liste du créateur remplace les thèmes, sauf s'il en a aussi choisi
    packs: ids(o.packs, PACK_IDS, custom.length >= 10 ? [] : ["facile"]) as Pack[], custom, used: [], order: [], turn: 0, wipes: 0, drawer: null,
    choices: [], word: null, startedAt: 0, drew: false, found: [], feed: [], reason: null, drawerPts: 0, winners: [], gallery: [] };
}
const answer = (w: string) => w.split("|")[0];
export const pool = (r: Pick<Room, "packs" | "custom">) => [...new Set([...r.packs.flatMap((p) => PACKS[p].words as readonly string[]), ...r.custom])];

export const join = (r: Room, name: string) => joinParty<Player>(r, name, {}, () => start(r));
export function start(r: Room, now = Date.now(), rng: Rng = Math.random) {
  needPlayers(r, MIN_PLAYERS);
  r.gamesPlayed++; r.turn = 0; r.winners = []; r.feed = []; r.gallery = [];
  for (const p of r.players) { p.score = 0; p.near = null; }
  const first = shuffle(r.players.map((p) => p.id), rng);
  r.order = r.rounds ? Array.from({ length: r.rounds }, () => first).flat() : Array.from({ length: SHORT_TURNS }, (_, i) => first[i % first.length]);
  nextTurn(r, now, rng);
}
function nextTurn(r: Room, now: number, rng: Rng = Math.random) {
  Object.assign(r, { word: null, found: [], reason: null, drew: false, drawerPts: 0, wipes: 0, choices: [], feed: [] });
  for (const p of r.players) p.near = null;
  r.drawer = r.order.shift() ?? null;
  if (!r.drawer || r.players.length < 2) return finish(r);
  const all = pool(r);
  let free = all.filter((w) => !r.used.includes(w));
  if (free.length < 3) { r.used = []; free = all; }
  r.turn++; r.phase = "pick"; r.choices = shuffle(free, rng).slice(0, 3); r.endsAt = now + PICK_MS;
}
function finish(r: Room) {
  r.phase = "end"; r.endsAt = null; r.drawer = null; r.word = null;
  const top = Math.max(0, ...r.players.map((p) => p.score));
  r.winners = top ? r.players.filter((p) => p.score === top).map((p) => p.id) : [];
}
export function choose(r: Room, pid: string, i: number, now = Date.now()) {
  if (r.phase !== "pick" || r.drawer !== pid) throw new GameError("Ce n'est pas à toi de choisir le mot.");
  const w = r.choices[i];
  if (!w) throw new GameError("Mot inconnu.");
  r.word = w; r.used.push(w); r.phase = "draw"; r.startedAt = now; r.endsAt = now + turnMs(r, DRAW_S * 1000);
}
function reveal(r: Room, reason: Reason, now: number) {
  const guessers = r.players.length - 1;
  if (r.found.length) {
    // le dessinateur gagne surtout si beaucoup de joueurs ont trouvé
    r.drawerPts = Math.round((100 * r.found.length) / Math.max(1, guessers));
    const d = r.players.find((p) => p.id === r.drawer);
    if (d) d.score += r.drawerPts;
  }
  if (r.drew && reason !== "skip") r.gallery.push({ key: drawKey(r), name: r.players.find((p) => p.id === r.drawer)?.name ?? "?", word: answer(r.word!) });
  r.phase = "reveal"; r.reason = reason; r.endsAt = now + REVEAL_MS;
}
const allFound = (r: Room) => r.players.every((p) => p.id === r.drawer || r.found.some((f) => f.id === p.id));

export function guess(r: Room, pid: string, raw: unknown, now = Date.now()) {
  const p = r.players.find((x) => x.id === pid)!;
  if (r.phase !== "draw" || !r.word) throw new GameError("Trop tard : le tour est fini.");
  if (pid === r.drawer) throw new GameError("C'est toi qui dessines !");
  if (r.found.some((f) => f.id === pid)) throw new GameError("Tu as déjà trouvé !");
  if (p.at && now - p.at < 500) throw new GameError("Doucement !");
  const text = clean(raw, 40), k = wordKey(text), a = wordKey(answer(r.word));
  if (!k) return;
  p.at = now; p.near = null;
  // « c'est un chat » compte aussi
  if (k === a || (` ${k} `.includes(` ${a} `) && k.split(" ").length <= a.split(" ").length + 3)) {
    const left = Math.max(0, Math.min(1, ((r.endsAt ?? now) - now) / turnMs(r, DRAW_S * 1000))), pts = 50 + Math.round(50 * left) + (r.found.length ? 0 : 20);
    r.found.push({ id: pid, pts }); p.score += pts;
    r.feed.push({ id: pid, name: p.name, text: "", ok: true });
    if (allFound(r)) reveal(r, "found", now);
  } else {
    if (a.length >= 4 && near(k, a)) { p.near = text; return; } // dit à lui seul, pour ne pas aider les autres
    if (hasBadWord(text)) throw new GameError("Pas d'insultes ni de gros mots.");
    r.feed.push({ id: pid, name: p.name, text });
  }
  r.feed = r.feed.slice(-30);
}
/** Premier trait reçu : le dessinateur est bien là. */
export function markDrew(r: Room) { r.drew = true; }
export function advance(r: Room, now: number, rng: Rng = Math.random): boolean {
  if (r.phase === "draw" && !r.drew && now - r.startedAt > IDLE_MS) { reveal(r, "idle", now); return true; }
  if (!r.endsAt || now < r.endsAt) return false;
  if (r.phase === "pick") choose(r, r.drawer!, 0, now);
  else if (r.phase === "draw") reveal(r, "time", now);
  else if (r.phase === "reveal") nextTurn(r, now, rng);
  else return false;
  return true;
}
export function leave(r: Room, pid: string, now = Date.now()) {
  r.players = r.players.filter((p) => p.id !== pid);
  r.order = r.order.filter((id) => id !== pid);
  r.found = r.found.filter((f) => f.id !== pid);
  if (r.phase === "lobby" || r.phase === "end") return;
  if (r.players.length < 2) return finish(r);
  if (r.drawer === pid) { if (r.phase === "pick") nextTurn(r, now); else if (r.phase === "draw") reveal(r, "left", now); }
  else if (r.phase === "draw" && allFound(r)) reveal(r, "found", now);
}
/** Hôte ou formateur. */
export function skip(r: Room, now = Date.now()) {
  if (r.phase === "draw") reveal(r, "skip", now); else if (r.phase === "pick" || r.phase === "reveal") nextTurn(r, now); else throw new GameError("Aucun tour à passer.");
}
export function wipe(r: Room) { if (r.phase !== "draw") throw new GameError("Aucun dessin à effacer."); r.wipes++; }
export function stop(r: Room) { if (r.phase === "lobby" || r.phase === "end") throw new GameError("La partie n'a pas commencé."); finish(r); }
export function lobby(r: Room) { Object.assign(r, { phase: "lobby", endsAt: null, drawer: null, word: null, choices: [], found: [], feed: [], order: [], winners: [] }); for (const p of r.players) p.score = 0; }

/** « _ _ a _ » : des lettres apparaissent à la moitié puis aux trois quarts du temps (jamais plus d'un tiers du mot). */
export function mask(word: string, share: number) {
  const w = answer(word), letters = [...w].map((c, i) => (/\p{L}|\d/u.test(c) ? i : -1)).filter((i) => i >= 0);
  const n = share >= 0.75 ? Math.min(2, Math.floor(letters.length / 3)) : share >= 0.5 ? Math.min(1, Math.floor(letters.length / 3)) : 0;
  const shown = new Set([letters[Math.floor(letters.length / 2)], letters[0]].slice(0, n));
  return [...w].map((c, i) => (letters.includes(i) && !shown.has(i) ? "_" : c)).join("");
}
export const drawKey = (r: Pick<Room, "gamesPlayed" | "turn" | "wipes">) => `${r.gamesPlayed}-${r.turn}-${r.wipes}`;
export function viewFor(r: Room, id: string | null, admin = false) {
  const now = Date.now(), base = partyView(r, id), drawing = r.drawer === id && !!id, knows = drawing || admin || r.phase === "reveal" || r.found.some((f) => f.id === id);
  const total = Math.max(1, (r.endsAt ?? now) - r.startedAt), me = r.players.find((p) => p.id === id);
  return { ...base, phase: r.phase, rounds: r.rounds, packs: r.packs, customCount: r.custom.length, turn: r.turn, turns: r.turn + r.order.length, drawer: r.drawer, draw: drawKey(r),
    choices: drawing && r.phase === "pick" ? r.choices : [], word: r.word && knows ? r.word : null, mask: r.word && r.phase === "draw" ? mask(r.word, (now - r.startedAt) / total) : null,
    found: r.found, feed: r.feed, reason: r.reason, drawerPts: r.drawerPts, winners: r.winners, gallery: r.phase === "end" ? r.gallery : [], near: me?.near ?? null };
}
export type RoomView = ReturnType<typeof viewFor>;
export const summarize = (r: Room) => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase });
