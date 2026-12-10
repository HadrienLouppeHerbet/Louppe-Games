/**
 * Pure game logic for "The Imposter" (no I/O, easy to test).
 *
 * Flow:
 *   lobby → (room full or teacher starts) → clues → voting → reveal → clues → …
 *   - Every imposter has been voted out                        → crew wins
 *   - Crew left ≤ imposters left + 1 (1 imposter: 3 players)   → imposters win
 *   - Tie                                                      → nobody is eliminated, next round
 * Le formateur choisit le nombre d'imposteurs (1 à 7 ; au-delà de 3, salle sans limite de places) ; ils ne se connaissent pas entre eux.
 */
import { BUILTIN_WORDS, type WordEntry } from "./words.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";

export type Phase = "lobby" | "clues" | "voting" | "reveal" | "end";
export type ImposterMode = "nothing" | "category" | "decoy";
export type ClueMode = "written" | "oral";

/** À 3 joueurs (1 imposteur contre 2), la partie se joue en une seule manche (voir checkEnd). */
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const REVEAL_MS = 8000;
export const MAX_IMPOSTERS = 7;
/** « Places » d'une salle sans limite (toute la classe) : le formateur lance la partie lui-même. */
export const NO_LIMIT = 99;
export const unlimited = (maxPlayers: number) => maxPlayers >= NO_LIMIT;
/** « 5/8 » ou « 5 » (salle sans limite). */
export const seats = (players: number, maxPlayers: number) => (unlimited(maxPlayers) ? `${players}` : `${players}/${maxPlayers}`);
/** Nombre de places minimum pour k imposteurs (plus de k + 1 joueurs de l'équipe au départ ; 1 imposteur : 3, partie en une manche). */
export const minPlayersFor = (k: number) => (k === 1 ? 3 : 2 * k + 2);
/** Nombre d'imposteurs possible avec n joueurs. */
export const maxImpostersFor = (n: number) => Math.max(1, Math.min(MAX_IMPOSTERS, Math.floor((n - 2) / 2)));

export type Player = {
  /** avatar personnalisé de l'élève inscrit (copié en rejoignant la salle) */
  look?: AvatarConfig | null;
  id: string;
  token: string;
  name: string;
  alive: boolean;
  joinedAt: number;
  /** points cumulés dans cette salle (toutes parties confondues) */
  score?: number;
};

export type Clue = { round: number; playerId: string; text: string | null };

export type Elimination = {
  round: number;
  playerId: string | null; // null = tie, nobody out
  wasImposter: boolean;
  tie: boolean;
  tally: Record<string, number>;
  votes: Record<string, string>;
  kicked?: boolean;
  /** points gagnés à cette manche (vote + éventuel bonus de fin) */
  gains?: Record<string, number>;
};

export type Room = {
  id: string;
  name: string;
  /** salle d'élève : nom de l'élève hôte (voir lib/hosted.ts) */
  host?: string | null;
  /** tchat de la salle (voir lib/chat.ts) */
  chat?: import("../chat.ts").ChatMessage[];
  maxPlayers: number;
  autoStart: boolean;
  clueMode: ClueMode;
  /** salle admin : indices refusés s'ils ne sont pas en anglais (lib/imposter/english.ts) */
  englishOnly?: boolean;
  imposterMode: ImposterMode;
  /** nombre d'imposteurs voulu par le formateur (réduit au lancement s'il manque des joueurs) */
  imposterCount: number;
  customWords: WordEntry[];
  /** nom de la configuration utilisée pour créer la salle */
  presetName?: string | null;
  usedWords: string[];
  phase: Phase;
  players: Player[];
  seating: string[]; // shuffled player ids, fixed for one game
  round: number;
  turnIndex: number;
  word: string | null;
  decoy: string | null;
  category: string | null;
  /** imposteurs de la partie en cours */
  imposterIds: string[];
  /** ancien format (un seul imposteur), converti à la lecture */
  imposterId?: string | null;
  /** effective mode for the current game (decoy falls back if no decoy word) */
  gameImposterMode: ImposterMode;
  clues: Clue[];
  votes: Record<string, string>;
  history: Elimination[];
  winner: "crew" | "imposter" | null;
  endReason: string | null;
  phaseEndsAt: number | null;
  gamesPlayed: number;
  createdAt: number;
  updatedAt: number;
};

