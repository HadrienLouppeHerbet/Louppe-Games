import { Chess, type Move, type PieceSymbol } from "chess.js";
import { GameError, randomId } from "../imposter/logic.ts";
import type { Clock } from "./clock.ts";

export const levels = ["Débutant", "Facile", "Difficile"] as const;
type Player = { id: string; token: string; name: string; bot?: boolean; staff?: boolean; look?: unknown };
export type Room = {
  id: string; name: string; createdAt: number; updatedAt: number; gamesPlayed: number;
  phase: "lobby" | "play" | "end"; autoStart: boolean; maxPlayers: number;
  players: Player[]; solo: boolean; level: number; moves: string[]; fen: string;
  last: string[]; winner: string | null; reason: string; host?: string | null;
  /** partie contre le robot : heure à laquelle il joue */
  botAt?: number | null;
  /** fin de partie à deux : niveau avant / après et points du classement de chaque joueur (lib/chess/elo.ts) */
  elo?: Record<string, { before: number; after: number; points: number }> | null;
  /** match nul proposé par ce joueur, en attente de la réponse de l'autre */
  drawOffer?: string | null;
  /** proposition refusée : ce joueur doit jouer un coup avant d'en refaire une */
  drawNo?: { id: string; ply: number } | null;
  /** heure du début de la partie et de chaque coup (temps de réflexion, lib/chess/clock.ts) */
  startedAt?: number;
  at?: (number | null)[];
  /** salle d'élève : couleur choisie par l'hôte pour la 1re partie (puis les couleurs s'échangent à chaque partie) */
  hostColor?: "w" | "b";
};

/** le robot attend un peu avant de jouer, pour qu'on voie son coup */
export const ROBOT_DELAY = 5000;

export function createRoom(name: string, autoStart = true): Room {
  return { id: randomId(8), name, createdAt: Date.now(), updatedAt: Date.now(), gamesPlayed: 0,
    phase: "lobby", autoStart, maxPlayers: 2, players: [], solo: false, level: 0,
    moves: [], fen: new Chess().fen(), last: [], winner: null, reason: "" };
}

const isHost = (r: Room, p: Player) => !!r.host && p.name.trim().toLowerCase() === r.host.trim().toLowerCase();

/** Couleur de l'hôte à la prochaine partie, s'il l'a choisie en créant la salle. */
export const nextHostColor = (r: Room) => !r.hostColor ? null : r.gamesPlayed % 2 ? (r.hostColor === "w" ? "b" : "w") : r.hostColor;

export function reset(r: Room) {
  r.phase = "lobby";
  r.moves = [];
  r.last = [];
  r.fen = new Chess().fen();
  r.winner = null;
  r.reason = "";
  r.botAt = null;
  r.elo = null;
  r.drawOffer = null;
  r.drawNo = null;
  r.at = [];
}

export function start(r: Room) {
  if (r.phase === "play" || r.players.length !== 2) throw new GameError("Il faut deux joueurs disponibles.");
  reset(r);
  // blancs en premier : la couleur choisie par l'hôte, sinon l'ordre d'arrivée ; échange à chaque nouvelle partie
  const color = nextHostColor(r), host = r.players.findIndex(p => isHost(r, p));
  if (color && host >= 0) { if (host !== (color === "w" ? 0 : 1)) r.players.reverse(); }
  else if (r.gamesPlayed && !r.solo) r.players.reverse();
  r.gamesPlayed++;
  r.phase = "play";
  r.startedAt = Date.now();
}

