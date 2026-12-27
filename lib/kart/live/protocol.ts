/**
 * Grand Prix de la ferme à plusieurs : messages entre les navigateurs et le serveur en direct (`ds-live`, /ds-live/kart).
 * Salles et réglages en JSON ; état de la course en binaire (environ 450 octets, 20 fois par seconde).
 *
 * Le serveur fait la course (sim.ts, 60 pas/s) et fait foi. Le navigateur calcule la même course un peu en avance,
 * avec ses propres commandes, et se recale à chaque état reçu (client.ts) : l'engin répond sans attendre le réseau.
 */
import type { Finish } from "../records.ts";
import type { Level } from "../race.ts";
import { COUNTDOWN, createRace, DT, ITEM_IDS, type Kart, type Race, type VehicleId } from "../sim.ts";
import { buildTrack, locate, TRACKS } from "../track.ts";

export const KART_PATH = "/ds-live/kart";
export const MIN_PLAYERS = 2, MAX_KARTS = 6;
/** un état tous les 3 pas : 20 par seconde */
export const SNAP_EVERY = 3;
/** commande neutre (voir encode dans race.ts) */
export const NEUTRAL = 4;

export type KartPlayer = { id: string; name: string; car: VehicleId; online: boolean; host: boolean };
export type KartRoom = { id: string; name: string; circuit: string; level: Level; /** des robots complètent la grille */ bots: boolean; status: "lobby" | "loading" | "playing" | "over"; players: KartPlayer[] };
export type KartRoomSummary = Omit<KartRoom, "players"> & { players: number; host: string };
/** De quoi recréer la même course ; `id` : joueur (null : robot, avec sa force). */
export type KartStart = { circuit: string; seed: number; riders: { id: string | null; name: string; vehicle: VehicleId; skill?: number }[] };
export type KartResult = { kart: number; name: string; bot: boolean; /** centièmes ; null : pas arrivé */ time: number | null; lap: number | null }[];

export type ClientMsg =
  | { t: "hello"; ticket: string; /** version du jeu : une page restée ouverte sur l'ancienne est refusée */ rules: number } | { t: "create"; name?: string } | { t: "join"; room: string } | { t: "leave" }
  | { t: "me"; car: VehicleId } | { t: "setup"; circuit?: string; level?: Level; bots?: boolean }
  | { t: "start" } | { t: "ready" } | { t: "again" }
  /** à partir du pas `n`, ma commande est `c` (aussi envoyé régulièrement sans changement) */
  | { t: "in"; n: number; c: number } | { t: "ping"; ts: number };
/** Temps d'un joueur à son arrivée ; `helped` : un robot a conduit pour lui, le temps ne compte pas. */
export type Saved = Finish & { registered: boolean; helped?: boolean };
export type ServerMsg =
  | { t: "welcome"; you: { id: string; name: string } } | { t: "rooms"; rooms: KartRoomSummary[] } | { t: "room"; room: KartRoom | null }
  | { t: "start"; start: KartStart } | { t: "over"; result: KartResult } | { t: "saved"; saved: Saved } | { t: "pong"; ts: number } | { t: "error"; message: string };

/** pilote automatique d'un joueur qui a décroché */
export const autopilot = (id: number) => ({ skill: 0.9, lane: ((id * 37) % 7) - 3 });
export const raceFrom = (s: KartStart): Race => createRace(buildTrack(TRACKS.find((t) => t.id === s.circuit)!), s.riders, s.seed);

const ms = (v: number) => Math.max(0, Math.min(65535, Math.round(v * 1000)));
const KART = 70, DROP = 17;

