/**
 * Grand Prix de la ferme côté serveur : le serveur tire la graine, puis rejoue les commandes envoyées à l'arrivée et ne croit que ce rejeu.
 * Un classement par circuit : le meilleur temps (3 tours) de chaque élève inscrit, tous niveaux de robots confondus. Pas de points.
 */
import { randomBytes } from "node:crypto";
import { kv, withLock } from "../store.ts";
import { circuitOf, LEVELS, MAX_STEPS, replay, RULES, type Level, type Log, type Setup } from "./race.ts";
import { VEHICLES, type VehicleId } from "./sim.ts";
import { TRACKS } from "./track.ts";

export const GAME = "kart";
export class KartError extends Error {}
type Run = Setup & { sid: string | null; at: number };
/** `time` et `lap` en centièmes de seconde */
export type Best = { time: number; lap: number; car: VehicleId; level: Level; at: number };
export type RankRow = Best & { id: string; rank: number };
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

export async function ranking(circuit: string): Promise<RankRow[]> {
  return Object.entries(await getTimes(circuit)).map(([id, b]) => ({ id, ...b })).sort((a, b) => a.time - b.time || a.at - b.at).map((r, i) => ({ ...r, rank: i + 1 }));
}

export type Finish = { circuit: string; level: Level; time: number; lap: number; place: number; best: number | null; record: boolean; rank: number | null };
/** Une course ne sert qu'une fois, et ne peut pas avoir duré moins que son propre temps. */
export async function finishRun(runId: string, rawLog: unknown, who: { id?: string } | null): Promise<Finish> {
  const key = runKey(runId.replace(/[^a-f0-9]/g, "")), run = await kv.get<Run>(key);
  if (!run) throw new KartError("Course introuvable ou déjà terminée.");
  if (run.sid && run.sid !== (who?.id ?? null)) throw new KartError("Cette course n'est pas la tienne.");
  await kv.del(key);
  const res = replay(run, cleanLog(rawLog));
  if (!res) throw new KartError("Course pas terminée.");
  if (res.time / 100 > (Date.now() - run.at) / 1000 + 5) throw new KartError("Course invalide.");
  const out: Finish = { ...res, circuit: run.circuit, level: run.level, best: null, record: false, rank: null };
  const sid = run.sid;
  if (!sid) return out;
  await withLock("kart:times", async () => {
    const t = await getTimes(run.circuit);
    if (!t[sid] || res.time < t[sid].time) { t[sid] = { time: res.time, lap: res.lap, car: run.car, level: run.level, at: Date.now() }; out.record = true; await kv.set(timesKey(run.circuit), t); }
    out.best = t[sid].time;
  });
  return out;
}

/** Formateur : retire le temps d'un élève sur un circuit. */
export async function removeBest(circuit: string, sid: string) {
  if (!TRACKS.some((t) => t.id === circuit)) return;
  await withLock("kart:times", async () => { const t = await getTimes(circuit); delete t[sid]; await kv.set(timesKey(circuit), t); });
}
