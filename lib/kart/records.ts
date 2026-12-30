/**
 * Grand Prix de la ferme côté serveur : le serveur tire la graine, puis rejoue les commandes envoyées à l'arrivée et ne croit que ce rejeu.
 * Un classement par circuit : le meilleur temps (3 tours) de chaque élève inscrit, seul ou à plusieurs, tous niveaux
 * de robots confondus. Les 10 premiers de chaque circuit ont des points au classement général (pointsTable.ts), perdus s'ils sont dépassés.
 */
import { randomBytes } from "node:crypto";
import { logGame } from "../gameLog.ts";
import { getSchool } from "../school.ts";
import { kv, withLock } from "../store.ts";
import { pointsFor } from "./pointsTable.ts";
import { circuitOf, LEVEL_NAMES, LEVELS, MAX_STEPS, replay, RULES, type Level, type Log, type Setup } from "./race.ts";
import { VEHICLES, type VehicleId } from "./sim.ts";
import { TRACKS } from "./track.ts";

export const GAME = "kart";
export class KartError extends Error {}
type Run = Setup & { sid: string | null; at: number };
/** `time` et `lap` en centièmes de seconde */
/** `multi` : temps fait dans une course à plusieurs */
export type Best = { time: number; lap: number; car: VehicleId; level: Level | "multi"; at: number };
export type RankRow = Best & { id: string; rank: number; points: number };
/** courses finies et gagnées par chaque élève inscrit */
type Stats = { games: number; wins: number };
const STATS_KEY = "kart:stats";
const runKey = (id: string) => `kart:run:${id}`, timesKey = (circuit: string) => `kart:times:${circuit}`;
const getTimes = async (circuit: string) => (await kv.get<Record<string, Best>>(timesKey(circuit))) ?? {};

export async function startRun(b: { circuit?: unknown; car?: unknown; level?: unknown; rules?: unknown }, sid: string | null) {
  if (b.rules !== RULES) throw new KartError("Le jeu a été mis à jour : recharge la page (F5) pour jouer.");
  const circuit = circuitOf(String(b.circuit)), car = String(b.car) as VehicleId, level = String(b.level) as Level;
  if (!circuit || !Object.hasOwn(VEHICLES, car) || !Object.hasOwn(LEVELS, level)) throw new KartError("Course inconnue.");
  const id = randomBytes(9).toString("hex"), seed = randomBytes(4).readUInt32BE(0);
  await kv.set(runKey(id), { circuit: circuit.id, car, level, seed, sid, at: Date.now() } satisfies Run, 2 * 60 * 60);
  return { runId: id, seed };
}

function cleanLog(raw: unknown): Log {
  if (!Array.isArray(raw) || raw.length > 20000) throw new KartError("Course invalide.");
  let last = -1;
  return raw.map((e) => {
    if (!Array.isArray(e) || e.length !== 2 || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || e[0] <= last || e[0] > MAX_STEPS || e[1] < 0 || e[1] > 35) throw new KartError("Course invalide.");
    last = e[0];
    return [e[0], e[1]] as [number, number];
  });
}

/** `ids` : élèves inscrits aujourd'hui (un compte supprimé ne prend la place de personne). */
export async function ranking(circuit: string, ids?: { has: (id: string) => boolean }): Promise<RankRow[]> {
  return Object.entries(await getTimes(circuit)).filter(([id]) => !ids || ids.has(id)).map(([id, b]) => ({ id, ...b })).sort((a, b) => a.time - b.time || a.at - b.at).map((r, i) => ({ ...r, rank: i + 1, points: pointsFor(i + 1) }));
}

const students = async () => new Set((await getSchool()).students.map((s) => s.id));