export class GameError extends Error {}

/** Barème des points (affiché aussi dans les règles). */
export const POINTS = {
  /** joueur qui vote pour l'imposteur */
  goodVote: 1,
  /** imposteur qui survit au vote d'une manche */
  imposterSurvives: 1,
  /** chaque membre de l'équipe quand les joueurs gagnent */
  crewWin: 2,
  /** l'imposteur quand il gagne */
  imposterWin: 4,
};

function addPoints(r: Room, gains: Record<string, number>, id: string | null | undefined, n: number) {
  const p = r.players.find((x) => x.id === id);
  if (!p || !n) return;
  p.score = (p.score ?? 0) + n;
  gains[id!] = (gains[id!] ?? 0) + n;
}

type Rng = () => number;

export function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randomId(len = 10, rng: Rng = Math.random) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(rng() * chars.length)];
  return s;
}

export function createRoom(opts: {
  name: string;
  maxPlayers: number;
  autoStart?: boolean;
  clueMode?: ClueMode;
  englishOnly?: boolean;
  imposterMode?: ImposterMode;
  imposterCount?: number;
  customWords?: WordEntry[];
  presetName?: string | null;
}): Room {
  const name = opts.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(opts.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS) && maxPlayers !== NO_LIMIT)
    throw new GameError(`Le nombre de places doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const imposterCount = Math.floor(opts.imposterCount ?? 1);
  if (!(imposterCount >= 1 && imposterCount <= MAX_IMPOSTERS))
    throw new GameError(`Le nombre d'imposteurs doit être entre 1 et ${MAX_IMPOSTERS}.`);
  if (maxPlayers < minPlayersFor(imposterCount))
    throw new GameError(`Avec ${imposterCount} imposteurs, il faut au moins ${minPlayersFor(imposterCount)} places.`);
  const now = Date.now();
  return {
    id: randomId(8),
    name,
    maxPlayers,
    autoStart: unlimited(maxPlayers) ? false : opts.autoStart ?? true,
    clueMode: opts.clueMode ?? "written",
    englishOnly: !!opts.englishOnly,
    imposterMode: opts.imposterMode ?? "nothing",
    imposterCount,
    customWords: opts.customWords ?? [],
    presetName: opts.presetName?.slice(0, 50) || null,
    usedWords: [],
    phase: "lobby",
    players: [],
    seating: [],
    round: 0,
    turnIndex: 0,
    word: null,
    decoy: null,
    category: null,
    imposterIds: [],
    gameImposterMode: opts.imposterMode ?? "nothing",
    clues: [],
    votes: {},
    history: [],
    winner: null,
    endReason: null,
    phaseEndsAt: null,
    gamesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export const alivePlayers = (r: Room) => r.players.filter((p) => p.alive);
const findPlayer = (r: Room, id: string) => r.players.find((p) => p.id === id);
export const isImposter = (r: Room, id: string | null | undefined) => !!id && r.imposterIds.includes(id);
const aliveImposters = (r: Room) => alivePlayers(r).filter((p) => isImposter(r, p.id));

/** Salles enregistrées avant les imposteurs multiples : un seul imposteur. */
export function migrate(r: Room): Room {
  if (!Array.isArray(r.imposterIds)) r.imposterIds = r.imposterId ? [r.imposterId] : [];
  delete r.imposterId;
  r.imposterCount ??= 1;
  return r;
}

/** La partie est-elle terminée (plus d'imposteur, ou plus assez de joueurs de l'équipe) ? */
function decided(r: Room) {
  const imps = aliveImposters(r).length;
  return imps === 0 || alivePlayers(r).length - imps <= imps + 1;
}

/** Speaking order for the current round: alive players, rotated each round ; an imposter never speaks first. */
export function roundOrder(r: Room): string[] {
  const alive = r.seating.filter((id) => findPlayer(r, id)?.alive);
  if (alive.length === 0) return [];
  let shift = (r.round - 1) % alive.length;
  for (let k = 0; k < alive.length && isImposter(r, alive[shift]); k++) shift = (shift + 1) % alive.length;
  return [...alive.slice(shift), ...alive.slice(0, shift)];
}

export function currentSpeaker(r: Room): string | null {
  if (r.phase !== "clues") return null;
  return roundOrder(r)[r.turnIndex] ?? null;
}

export function joinRoom(r: Room, rawName: string, rng: Rng = Math.random): Player {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) throw new GameError("Ton nom doit contenir au moins 2 caractères.");
  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length >= r.maxPlayers) throw new GameError("Cette salle est complète.");
  if (r.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    throw new GameError("Ce nom est déjà utilisé dans cette salle.");
  const player: Player = {
    id: randomId(10, rng),
    token: randomId(24, rng),
    name,
    alive: true,
    joinedAt: Date.now(),
    score: 0,
  };
  r.players.push(player);
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, rng);
  return player;
}

