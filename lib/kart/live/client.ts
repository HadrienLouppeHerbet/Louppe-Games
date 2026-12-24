/**
 * Course à plusieurs, côté navigateur, sans affichage (testable). On calcule toute la course en avance sur le serveur :
 * mon engin avec mes vraies commandes, les autres en supposant qu'ils gardent la leur. À chaque état reçu, on repart de
 * cet état et on rejoue mes commandes depuis : s'il y a un écart, il est effacé en douceur à l'image (`drift`).
 */
import { decode } from "../race.ts";
import { DT, step, type Input, type Race } from "../sim.ts";
import { angle } from "../track.ts";
import { autopilot, NEUTRAL, raceFrom, stepOf, unpack, type KartStart } from "./protocol.ts";

/** avance voulue de mes commandes à leur arrivée au serveur (pas) : absorbe les à-coups du réseau */
const AHEAD = 4;
/** commande répétée au moins tous les 6 pas (100 ms) */
const REPEAT = 6;

export class NetRace {
  race: Race;
  me: number;
  /** pas en cours ici ; 0 : aucun état reçu */
  now = 0;
  /** écart à l'image de chaque engin, qui s'efface tout seul */
  drift: { x: number; z: number; h: number }[];
  /** mesures (essais) : corrections de mon engin et des autres, en mètres */
  stats = { mine: [] as number[], others: [] as number[], resync: 0, lead: 0 };
  private bots; private codes: number[]; private mine = new Map<number, number>();
  private rest = 0; private margin = AHEAD; private sent = -1; private sentAt = 0; private lastSnap = -1;
  private send: (n: number, c: number) => void;

  constructor(start: KartStart, me: number, send: (n: number, c: number) => void) {
    this.race = raceFrom(start); this.me = me; this.send = send;
    this.bots = this.race.karts.map((k) => k.bot ?? autopilot(k.id));
    this.codes = this.race.karts.map(() => NEUTRAL);
    this.drift = this.race.karts.map(() => ({ x: 0, z: 0, h: 0 }));
  }

  private advance(code: number) {
    const inputs: Record<number, Input> = {};
    for (const k of this.race.karts) if (!k.bot) inputs[k.id] = decode(k.id === this.me ? code : this.codes[k.id]);
    step(this.race, inputs);
  }

  /** À chaque image : fait avancer la course de `dt` secondes avec ma commande. */
  frame(dt: number, code: number) {
    const fade = Math.exp(-dt * 9);
    for (const d of this.drift) { d.x *= fade; d.z *= fade; d.h *= fade; }
    if (!this.now) return;
    // horloge : un peu plus vite ou moins vite pour garder la bonne avance
    this.rest += dt * (1 + Math.max(-0.12, Math.min(0.12, (AHEAD - this.margin) * 0.02)));
    for (; this.rest >= DT; this.rest -= DT) {
      this.now++; this.mine.set(this.now, code);
      if (code !== this.sent || this.now - this.sentAt >= REPEAT) { this.send(this.now, code); this.sent = code; this.sentAt = this.now; }
      this.advance(code);
    }
  }

  snap(buf: ArrayBuffer) {
    const n = stepOf(buf);
    if (n <= this.lastSnap) return;
    this.lastSnap = n;
    const before = this.race.karts.map((k) => ({ x: k.x, z: k.z, h: k.heading })), first = !this.now;
    const got = unpack(this.race, buf, this.bots); this.codes = got.codes;
    // trop en retard (onglet caché, gros à-coup) ou trop en avance : on se recale d'un coup
    const jump = first || this.now <= n || this.now - n > 90;
    if (jump) { this.now = n + 8; this.margin = AHEAD; this.mine.clear(); this.rest = 0; if (!first) this.stats.resync++; }
    else this.margin += (got.margin - this.margin) * 0.15;
    this.stats.lead = this.now - n;
    for (const s of this.mine.keys()) if (s <= n) this.mine.delete(s);
    for (let s = n + 1; s <= this.now; s++) this.advance(this.mine.get(s) ?? (this.sent < 0 ? NEUTRAL : this.sent));
    this.race.karts.forEach((k, i) => {
      const d = this.drift[i], dx = before[i].x - k.x, dz = before[i].z - k.z, off = Math.hypot(dx, dz);
      if (jump || off > 12) { d.x = d.z = d.h = 0; return; }
      d.x += dx; d.z += dz; d.h = angle(d.h + angle(before[i].h - k.heading));
      if (this.race.time > 0) (i === this.me ? this.stats.mine : this.stats.others).push(off);
    });
  }
}
