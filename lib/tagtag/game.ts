/**
 * Tag-Tag : règles et simulation (serveur autoritaire, lib/tagtag/server.ts). Le navigateur n'envoie qu'une direction.
 *
 * - Un seul chat ; au contact, le rôle passe et le nouveau chat est ralenti pendant 1,45 s (protection).
 * - Pendant la manche, chaque fuyard (pas le chat, pas absent) gagne PTS_PER_SECOND points par seconde,
 *   doublés (SEEN_BONUS) tant que le chat est dans son champ de vision (`eyesOnCat` : il le voit, à moins de VISION).
 * - Les cartes (lib/tagtag/maps) ont des zones reliées par des passages : on change de zone en franchissant
 *   le seuil dans le bon sens ; deux joueurs de zones différentes ne se voient pas et ne se touchent pas.
 * - Ordre d'un pas : fin de manche d'abord, puis déplacements (passages compris), puis contact.
 * - `view` : ce qu'un joueur a le droit de recevoir (les positions des seuls joueurs qu'il voit).
 */
import { mapById } from "./maps/index.ts";
import type { TagMap } from "./world.ts";
import { PTS_PER_SECOND, SEEN_BONUS, VISION } from "./rules.ts";

export const animals = [
  "renard",
  "lapin",
  "ours",
  "panda",
  "border-collie",
  "koala",
  "tigre",
  "mouton",
  "cochon",
  "loup",
  "vache",
  "lion",
  "raton-laveur",
  "chouette",
  "souris",
  "manchot",
];
/**
 * Personnage : `g` modèle choisi par l'élève (0 garçon, 1 fille), `c` couleur du maillot (0 à 7).
 * Sans choix, le modèle alterne d'une place à l'autre. La couleur part de la place (n % 8) et prend la suivante libre
 * parmi les joueurs du même modèle : deux joueurs n'ont jamais la même tenue (tant qu'il reste une couleur libre).
 */
export type Model = 0 | 1;
export const COLOR_COUNT = 8;
export const defaultModel = (n: number): Model => ((n + Math.floor(n / COLOR_COUNT)) % 2) as Model;
export function dress(players: Player[], p: Player, g: Model = p.g ?? defaultModel(p.n)) {
  p.g = g;
  const taken = new Set(players.filter((q) => q !== p && (q.g ?? defaultModel(q.n)) === g).map((q) => q.c));
  for (let i = 0; i < COLOR_COUNT; i++) {
    const c = (p.n + i) % COLOR_COUNT;
    if (!taken.has(c)) return void (p.c = c);
  }
  p.c = p.n % COLOR_COUNT;
}

/** durée de la protection après une touche (ms) */
export const LOCK = 1450;

/**
 * `z` : zone ; `j` : nombre de passages franchis (le navigateur ne lisse pas le mouvement d'un saut) ;
 * `acc` : millièmes de point pas encore gagnés (les points restent entiers) ;
 * `k` : palier d'arrivée du dernier passage, désarmé tant que le joueur ne s'en est pas éloigné (pas d'aller-retour automatique).
 */
export type Player = { n: number; name: string; x: number; y: number; z: string; j: number; pts: number; away: number; g?: Model; c?: number; bot?: boolean; acc?: number; k?: { z: string; x: number; y: number } | null };
/** distance au palier d'arrivée au-delà de laquelle il est réarmé (l'arrivée est à 12) */
const REARM = 14;
export type Room = {
  code: string;
  map: string;
  cap: number;
  rounds: number;
  seconds: number;
  phase: "wait" | "ready" | "play" | "break" | "end";
  round: number;
  cat: number;
  until: number;
  lock: number;
  players: Player[];
  first: number;
  /** salle du formateur : il la lance depuis son espace (aucun joueur n'est l'hôte), et un absent ne met pas la partie en pause */
  teacher?: true;
};
/** `i` : heure du navigateur à l'envoi, renvoyée avec les états pour la prédiction (motion.ts) */
export type Input = { x: number; y: number; at: number; i?: number };
/** une commande sans nouvelle du navigateur reste valable ce temps (ms) : un trou du wifi n'arrête pas le coureur */
export const HOLD = 800;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b));
export const mapOf = (r: Pick<Room, "map">) => mapById(r.map);

/**
 * Franchissement d'un passage : les pieds passent la ligne du seuil dans le bon sens, assez près du centre.
 * Arrivée à 12 unités après le seuil du palier d'en face ; si elle est bloquée, le joueur reste où il était.
 */