export function leaveRoom(r: Room, playerId: string) {
  if (r.phase !== "lobby") throw new GameError("Tu ne peux pas quitter une partie en cours.");
  r.players = r.players.filter((p) => p.id !== playerId);
}

function pickWord(r: Room, rng: Rng): WordEntry {
  const pool = r.customWords.length ? r.customWords : BUILTIN_WORDS;
  let fresh = pool.filter((w) => !r.usedWords.includes(w.word.toLowerCase()));
  if (fresh.length === 0) {
    r.usedWords = [];
    fresh = pool;
  }
  const entry = fresh[Math.floor(rng() * fresh.length)];
  r.usedWords.push(entry.word.toLowerCase());
  return entry;
}

export function startGame(r: Room, rng: Rng = Math.random) {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("La partie est déjà en cours.");
  if (r.players.length < MIN_PLAYERS)
    throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs pour lancer la partie.`);
  const entry = pickWord(r, rng);
  r.players.forEach((p) => (p.alive = true));
  r.word = entry.word;
  r.decoy = entry.decoy ?? null;
  r.category = entry.category ?? null;
  r.gameImposterMode = r.imposterMode === "decoy" && !r.decoy ? "nothing" : r.imposterMode;
  const count = Math.min(r.imposterCount ?? 1, maxImpostersFor(r.players.length));
  r.imposterIds = shuffle(r.players.map((p) => p.id), rng).slice(0, count);
  r.seating = shuffle(r.players.map((p) => p.id), rng);
  r.round = 1;
  r.turnIndex = 0;
  r.clues = [];
  r.votes = {};
  r.history = [];
  r.winner = null;
  r.endReason = null;
  r.phaseEndsAt = null;
  r.phase = "clues";
  r.gamesPlayed += 1;
}

/** Back to the lobby with the same players (teacher can then restart). */
/** Le formateur remet les compteurs de la salle à zéro. */
export function resetScores(r: Room) {
  r.players.forEach((p) => (p.score = 0));
}

export function backToLobby(r: Room) {
  r.phase = "lobby";
  r.players.forEach((p) => (p.alive = true));
  r.word = r.decoy = r.category = null;
  r.imposterIds = [];
  r.seating = [];
  r.round = 0;
  r.turnIndex = 0;
  r.clues = [];
  r.votes = {};
  r.history = [];
  r.winner = null;
  r.endReason = null;
  r.phaseEndsAt = null;
}

function nextTurn(r: Room) {
  r.turnIndex += 1;
  if (r.turnIndex >= roundOrder(r).length) {
    r.phase = "voting";
    r.votes = {};
  }
}

/** Indice comparable : minuscules, sans accents ni ponctuation, sans « s » final (cats = cat). */
function clueKey(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "")
    .split(" ").filter(Boolean).map((w) => w.replace(/(es|s)$/, "")).join(" ");
}

/** `check` : contrôle en plus de l'indice écrit (anglais uniquement), lève une GameError s'il est refusé */
export function submitClue(r: Room, playerId: string, rawText: string | null, check?: (text: string) => void) {
  if (r.phase !== "clues") throw new GameError("Ce n'est pas le moment de donner un indice.");
  if (currentSpeaker(r) !== playerId) throw new GameError("Ce n'est pas ton tour.");
  let text: string | null = null;
  if (r.clueMode === "written") {
    text = (rawText ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!text) throw new GameError("Écris d'abord ton indice.");
    if (text.split(" ").length > 2) throw new GameError("Ton indice doit faire 2 mots maximum.");
    const key = clueKey(text);
    if (r.clues.some((c) => c.text && c.text !== "—" && clueKey(c.text) === key))
      throw new GameError("Cet indice a déjà été donné dans cette partie.");
    check?.(text);
    // Only forbid the word this player can see (never leak the other one).
    const own =
      !isImposter(r, playerId) ? r.word : r.gameImposterMode === "decoy" ? r.decoy : null;
    if (own) {
      const w = own;
      const esc = w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(^|[^a-z])${esc}(s|es)?($|[^a-z])`).test(text.toLowerCase()))
        throw new GameError("Tu ne peux pas écrire le mot secret !");
    }
  }
  r.clues.push({ round: r.round, playerId, text });
  nextTurn(r);
}