/** État complet de la course au pas `n` ; `codes` : commande en cours de chaque engin ; `margin` : avance des commandes du destinataire (pas). */
export function pack(r: Race, n: number, codes: number[]): Uint8Array {
  const d = new DataView(new ArrayBuffer(16 + r.crates.length + r.drops.length * DROP + r.karts.length * KART));
  let o = 0;
  const u8 = (v: number) => { d.setUint8(o, v); o += 1; }, u16 = (v: number) => { d.setUint16(o, v); o += 2; }, f = (v: number) => { d.setFloat32(o, v); o += 4; };
  u8(0); // avance du destinataire, remplie par `address`
  d.setUint32(o, n); o += 4; d.setUint32(o, r.seed); o += 4; d.setUint32(o, r.count); o += 4;
  u8(r.crates.length); u8(r.drops.length); u8(r.karts.length);
  for (const c of r.crates) u8(Math.ceil(c.gone * 80));
  for (const x of r.drops) { u16(x.id & 65535); u8(x.kind === "mud" ? 0 : 1); f(x.x); f(x.z); u16(x.at); d.setInt16(o, Math.round(x.side * 100)); o += 2; u16(Math.round(x.life * 100)); }
  for (const k of r.karts) {
    for (const v of [k.x, k.z, k.heading, k.course, k.speed, k.steer, k.charge, k.boost, k.y, k.vy]) f(v);
    u8((k.drift + 1) | (k.trick ? 4 : 0) | (k.held ? 8 : 0) | (k.gasHeld ? 16 : 0) | (k.useHeld ? 32 : 0) | (k.bot ? 64 : 0) | (k.rev !== null ? 128 : 0));
    u8(codes[k.id] ?? NEUTRAL); u8(k.item ? ITEM_IDS.indexOf(k.item) + 1 : 0);
    for (const v of [k.since, k.shield, k.spin, k.bump, k.draft, k.rev ?? 0]) u16(ms(v));
    u16(k.at); d.setInt8(o, k.lap); o += 1;
    f(k.finish ?? NaN); f(k.bestLap ?? NaN); f(k.lapStart);
  }
  return new Uint8Array(d.buffer);
}
/** Copie pour un joueur, avec l'avance de ses commandes. */
export function address(buf: Uint8Array, margin: number) { const b = buf.slice(); b[0] = Math.max(-128, Math.min(127, Math.round(margin))) & 255; return b; }

export const stepOf = (buf: ArrayBuffer) => new DataView(buf).getUint32(1);

/** Remet la course dans l'état reçu. Renvoie le pas, l'avance de mes commandes et la commande de chaque engin. */
export function unpack(r: Race, buf: ArrayBuffer, bots: Kart["bot"][]): { n: number; margin: number; codes: number[] } {
  const d = new DataView(buf);
  let o = 0;
  const u8 = () => d.getUint8(o++), u16 = () => { o += 2; return d.getUint16(o - 2); }, u32 = () => { o += 4; return d.getUint32(o - 4); }, f = () => { o += 4; return d.getFloat32(o - 4); }, maybe = () => { const v = f(); return Number.isNaN(v) ? null : v; };
  const margin = d.getInt8(o++), n = u32(); r.seed = u32(); r.count = u32();
  const crates = u8(), drops = u8(), karts = u8(), codes: number[] = [];
  r.time = n * DT - COUNTDOWN;
  for (let i = 0; i < crates; i++) r.crates[i].gone = u8() / 80;
  r.drops = [];
  for (let i = 0; i < drops; i++) { const id = u16(), kind = u8() ? "bale" as const : "mud" as const, x = f(), z = f(), at = u16(); o += 2; const side = d.getInt16(o - 2) / 100; r.drops.push({ id, kind, x, z, at, side, life: u16() / 100 }); }
  for (let i = 0; i < karts; i++) {
    const k = r.karts[i];
    k.x = f(); k.z = f(); k.heading = f(); k.course = f(); k.speed = f(); k.steer = f(); k.charge = f(); k.boost = f(); k.y = f(); k.vy = f();
    const b = u8(); codes.push(u8()); const item = u8();
    k.drift = ((b & 3) - 1) as Kart["drift"]; k.trick = !!(b & 4); k.held = !!(b & 8); k.gasHeld = !!(b & 16); k.useHeld = !!(b & 32); k.bot = b & 64 ? bots[i] : null; k.item = item ? ITEM_IDS[item - 1] : null;
    k.since = u16() / 1000; k.shield = u16() / 1000; k.spin = u16() / 1000; k.bump = u16() / 1000; k.draft = u16() / 1000; const rev = u16() / 1000; k.rev = b & 128 ? rev : null;
    k.at = u16(); k.lap = d.getInt8(o++); k.finish = maybe(); k.bestLap = maybe(); k.lapStart = f();
    const s = r.track.samples[k.at]; k.side = s ? locate(r.track, k.x, k.z, k.at, 1).side : 0;
  }
  return { n, margin, codes };
}