/** Garde le temps s'il bat le record de l'élève, compte la course ; renvoie son record, sa place et ses points sur ce circuit. */
export async function saveTime(circuit: string, sid: string, b: Best, won: boolean): Promise<Pick<Finish, "best" | "record" | "rank" | "points">> {
  let best = b.time, record = false;
  await withLock("kart:times", async () => {
    const t = await getTimes(circuit), stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {}, s = (stats[sid] ??= { games: 0, wins: 0 });
    if (!t[sid] || b.time < t[sid].time) { t[sid] = b; record = true; await kv.set(timesKey(circuit), t); }
    best = t[sid].time; s.games++; if (won) s.wins++;
    await kv.set(STATS_KEY, stats);
  });
  const row = (await ranking(circuit, await students())).find((r) => r.id === sid);
  return { best, record, rank: row?.rank ?? null, points: row?.points ?? 0 };
}

/** Pour le classement général : points de chaque élève (ses places sur les circuits), courses et victoires. */
export async function kartStats(ids: { has: (id: string) => boolean }) {
  const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {}, out = new Map<string, { pts: number; games: number; wins: number; placeSum: number; placed: number }>();
  for (const t of TRACKS) for (const r of await ranking(t.id, ids)) {
    const o = out.get(r.id) ?? { pts: 0, games: 0, wins: stats[r.id]?.wins ?? 0, placeSum: 0, placed: 0 };
    o.pts += r.points; o.placeSum += r.rank; o.placed++;
    // les courses d'avant ce compteur : au moins une par circuit classé
    o.games = Math.max(stats[r.id]?.games ?? 0, o.placed);
    out.set(r.id, o);
  }
  return out;
}

/** Suppression du compte de l'élève (droit à l'effacement). */
export async function deleteKartRecords(sid: string) {
  await withLock("kart:times", async () => {
    for (const t of TRACKS) { const all = await getTimes(t.id); if (all[sid]) { delete all[sid]; await kv.set(timesKey(t.id), all); } }
    const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {};
    if (stats[sid]) { delete stats[sid]; await kv.set(STATS_KEY, stats); }
  });
}

export type Finish = { circuit: string; level: Level | "multi"; time: number; lap: number; place: number; best: number | null; record: boolean; rank: number | null; /** points au classement général pour ce circuit */ points: number };
/** Une course ne sert qu'une fois, et ne peut pas avoir duré moins que son propre temps. */
export async function finishRun(runId: string, rawLog: unknown, who: { id?: string } | null): Promise<Finish> {
  const key = runKey(runId.replace(/[^a-f0-9]/g, "")), run = await kv.get<Run>(key);
  if (!run) throw new KartError("Course introuvable ou déjà terminée.");
  if (run.sid && run.sid !== (who?.id ?? null)) throw new KartError("Cette course n'est pas la tienne.");
  await kv.del(key);
  const res = replay(run, cleanLog(rawLog));
  if (!res) throw new KartError("Course pas terminée.");
  if (res.time / 100 > (Date.now() - run.at) / 1000 + 5) throw new KartError("Course invalide.");
  const out: Finish = { ...res, circuit: run.circuit, level: run.level, best: null, record: false, rank: null, points: 0 };
  await logGame(GAME, { at: Date.now(), n: 1, solo: true, ms: res.time * 10, f: { circuit: circuitOf(run.circuit)!.name[0], level: LEVEL_NAMES[run.level][0], car: VEHICLES[run.car].name[0] }, p: [{ w: res.place === 1 ? 1 : 0, v: res.place }] }, run.sid);
  return run.sid ? { ...out, ...(await saveTime(run.circuit, run.sid, { time: res.time, lap: res.lap, car: run.car, level: run.level, at: Date.now() }, res.place === 1)) } : out;
}

/** Formateur : retire le temps d'un élève sur un circuit. */
export async function removeBest(circuit: string, sid: string) {
  if (!TRACKS.some((t) => t.id === circuit)) return;
  await withLock("kart:times", async () => { const t = await getTimes(circuit); delete t[sid]; await kv.set(timesKey(circuit), t); });
}