/** Teacher skips the current speaker (absent student…). */
export function skipTurn(r: Room) {
  const speaker = currentSpeaker(r);
  if (!speaker) throw new GameError("Aucun tour à passer.");
  r.clues.push({ round: r.round, playerId: speaker, text: r.clueMode === "written" ? "—" : null });
  nextTurn(r);
}

export function castVote(r: Room, voterId: string, targetId: string) {
  if (r.phase !== "voting") throw new GameError("Ce n'est pas le moment de voter.");
  const voter = findPlayer(r, voterId);
  const target = findPlayer(r, targetId);
  if (!voter?.alive) throw new GameError("Tu es éliminé·e, tu ne peux plus voter.");
  if (!target?.alive) throw new GameError("Vote invalide.");
  if (voterId === targetId) throw new GameError("Tu ne peux pas voter pour toi.");
  r.votes[voterId] = targetId;
  if (alivePlayers(r).every((p) => r.votes[p.id])) resolveVotes(r);
}

export function resolveVotes(r: Room, now = Date.now()) {
  if (r.phase !== "voting") throw new GameError("Ce n'est pas la phase de vote.");
  const tally: Record<string, number> = {};
  for (const target of Object.values(r.votes)) tally[target] = (tally[target] ?? 0) + 1;
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter((id) => tally[id] === max);
  const tie = top.length !== 1;
  const eliminatedId = tie ? null : top[0];
  const wasImposter = eliminatedId !== null && isImposter(r, eliminatedId);
  const gains: Record<string, number> = {};
  for (const [voter, target] of Object.entries(r.votes))
    if (isImposter(r, target) && !isImposter(r, voter)) addPoints(r, gains, voter, POINTS.goodVote);
  for (const imp of aliveImposters(r)) if (imp.id !== eliminatedId) addPoints(r, gains, imp.id, POINTS.imposterSurvives);
  r.history.push({
    round: r.round,
    playerId: eliminatedId,
    wasImposter,
    tie,
    tally,
    votes: { ...r.votes },
    gains,
  });
  if (eliminatedId) findPlayer(r, eliminatedId)!.alive = false;
  checkEnd(r, now);
}

