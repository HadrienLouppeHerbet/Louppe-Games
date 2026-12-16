/**
 * Dog Shepherd en direct (multijoueur) : messages échangés entre les navigateurs et le serveur `ds-live`
 * (lib/dogshepherd/live/server.ts), en JSON sur une WebSocket. Fichier commun au serveur et aux pages.
 *
 * Le serveur fait tourner la partie (sim.ts, 30 pas/s) et envoie l'état ~15 fois par seconde. Chaque navigateur
 * recrée la même partie au lancement (même carte, mode, graine, chiens : décor, mines et brebis identiques),
 * puis remplace les positions par celles reçues.
 */
import type { ClassicMode, DogKind, Game, GameEvent } from "../sim.ts";

/** chemin derrière Caddy (/ds-live/ws pour la WebSocket, /ds-live/rooms pour la liste des salles) */
export const LIVE_PATH = "/ds-live";
export const LIVE_PORT = 3001;
/** état envoyé tous les SNAP_EVERY pas (30 pas/s → 15 envois/s) */
export const SNAP_EVERY = 2;

/** `coop` : rentrer les brebis ensemble ; `duel` : un enclos par équipe */
export type LiveKind = "coop" | "duel";
export const MIN_PLAYERS = 2, MAX_PLAYERS = 4;

/** Joueur tel que vu par tous. `online` : connecté en ce moment. */
export type LivePlayer = { id: string; name: string; dog: DogKind; team: number; online: boolean; host: boolean };

/** Salle, telle que vue par ses joueurs (et, sans les joueurs, dans la liste des salles). */
export type LiveRoom = {
  id: string;
  name: string;
  kind: LiveKind;
  /** nombre de joueurs choisi à la création (2 à 4) : la partie se lance quand la salle est complète */
  size: number;
  /** coop : difficulté */
  level: ClassicMode;
  map: string;
  status: "lobby" | "playing" | "over";
  players: LivePlayer[];
};
export type LiveRoomSummary = Omit<LiveRoom, "players"> & { players: number; host: string };

/** Lancement : de quoi recréer la même partie (`dogs[i]` et `teams[i]` : chien du joueur `order[i]`). */
export type LiveStart = { map: string; mode: Game["mode"]; seed: number; dogs: DogKind[]; teams: number[]; order: string[] };

/**
 * État compact d'un pas :
 * - `d` chiens [x, y, sens, bouge, sonné, aboie] ; `s` brebis [x, y, sens, bouge, état, énergie ×100, enclos] ;
 * - `w` loups [id, x, y, sens, état] ; `m` mines qui ont sauté (indices) ; `sc` score du duel ;
 * - `ev` événements depuis l'envoi précédent (sons, effets).
 */
export type LiveSnap = {
  tick: number;
  d: [number, number, number, 0 | 1, 0 | 1, 0 | 1][];
  s: [number, number, number, 0 | 1, number, number, number][];
  w: [number, number, number, number, number][];
  m: number[];
  sc: number[] | null;
  ev: GameEvent[];
};

export const SHEEP_STATES = ["free", "penned", "down", "dead"] as const;
export const WOLF_STATES = ["hunt", "flee", "leave"] as const;

/** Navigateur → serveur. */
export type ClientMsg =
  | { t: "hello"; ticket: string }
  | { t: "create"; kind: LiveKind; size: number; name?: string }
  | { t: "join"; room: string }
  | { t: "leave" }
  /** son chien et (duel) son équipe */
  | { t: "me"; dog?: DogKind; team?: number }
  /** l'hôte : carte, difficulté (coop), nombre de joueurs */
  | { t: "setup"; map?: string; level?: ClassicMode; size?: number }
  | { t: "start" }
  /** retour à la salle d'attente après une partie (l'hôte) */
  | { t: "again" }
  /** commande : x, y entre -8 et 8, `b` : aboie (une fois) */
  | { t: "in"; x: number; y: number; b?: 1 }
  /** mesure du temps de réponse (le serveur renvoie `ts`) */
  | { t: "ping"; ts: number };

/** Serveur → navigateur. */
export type ServerMsg =
  | { t: "welcome"; you: { id: string; name: string } }
  | { t: "rooms"; rooms: LiveRoomSummary[] }
  | { t: "room"; room: LiveRoom | null }
  | { t: "start"; start: LiveStart }
  | { t: "snap"; snap: LiveSnap }
  | { t: "over"; over: NonNullable<Game["over"]> }
  | { t: "pong"; ts: number }
  | { t: "error"; message: string };

const r1 = (v: number) => Math.round(v * 10) / 10;

/** État compact de la partie (envoyé aux joueurs). */
export function snapshot(g: Game, ev: GameEvent[]): LiveSnap {
  return {
    tick: g.tick,
    d: g.dogs.map((d) => [r1(d.x), r1(d.y), d.dir, d.moving ? 1 : 0, d.stun > 0 ? 1 : 0, d.barkFx > 0 ? 1 : 0]),
    s: g.sheep.map((s) => [r1(s.x), r1(s.y), s.dir, s.moving ? 1 : 0, SHEEP_STATES.indexOf(s.state), Math.round(s.energy * 100) + (s.tired > 0 ? 1000 : 0), s.pen]),
    w: g.wolves.map((w) => [w.id, r1(w.x), r1(w.y), w.dir, WOLF_STATES.indexOf(w.state)]),
    m: g.mines.flatMap((m, i) => (m.boomTick !== null ? [i] : [])),
    sc: g.score ? [...g.score] : null,
    ev,
  };
}

/** Applique un état reçu à la partie recréée par le navigateur (positions précédentes gardées pour l'interpolation). */
export function applySnapshot(g: Game, snap: LiveSnap) {
  g.tick = snap.tick;
  snap.d.forEach(([x, y, dir, mv, stun], i) => {
    const d = g.dogs[i];
    if (!d) return;
    // barkFx : lancé par l'événement « bark » ci-dessous, puis décompté par le navigateur (animation de l'onde)
    Object.assign(d, { px: d.x, py: d.y, x, y, dir, moving: mv === 1, stun: stun ? 1 : 0 });
  });
  for (const e of snap.ev) {
    if (e.type !== "bark") continue;
    const d = g.dogs.find((x) => x.id === e.dog);
    if (d) d.barkFx = 0.5;
  }
  snap.s.forEach(([x, y, dir, mv, st, en, pen], i) => {
    const s = g.sheep[i];
    if (!s) return;
    Object.assign(s, { px: s.x, py: s.y, x, y, dir, moving: mv === 1, state: SHEEP_STATES[st] ?? "free", energy: (en % 1000) / 100, tired: en >= 1000 ? 1 : 0, pen });
  });
  const old = new Map(g.wolves.map((w) => [w.id, w]));
  g.wolves = snap.w.map(([id, x, y, dir, st]) => {
    const prev = old.get(id);
    return { id, x, y, px: prev?.x ?? x, py: prev?.y ?? y, vx: 0, vy: 0, dir: dir as 0, moving: true, state: WOLF_STATES[st] ?? "hunt", target: -1, ex: 0, ey: 0, t: 0 };
  });
  for (const i of snap.m) if (g.mines[i] && g.mines[i].boomTick === null) g.mines[i].boomTick = snap.tick;
  if (snap.sc) g.score = [...snap.sc];
}