function cross(m: TagMap, p: Player, x: number, y: number, a: number, b: number): boolean {
  for (const g of m.portals)
    for (const [s, o] of [
      [g.a, g.b],
      [g.b, g.a],
    ]) {
      if (s.zone !== p.z) continue;
      if (p.k && p.k.z === s.zone && p.k.x === s.x && p.k.y === s.y) continue;
      const u0 = (p.x - s.x) * s.dx + (p.y - s.y) * s.dy,
        u1 = (x - s.x) * s.dx + (y - s.y) * s.dy,
        v = (x - s.x) * s.dy - (y - s.y) * s.dx;
      if (Math.abs(v) >= g.half || u1 < 0 || u1 <= u0 || u0 > 4 || a * s.dx + b * s.dy <= 0) continue;
      const X = o.x - o.dy * v - o.dx * 12,
        Y = o.y + o.dx * v - o.dy * 12;
      if (m.free(o.zone, X, Y)) {
        p.x = X;
        p.y = Y;
        p.z = o.zone;
        p.j++;
        p.k = { z: o.zone, x: o.x, y: o.y };
      }
      return true;
    }
  return false;
}

/** Déplacement d'un joueur : un axe après l'autre, en glissant le long des obstacles. */
export function move(m: TagMap, p: Player, dx: number, dy: number) {
  if (p.k && (p.k.z !== p.z || Math.hypot(p.x - p.k.x, p.y - p.k.y) > REARM)) p.k = null;
  for (const [a, b] of [
    [dx, 0],
    [0, dy],
  ]) {
    if (!a && !b) continue;
    const x = p.x + a,
      y = p.y + b;
    if (m.free(p.z, x, y)) {
      p.x = x;
      p.y = y;
      continue;
    }
    if (cross(m, p, x, y, a, b)) return;
    // jusqu'au bord de l'obstacle
    let ok = 0,
      ko = 1;
    for (let i = 0; i < 8; i++) {
      const t = (ok + ko) / 2;
      if (m.free(p.z, p.x + a * t, p.y + b * t)) ok = t;
      else ko = t;
    }
    p.x += a * ok;
    p.y += b * ok;
  }
}

/** A voit-il B ? Même zone et, à l'intérieur, pas de mur entre leurs pieds. */
export function sees(m: TagMap, a: Player, b: Player) {
  if (a === b) return true;
  if (a.z !== b.z) return false;
  if (!m.hidden) return true;
  return !m.wall(a.z, a.x, a.y, b.x, b.y);
}

/** Le fuyard P a-t-il le chat dans son champ de vision ? (il le voit, et pas trop loin) */
export function eyesOnCat(m: TagMap, p: Player, cat: Player) {
  return p !== cat && sees(m, p, cat) && Math.hypot(p.x - cat.x, p.y - cat.y) <= VISION;
}

/** Le chat peut-il toucher P ? Même zone, à portée, ni mur ni base solide entre eux. */
export function canTouch(m: TagMap, cat: Player, p: Player) {
  return cat.z === p.z && Math.hypot(p.x - cat.x, p.y - cat.y) < m.reach && !m.solid(p.z, cat.x, cat.y, p.x, p.y) && sees(m, cat, p);
}

/**
 * Départs : le chat sur un départ qui change à chaque manche, puis chaque joueur au départ le plus éloigné
 * de ceux déjà placés, et jamais à moins d'un huitième de la carte du chat.
 */
export function places(m: TagMap, count: number, catIndex: number, round: number) {
  const spots = m.spawns;
  const cat = spots[(round * 7) % Math.min(spots.length, 40)];
  const away = m.W / 8;
  const out = new Array<{ z: string; x: number; y: number }>(count);
  out[catIndex] = cat;
  const taken = [cat];
  for (let i = 0; i < count; i++) {
    if (i === catIndex) continue;
    let best = spots[0],
      score = -1;
    for (const s of spots) {
      if (Math.hypot(s.x - cat.x, s.y - cat.y) < away) continue;
      const d = Math.min(...taken.map((t) => Math.hypot(s.x - t.x, s.y - t.y)));
      if (d > score) {
        score = d;
        best = s;
      }
    }
    out[i] = best;
    taken.push(best);
  }
  return out;
}

export function ready(r: Room, now: number) {
  r.round++;
  r.phase = "ready";
  r.until = now + 3000;
  r.lock = 0;
  const ps = r.players;
  const ci = (r.first + r.round - 1) % ps.length;
  r.cat = ps[ci].n;
  const spots = places(mapOf(r), ps.length, ci, r.round);
  ps.forEach((p, i) => {
    p.x = spots[i].x;
    p.y = spots[i].y;
    p.z = spots[i].z;
    p.j++;
    p.k = null;
    p.acc = 0;
  });
}