function checkEnd(r: Room, now: number) {
  const last = r.history[r.history.length - 1];
  const imps = aliveImposters(r).length;
  const crew = alivePlayers(r).length - imps;
  const several = r.imposterIds.length > 1;
  const gains = last ? (last.gains ??= {}) : {};
  if (imps === 0) {
    for (const p of r.players) if (!isImposter(r, p.id)) addPoints(r, gains, p.id, POINTS.crewWin);
    r.winner = "crew";
    r.endReason = last?.kicked
      ? several ? "Le dernier imposteur a quitté la partie." : "L'imposteur a quitté la partie."
      : several ? "Tous les imposteurs ont été démasqués !" : "L'imposteur a été démasqué !";
    r.phase = "end";
  } else if (crew <= imps + 1) {
    for (const id of r.imposterIds) addPoints(r, gains, id, POINTS.imposterWin);
    r.winner = "imposter";
    r.endReason = several
      ? `Il ne reste que ${crew} joueur${crew > 1 ? "s" : ""} de l'équipe : les imposteurs ont gagné !`
      : r.seating.length === 3
        ? "Partie à 3, une seule manche : l'imposteur n'a pas été démasqué !"
        : "Il ne reste que 3 joueurs : l'imposteur a survécu !";
    r.phase = "end";
  } else {
    r.phase = "reveal";
  }
  r.phaseEndsAt = r.phase === "reveal" ? now + REVEAL_MS : null;
}

/** After the reveal screen, start the next round. Returns true if state changed. */
export function advanceIfDue(r: Room, now = Date.now()): boolean {
  if (r.phase === "reveal" && r.phaseEndsAt !== null && now >= r.phaseEndsAt) {
    nextRound(r);
    return true;
  }
  // partie terminée : nouvelle partie (nouveau mot) 20 s après le bilan, s'il reste assez de joueurs
  return tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x), now);
}

export function nextRound(r: Room) {
  if (r.phase !== "reveal") throw new GameError("Pas de manche suivante possible maintenant.");
  r.round += 1;
  r.turnIndex = 0;
  r.votes = {};
  r.phaseEndsAt = null;
  r.phase = "clues";
}

/** Teacher removes a player. In lobby: removed. In game: eliminated. */
export function kickPlayer(r: Room, playerId: string, now = Date.now()) {
  const p = findPlayer(r, playerId);
  if (!p) throw new GameError("Joueur introuvable.");
  if (r.phase === "lobby" || r.phase === "end") {
    r.players = r.players.filter((x) => x.id !== playerId);
    if (r.phase === "end") r.seating = r.seating.filter((id) => id !== playerId);
    return;
  }
  if (!p.alive) return;
  const orderBefore = roundOrder(r);
  p.alive = false;
  delete r.votes[playerId];
  for (const [v, t] of Object.entries(r.votes)) if (t === playerId) delete r.votes[v];

  if (decided(r)) {
    r.history.push({ round: r.round, playerId, wasImposter: isImposter(r, playerId), tie: false, tally: {}, votes: {}, kicked: true });
    checkEnd(r, now); // always ends the game in this branch
    return;
  }
  if (r.phase === "clues") {
    // keep the turn pointer on the right person
    const kickedIdx = orderBefore.indexOf(playerId);
    if (kickedIdx !== -1 && kickedIdx < r.turnIndex) r.turnIndex -= 1;
    if (r.turnIndex >= roundOrder(r).length) {
      r.phase = "voting";
      r.votes = {};
    }
  } else if (r.phase === "voting") {
    if (alivePlayers(r).every((x) => r.votes[x.id])) resolveVotes(r, now);
  }
}

/* ------------------------------------------------------------------ */
/* Views sent to clients (never leak the word / imposter to others)    */
/* ------------------------------------------------------------------ */

export type PublicPlayer = { id: string; name: string; look: AvatarConfig | null; alive: boolean; voted: boolean; score: number };

export type RoomSummary = {
  id: string;
  name: string;
  players: number;
  maxPlayers: number;
  phase: Phase;
};

export const summarize = (r: Room): RoomSummary => ({
  id: r.id,
  name: r.name,
  players: r.players.length,
  maxPlayers: r.maxPlayers,
  phase: r.phase,
});

