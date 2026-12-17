/**
 * Tag-Tag : mouvements affichés par le navigateur malgré le délai et les trous du réseau (serveur à ~100 ms, wifi de classe).
 *
 * - Son propre personnage est prédit : il part tout de suite, avec les mêmes règles que le serveur (`move`). Chaque état reçu
 *   dit quelle commande il avait prise en compte (`ack`) : on compare avec l'endroit où l'on pensait être à ce moment-là,
 *   et on rattrape l'écart en douceur.
 * - Les autres sont affichés avec un petit retard (DELAY), en glissant d'un état reçu au suivant ; s'il en manque un,
 *   ils continuent tout droit un court instant (AHEAD).
 * Le serveur reste seul juge des touches et des positions.
 */
import { clamp, move, type Player, type Seen } from "./game.ts";
import type { TagMap } from "./world.ts";

/** retard d'affichage des autres joueurs (ms) : un peu plus que l'écart entre deux états */
export const DELAY = 130;
/** au-delà du dernier état reçu, les autres continuent tout droit au plus ce temps (ms) */
const AHEAD = 150;
/** écart avec le serveur au-delà duquel on se replace d'un coup (unités de carte) */
const SNAP = 90;
/** sans nouvelle du serveur depuis ce temps (ms), on ne prédit plus */
const SILENCE = 1000;

/** `now` : heure du serveur ; `ack` : heure (navigateur) de la dernière commande prise en compte, reçue `age` ms avant l'état */
export type State = { now: number; stamp: number; seen: Seen[]; ack?: number; age?: number };
export type Steer = { x: number; y: number; speed: number };
type Spot = { t: number; x: number; y: number; z: string };

export function motion(m: TagMap) {
  let states: State[] = [];
  /** heure du serveur − heure du navigateur, d'après les états arrivés le plus vite */
  let offset = -Infinity;
  let self: Player | null = null;
  let trail: Spot[] = [];
  let apart = 0;
  let last = 0;

  /** où l'on pensait être à l'heure `t` */
  const was = (t: number) => {
    for (let i = trail.length - 1; i >= 0; i--) if (trail[i].t <= t) return trail[i];
    return undefined;
  };
  const place = (s: Seen) => {
    self = { n: s.n, name: "", x: s.x, y: s.y, z: s.z, j: s.j, pts: 0, away: 0 };
    trail = [];
    apart = 0;
  };

  return {
    /** état reçu du serveur ; `me` : mon numéro */
    push(s: State, me: number) {
      if (states.length && s.now <= states[states.length - 1].now) return;
      // l'estimation suit lentement si l'horloge ou le trajet change
      offset = Math.max(offset - 0.5, s.now - s.stamp);
      states.push(s);
      if (states.length > 12) states = states.slice(-12);
      const mine = s.seen.find((p) => p.n === me);
      if (!mine) return;
      if (!self || self.n !== me || s.ack === undefined) return place(mine);
      const then = was(s.ack + (s.age ?? 0));
      if (!then) return;
      if (then.z !== mine.z) {
        // porte franchie d'un côté et pas (encore) de l'autre : on laisse une chance, puis le serveur a raison
        if (++apart > 3) place(mine);
        return;
      }
      apart = 0;
      const dx = mine.x - then.x,
        dy = mine.y - then.y,
        d = Math.hypot(dx, dy);
      if (d > SNAP) return place(mine);
      if (d < 0.3 || self.z !== mine.z) return;
      const part = clamp(d / 40, 0.15, 0.5);
      if (!m.free(self.z, self.x + dx * part, self.y + dy * part)) return d > 20 ? place(mine) : undefined;
      self.x += dx * part;
      self.y += dy * part;
      for (const p of trail) if (p.z === mine.z) (p.x += dx * part), (p.y += dy * part);
    },
    /** joueurs à dessiner à l'heure `time` (navigateur) ; `steer` : ma commande (null : je ne suis pas prédit) */
    at(time: number, me: number, steer: Steer | null): Seen[] {
      const newest = states[states.length - 1];
      if (!newest) return [];
      const dt = clamp(time - last, 0, 100);
      last = time;
      if (self && steer && time - newest.stamp < SILENCE) {
        const l = Math.max(1, Math.hypot(steer.x, steer.y));
        if (steer.x || steer.y)
          for (let left = dt; left > 0; left -= 25) {
            const d = (Math.min(25, left) / 1000) * steer.speed;
            move(m, self, (d * steer.x) / l, (d * steer.y) / l);
          }
        trail.push({ t: time, x: self.x, y: self.y, z: self.z });
        if (trail.length > 200) trail = trail.slice(-150);
      }
      const t = time + offset - DELAY;
      let i = states.length - 1;
      while (i > 0 && states[i - 1].now >= t) i--;
      const b = states[i],
        a = states[i - 1];
      const out: Seen[] = [];
      for (const p of b.seen) {
        if (steer && self && p.n === me) continue;
        const q = a?.seen.find((o) => o.n === p.n);
        if (!q || q.j !== p.j || q.z !== p.z) {
          out.push(p);
          continue;
        }
        const k = clamp((t - a.now) / (b.now - a.now), 0, 1 + AHEAD / (b.now - a.now));
        out.push({ ...p, x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k });
      }
      if (!steer || !self) return out;
      // je viens de changer de zone : les joueurs de l'ancienne ne sont plus autour de moi
      const z = self.z;
      return [...out.filter((p) => p.z === z), { n: me, x: self.x, y: self.y, z, j: self.j }];
    },
    /** nouvelle manche, pause : on repart des positions du serveur */
    reset() {
      states = [];
      self = null;
      trail = [];
      apart = 0;
    },
  };
}
