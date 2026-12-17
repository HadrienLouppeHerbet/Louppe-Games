/**
 * Temps de réflexion de chaque joueur (indication seulement, aucune limite) : pour chacun, le temps total passé
 * sur ses coups, séparé entre le temps où il avait la partie ouverte à l'écran (« sur la page ») et le reste
 * (« ailleurs » : onglet caché, autre page, téléphone en veille…).
 *
 * L'écran d'un joueur interroge le serveur toutes les 2,5 s tant que l'onglet est visible (lib/client.ts usePoll).
 * Pendant son tour, deux passages à moins de GAP d'intervalle : il était sur la page entre les deux. Un trou plus long :
 * il était ailleurs. La durée de chaque coup vient des heures des coups (Room.startedAt, Room.at).
 *
 * Suivi par joueur et par partie de la salle dans une clé à part (pas d'écriture de la salle à chaque passage).
 */
import { kv } from "../store.ts";
import type { Room } from "./logic.ts";

/** au-delà de cet écart entre deux passages, le joueur n'était pas sur la page */
export const GAP = 8000;
const TTL = 7 * 24 * 60 * 60;

/** `seen` : dernier passage ; `plies[k]` : [temps sur la page pendant le coup k, dernier passage pendant ce coup] */
export type Track = { seen: number; plies: Record<number, [number, number]> };
export type Clock = Record<string, { total: number; here: number; on: boolean }>;

const key = (r: Room, pid: string) => `chess:clock:${r.id}:${r.gamesPlayed}:${pid}`;
const blank = (): Track => ({ seen: 0, plies: {} });
const turnStart = (r: Room, k: number) => (k === 0 ? r.startedAt : r.at?.[k - 1]);

/** Passage du joueur `pid` (son écran a interrogé le serveur). */
export function addPoll(t: Track, r: Room, pid: string, now: number): Track {
  const idx = r.players.findIndex((p) => p.id === pid);
  const k = r.moves.length;
  const start = turnStart(r, k);
  if (r.phase === "play" && idx >= 0 && k % 2 === idx && typeof start === "number") {
    const cur = t.plies[k] ?? [0, 0];
    if (t.seen && now - t.seen <= GAP) cur[0] += Math.max(0, now - Math.max(t.seen, start));
    cur[1] = now;
    t.plies[k] = cur;
  }
  t.seen = now;
  return t;
}

/** Temps de chaque joueur humain : total et part passée sur la page ; `on` : sur la page en ce moment. */
export function clockOf(r: Room, tracks: Record<string, Track>, now: number): Clock {
  const out: Clock = {};
  r.players.forEach((p, idx) => {
    if (p.bot) return;
    const t = tracks[p.id] ?? blank();
    let total = 0, here = 0;
    const plies = r.phase === "play" ? r.moves.length + 1 : r.moves.length;
    for (let k = idx; k < plies; k += 2) {
      const start = turnStart(r, k);
      const end = k < r.moves.length ? r.at?.[k] : now;
      if (typeof start !== "number" || typeof end !== "number") continue;
      const dur = Math.max(0, end - start);
      const [h, last] = t.plies[k] ?? [0, 0];
      // depuis son dernier passage jusqu'au coup (ou jusqu'à maintenant) : sur la page si le passage est récent
      const tail = last && end - last <= GAP ? Math.max(0, end - last) : 0;
      total += dur;
      here += Math.min(dur, h + tail);
    }
    out[p.id] = { total, here, on: !!t.seen && now - t.seen <= GAP };
  });
  return out;
}

export async function recordPoll(r: Room, pid: string, now = Date.now()) {
  if (r.phase !== "play") return;
  const k = key(r, pid);
  await kv.set(k, addPoll((await kv.get<Track>(k)) ?? blank(), r, pid, now), TTL);
}

export async function readClock(r: Room, now = Date.now()): Promise<Clock | null> {
  if (r.phase === "lobby") return null;
  const tracks: Record<string, Track> = {};
  for (const p of r.players) if (!p.bot) tracks[p.id] = (await kv.get<Track>(key(r, p.id))) ?? blank();
  return clockOf(r, tracks, now);
}