export function viewFor(r: Room, playerId: string | null, admin: boolean) {
  const me = playerId ? findPlayer(r, playerId) ?? null : null;
  const revealAll = admin || r.phase === "end";
  // points de la partie en cours : cachés aux joueurs jusqu'à la fin (sinon on voit qui en gagne et on devine l'imposteur)
  const hidePoints = !admin && r.phase !== "lobby" && r.phase !== "end";
  const earned = (id: string) => r.history.reduce((s, h) => s + (h.gains?.[id] ?? 0), 0);
  const imImposter = !!me && isImposter(r, me.id);

  let secret: { word: string | null; isImposter: boolean | null; hint: string | null } | null = null;
  if (me && r.phase !== "lobby") {
    if (!imImposter) secret = { word: r.word, isImposter: r.gameImposterMode === "decoy" ? null : false, hint: null };
    else if (r.gameImposterMode === "decoy") secret = { word: r.decoy, isImposter: null, hint: null };
    else
      secret = {
        word: null,
        isImposter: true,
        hint: r.gameImposterMode === "category" ? r.category ?? null : null,
      };
    if (r.phase === "end") secret.isImposter = imImposter;
  }

  return {
    chat: r.chat && (me || admin) ? r.chat : me || admin ? [] : null,
    id: r.id,
    name: r.name,
    phase: r.phase,
    maxPlayers: r.maxPlayers,
    clueMode: r.clueMode,
    englishOnly: !!r.englishOnly,
    /** salle créée par un élève : mots et indices en français (l'anglais est réservé aux salles du formateur) */
    french: !!r.host,
    imposterMode: r.imposterMode,
    /** imposteurs de la partie en cours (ou prévus, avant le lancement) */
    imposters: r.imposterIds.length || Math.min(r.imposterCount ?? 1, maxImpostersFor(Math.max(r.players.length, r.maxPlayers))),
    imposterCount: r.imposterCount ?? 1,
    autoStart: r.autoStart,
    presetName: r.presetName ?? null,
    round: r.round,
    order: roundOrder(r),
    currentSpeaker: currentSpeaker(r),
    players: r.players.map<PublicPlayer>((p) => ({
      id: p.id,
      name: p.name,
      look: p.look ?? null,
      alive: p.alive,
      voted: r.phase === "voting" && !!r.votes[p.id],
      score: (p.score ?? 0) - (hidePoints ? earned(p.id) : 0),
    })),
    clues: r.clues,
    history: hidePoints ? r.history.map((h) => ({ ...h, gains: {} })) : r.history,
    myVote: me ? r.votes[me.id] ?? null : null,
    winner: r.winner,
    endReason: r.endReason,
    phaseEndsAt: r.phaseEndsAt,
    /** partie terminée : heure de la nouvelle partie automatique */
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(),
    me: me ? { id: me.id, name: me.name, alive: me.alive } : null,
    secret,
    reveal: revealAll
      ? { word: r.word, decoy: r.gameImposterMode === "decoy" ? r.decoy : null, category: r.category, imposterIds: r.imposterIds }
      : null,
    admin: admin ? { votes: r.votes, customWordsCount: r.customWords.length, gamesPlayed: r.gamesPlayed } : null,
  };
}

export type RoomView = ReturnType<typeof viewFor>;

/* ------------------------------ classement ------------------------------ */

export type RankRow = { name: string; score: number; room: string; roomId: string };

/** Classement de tous les joueurs des salles données, du meilleur au moins bon. */
export function leaderboard(rooms: Room[]): RankRow[] {
  return rooms
    .flatMap((r) => {
      // partie en cours : les points de cette partie ne comptent qu'une fois la partie terminée
      const playing = r.phase !== "lobby" && r.phase !== "end";
      const earned = (id: string) => (playing ? r.history.reduce((n, h) => n + (h.gains?.[id] ?? 0), 0) : 0);
      return r.players.map((p) => ({ name: p.name, score: (p.score ?? 0) - earned(p.id), room: r.name, roomId: r.id }));
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