export function step(r: Room, inputs: Map<number, Input>, now: number, dt: number) {
  if (r.phase === "wait" || r.phase === "end") return;
  if (now >= r.until) {
    if (r.phase === "break") ready(r, now);
    else if (r.phase === "ready") {
      r.phase = "play";
      r.until = now + r.seconds * 1000;
    } else {
      r.phase = r.round === r.rounds ? "end" : "break";
      r.until = now + 4000;
    }
    return;
  }
  if (r.phase !== "play") return;
  const m = mapOf(r);
  const cat = r.players.find((p) => p.n === r.cat)!;
  for (const p of r.players) {
    const v = inputs.get(p.n);
    if (!v || p.away || now - v.at > HOLD) continue;
    const d = (dt * (p === cat ? (now < r.lock ? m.slow : m.catSpeed) : m.speed)) / Math.max(1, Math.hypot(v.x, v.y));
    move(m, p, d * v.x, d * v.y);
  }
  for (const p of r.players) {
    if (p === cat || p.away) continue;
    p.acc = (p.acc ?? 0) + dt * 1000 * PTS_PER_SECOND * (eyesOnCat(m, p, cat) ? SEEN_BONUS : 1);
    const won = Math.floor(p.acc / 1000);
    p.pts += won;
    p.acc -= won * 1000;
  }
  if (now < r.lock || cat.away) return;
  let nearest = Infinity,
    target = cat;
  for (const p of r.players)
    if (p !== cat && !p.away && canTouch(m, cat, p)) {
      const d = Math.hypot(p.x - cat.x, p.y - cat.y);
      if (d < nearest) {
        nearest = d;
        target = p;
      }
    }
  if (target !== cat) {
    r.cat = target.n;
    r.lock = now + LOCK;
  }
}

/** Joueur tel que tout le monde le voit dans la liste (sans position). */
export type Public = { n: number; name: string; pts: number; away: number; g: Model; c: number; bot?: true };
/** Joueur visible : sa position (le seul endroit où une position est envoyée). */
export type Seen = { n: number; x: number; y: number; z: string; j: number };
/** `near` : pour le chat seulement, pendant la manche, la direction (radians, 0 = vers la droite) du fuyard le plus proche. */
export type View = Omit<Room, "players" | "first"> & { players: Public[]; seen: Seen[]; me: number; near?: number };

/**
 * Boussole du chat : le fuyard le plus proche à vol d'oiseau, même s'il est caché ou dans une autre zone,
 * mais au même niveau (étage) que le chat s'il y en a un ; seule une direction est envoyée, jamais une position.
 */
export function nearest(m: TagMap, r: Room): number | undefined {
  const cat = r.players.find((p) => p.n === r.cat);
  if (!cat || r.phase !== "play") return undefined;
  const level = (z: string) => m.zones.find((q) => q.id === z)?.level ?? 0;
  const runners = r.players.filter((p) => p !== cat && !p.away);
  const same = runners.filter((p) => level(p.z) === level(cat.z));
  let best: Player | undefined,
    d = Infinity;
  for (const p of same.length ? same : runners) {
    const e = Math.hypot(p.x - cat.x, p.y - cat.y);
    if (e < d) {
      d = e;
      best = p;
    }
  }
  return best && Math.atan2(best.y - cat.y, best.x - cat.x);
}

/** position au centième : moitié moins d'octets envoyés */
const round = (v: number) => Math.round(v * 100) / 100;

/**
 * État court envoyé pendant une manche (~0,5 Ko au lieu de 4 pour 30 joueurs) : c chat, l protection, u fin de manche, p mes points,
 * d boussole, z ma zone (tous ceux que je vois y sont), s les joueurs vus par groupes de 4 : numéro, x × 10, y × 10, passages.
 */
export type Short = { c: number; l: number; u: number; p: number; d?: number; z: string; s: number[] };
export function shorten(v: View): Short {
  const me = v.players.find((p) => p.n === v.me);
  return {
    c: v.cat, l: v.lock, u: v.until, p: me?.pts ?? 0,
    ...(v.near === undefined ? {} : { d: Math.round(v.near * 100) / 100 }),
    z: v.seen.find((p) => p.n === v.me)?.z ?? "",
    s: v.seen.flatMap((p) => [p.n, Math.round(p.x * 10), Math.round(p.y * 10), p.j]),
  };
}
/** État court → vue complète, avec la dernière liste de joueurs reçue. */
export function expand(old: View, f: Short): View {
  const seen: Seen[] = [];
  for (let i = 0; i + 3 < f.s.length; i += 4) seen.push({ n: f.s[i], x: f.s[i + 1] / 10, y: f.s[i + 2] / 10, z: f.z, j: f.s[i + 3] });
  return { ...old, phase: "play", cat: f.c, lock: f.l, until: f.u, near: f.d, seen, players: old.players.map((p) => (p.n === old.me ? { ...p, pts: f.p } : p)) };
}

/** Ce que reçoit le joueur `n` : la liste publique (noms, points) et les seuls joueurs qu'il voit (lui compris). */
export function view(r: Room, n: number): View {
  const m = mapOf(r);
  const me = r.players.find((p) => p.n === n);
  const { players, first: _first, ...rest } = r;
  void _first;
  return {
    ...rest,
    players: players.map(({ n, name, pts, away, g, c, bot }) => ({ n, name, pts, away, g: g ?? defaultModel(n), c: c ?? n % COLOR_COUNT, ...(bot ? { bot: true as const } : {}) })),
    seen: me && r.phase !== "wait" && r.phase !== "end" ? players.filter((p) => sees(m, me, p)).map(({ n, x, y, z, j }) => ({ n, x: round(x), y: round(y), z, j })) : [],
    me: n,
    ...(n === r.cat && r.phase === "play" ? { near: nearest(m, r) } : {}),
  };
}