export function join(r: Room, name: string) {
  const existing = r.players.find(p => !p.bot && p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (r.phase !== "lobby" || r.players.length >= 2 || r.solo) throw new GameError("Cette salle est complète.");
  const p: Player = { id: randomId(), token: randomId(24), name };
  r.players.push(p);
  if (r.players.length === 2 && r.autoStart) start(r);
  return p;
}

export function createSolo(name: string, level: unknown) {
  const room = createRoom("Solo · " + name);
  const me = join(room, name);
  room.solo = true;
  room.level = level === 1 || level === 2 ? level : 0;
  room.players.push({ id: randomId(), token: randomId(24), name: "Robot · " + levels[room.level], bot: true });
  start(room);
  return { room, me };
}

const value: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
function gain(m: Move) {
  return (m.captured ? value[m.captured] : 0) + (m.promotion ? value[m.promotion] - 100 : 0);
}
function priority(m: Move) {
  if (m.san.endsWith("#")) return 100000;
  const center = 7 - Math.abs(m.to.charCodeAt(0) - 100.5) - Math.abs(Number(m.to[1]) - 4.5);
  return gain(m) + center + (m.san.startsWith("O-O") ? 15 : 0) + (m.san.endsWith("+") ? 8 : 0);
}

// Pour le niveau difficile, chaque candidat est évalué après la meilleure réponse adverse.
export function robot(c: Chess, level: number, rng = Math.random) {
  const moves = c.moves({ verbose: true });
  if (!level || (level === 1 && rng() < .38)) return moves[Math.floor(rng() * moves.length)];
  let best = -Infinity, choice = moves[0];
  for (const move of moves) {
    let score = priority(move) + rng() * 3;
    if (level === 2 && score < 100000) {
      c.move(move);
      const replies = c.moves({ verbose: true });
      if (c.isDraw()) score = 0;
      else {
        const danger = Math.max(0, ...replies.map(reply => {
          if (reply.san.endsWith("#")) return 50000;
          const defended = reply.captured && c.isAttacked(reply.to, move.color);
          return gain(reply) - (defended ? value[reply.piece] * .8 : 0) + priority(reply) * .015;
        }));
        score -= danger;
      }
      c.undo();
    }
    if (score > best) { best = score; choice = move; }
  }
  return choice;
}

function record(r: Room, c: Chess, move: Move) {
  r.moves.push(move.san);
  // parties commencées avant le suivi du temps : heures inconnues des premiers coups
  const at = (r.at ??= []);
  while (at.length < r.moves.length - 1) at.push(null);
  at.push(Date.now());
  r.last = [move.from, move.to];
  r.fen = c.fen();
  if (!c.isGameOver()) return;
  r.phase = "end";
  if (c.isCheckmate()) {
    r.winner = r.players[move.color === "w" ? 0 : 1].id;
    r.reason = "Échec et mat";
  } else r.reason = c.isStalemate() ? "Pat" : c.isInsufficientMaterial() ? "Matériel insuffisant" :
    c.isThreefoldRepetition() ? "Triple répétition" : "Règle des 50 coups";
}

export function play(r: Room, id: string, b: Record<string, unknown>) {
  if (r.phase !== "play" || r.players[r.moves.length % 2]?.id !== id) throw new GameError("Ce n’est pas ton tour.");
  if (b.ply !== r.moves.length) throw new GameError("La position a changé.");
  const c = new Chess();
  // Rejouer les coups conserve les répétitions de position.
  for (const san of r.moves) c.move(san);
  const move = c.moves({ verbose: true }).find(m => m.from === b.from && m.to === b.to && m.promotion === b.promotion);
  if (!move) throw new GameError("Déplacement impossible.");
  // jouer sans répondre à la proposition de l'adversaire : elle est refusée
  if (r.drawOffer && r.drawOffer !== id) r.drawOffer = null;
  record(r, c, c.move(move));
  if (r.solo && r.phase === "play") r.botAt = Date.now() + ROBOT_DELAY;
}

/** Coup du robot, quand son temps de réflexion est passé (appliqué à la lecture de la salle). */
export function robotTurn(r: Room, now: number) {
  if (!r.solo || r.phase !== "play" || !r.botAt || now < r.botAt) return false;
  r.botAt = null;
  if (!r.players[r.moves.length % 2]?.bot) return false;
  const c = new Chess();
  for (const san of r.moves) c.move(san);
  record(r, c, c.move(robot(c, r.level)));
  return true;
}

export function resign(r: Room, id: string) {
  if (r.phase !== "play" || !r.players.some(p => p.id === id)) throw new GameError("Partie inactive.");
  r.phase = "end";
  r.winner = r.players.find(p => p.id !== id)!.id;
  r.reason = "Abandon";
}

/** Match nul proposé à l'adversaire (parties à deux) ; si l'adversaire l'avait déjà proposé, c'est accepté. */
export function offerDraw(r: Room, id: string) {
  if (r.phase !== "play" || !r.players.some(p => p.id === id)) throw new GameError("Partie inactive.");
  if (r.solo) throw new GameError("Pas de match nul contre le robot.");
  if (r.drawOffer === id) throw new GameError("Tu as déjà proposé le match nul.");
  if (r.drawOffer) return acceptDraw(r, id);
  // après un refus, il faut avoir rejoué (son prochain coup est à l'indice `next` de r.moves)
  const me = r.players.findIndex(p => p.id === id);
  const next = r.drawNo ? r.drawNo.ply + ((me - r.drawNo.ply % 2 + 2) % 2) : 0;
  if (r.drawNo?.id === id && r.moves.length <= next) throw new GameError("Ton adversaire a refusé : joue un coup avant de reproposer le match nul.");
  r.drawOffer = id;
}

export function acceptDraw(r: Room, id: string) {
  if (r.phase !== "play" || !r.drawOffer || r.drawOffer === id || !r.players.some(p => p.id === id)) throw new GameError("Aucun match nul proposé.");
  r.phase = "end";
  r.winner = null;
  r.reason = "Match nul accepté";
  r.drawOffer = null;
}

/** L'adversaire refuse, ou celui qui l'a proposé retire sa proposition. */
export function refuseDraw(r: Room, id: string) {
  if (r.phase !== "play" || !r.drawOffer || !r.players.some(p => p.id === id)) throw new GameError("Aucun match nul proposé.");
  if (r.drawOffer !== id) r.drawNo = { id: r.drawOffer, ply: r.moves.length };
  r.drawOffer = null;
}

export function view(r: Room, id: string | null) {
  const players = r.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, staff: p.staff }));
  return { id: r.id, name: r.name, players, me: players.find(p => p.id === id) ?? null,
    phase: r.phase, maxPlayers: 2, autoStart: r.autoStart, solo: r.solo, host: r.host,
    hostColor: nextHostColor(r),
    moves: r.moves, last: r.last, fen: r.fen, winner: r.winner, reason: r.reason, gamesPlayed: r.gamesPlayed,
    botIn: r.botAt && r.phase === "play" ? Math.max(0, r.botAt - Date.now()) : null, elo: r.elo ?? null,
    drawOffer: r.phase === "play" ? r.drawOffer ?? null : null,
    /** temps de chaque joueur, ajouté par la route (lib/chess/clock.ts) */
    clock: null as Clock | null };
}
export type RoomView = ReturnType<typeof view>;

