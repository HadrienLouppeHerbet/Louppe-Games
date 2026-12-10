/**
 * Dog Shepherd côté serveur : parties lancées, vérification par rejeu, classement par temps et points.
 *
 * - Chaque partie est lancée par le serveur (graine tirée ici, gardée 2 h) ; à la fin, le navigateur envoie ses
 *   commandes, le serveur rejoue la partie (lib/dogshepherd/sim.ts) et ne croit que le résultat du rejeu.
 * - Classement par mode, toutes cartes confondues : meilleur temps de chaque élève inscrit, seulement les parties
 *   où toutes les brebis sont rentrées vivantes.
 * - Points : seuls les 10 premiers de chaque mode, selon leur place (retirés s'ils sont dépassés) :
 *   normal 500, 450… 50 ; facile la moitié ; difficile × 1,5. Calculés à la lecture, jamais stockés.
 */
import { randomBytes } from "node:crypto";
import { kv, withLock } from "../store.ts";
import { mapById } from "./maps.ts";
import { pointsFor } from "./pointsTable.ts";
import { DOGS, MAX_TICKS, MODES, replay, TICK_RATE, type DogKind, type InputLog, type Mode } from "./sim.ts";

export const GAME = "dog-shepherd";

export class DogError extends Error {}

/* ------------------------------ parties lancées ------------------------------ */

type Run = { sid: string | null; name: string | null; map: string; mode: Mode; dog: DogKind; seed: number; at: number };
const runKey = (id: string) => `ds:run:${id}`;
const RUN_TTL = 2 * 60 * 60;

export async function startRun(input: { map?: unknown; mode?: unknown; dog?: unknown }, who: { id?: string; name: string } | null) {
  const map = mapById(String(input.map ?? ""));
  if (!map) throw new DogError("Carte inconnue.");
  const mode = MODES.find((m) => m === input.mode);
  if (!mode) throw new DogError("Mode inconnu.");
  const dog = DOGS.find((d) => d.id === input.dog)?.id;
  if (!dog) throw new DogError("Chien inconnu.");
  const id = randomBytes(9).toString("hex");
  const seed = randomBytes(4).readUInt32BE(0);
  const run: Run = { sid: who?.id ?? null, name: who?.name ?? null, map: map.id, mode, dog, seed, at: Date.now() };
  await kv.set(runKey(id), run, RUN_TTL);
  return { runId: id, seed, map: map.id, mode, dog };
}

/* --------------------------------- classement --------------------------------- */

export type Best = { ticks: number; map: string; dog: DogKind; at: number };
type Stats = { games: number; perfect: number };
const bestKey = (mode: Mode) => `ds:best:${mode}`;
const STATS_KEY = "ds:stats";

export type RankRow = { id: string; rank: number; ticks: number; map: string; dog: DogKind; at: number; points: number };

/** Classement d'un mode : meilleur temps d'abord ; à temps égal, le premier arrivé devant. */
export async function ranking(mode: Mode): Promise<RankRow[]> {
  const best = (await kv.get<Record<string, Best>>(bestKey(mode))) ?? {};
  return Object.entries(best)
    .sort(([, a], [, b]) => a.ticks - b.ticks || a.at - b.at)
    .map(([id, b], i) => ({ id, rank: i + 1, ...b, points: pointsFor(mode, i + 1) }));
}

/** Pour le classement général : points, parties, parties parfaites et places de chaque élève. */
export async function dogStats(): Promise<Map<string, { pts: number; games: number; wins: number; placeSum: number; placed: number }>> {
  const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {};
  const out = new Map<string, { pts: number; games: number; wins: number; placeSum: number; placed: number }>();
  for (const [id, s] of Object.entries(stats)) out.set(id, { pts: 0, games: s.games, wins: s.perfect, placeSum: 0, placed: 0 });
  for (const mode of MODES)
    for (const r of await ranking(mode)) {
      const o = out.get(r.id) ?? { pts: 0, games: 1, wins: 1, placeSum: 0, placed: 0 };
      o.pts += r.points;
      o.placeSum += r.rank;
      o.placed += 1;
      out.set(r.id, o);
    }
  return out;
}

/* ------------------------------------ fin ------------------------------------ */

export type Finish = {
  perfect: boolean;
  saved: number;
  lost: number;
  total: number;
  ticks: number;
  map: string;
  mode: Mode;
  /** élève inscrit, partie parfaite : place dans le classement du mode et meilleur temps */
  rank: number | null;
  best: number | null;
  newBest: boolean;
  points: number;
};

/** Vérifie les commandes (format, durée) avant de rejouer. */
function cleanLog(raw: unknown): InputLog {
  if (!Array.isArray(raw) || raw.length > 60000) throw new DogError("Partie invalide.");
  let last = -1;
  return raw.map((e) => {
    if (!Array.isArray(e) || e.length !== 4) throw new DogError("Partie invalide.");
    const [t, x, y, b] = e.map(Number);
    if (!Number.isInteger(t) || t < last || t > MAX_TICKS || !Number.isInteger(x) || !Number.isInteger(y) || Math.abs(x) > 8 || Math.abs(y) > 8 || (b !== 0 && b !== 1))
      throw new DogError("Partie invalide.");
    last = t;
    return [t, x, y, b as 0 | 1];
  });
}

/**
 * Fin de partie : rejoue, puis (élève inscrit, toutes les brebis sauvées) met à jour son meilleur temps.
 * Une partie ne sert qu'une fois. Le temps rejoué ne peut pas dépasser le temps réellement écoulé (+ marge).
 */
export async function finishRun(runId: string, rawLog: unknown, who: { id?: string } | null): Promise<Finish> {
  const key = runKey(String(runId ?? "").replace(/[^a-f0-9]/g, ""));
  const run = await kv.get<Run>(key);
  if (!run) throw new DogError("Partie introuvable ou déjà terminée.");
  if (run.sid && run.sid !== (who?.id ?? null)) throw new DogError("Cette partie n'est pas la tienne.");
  await kv.del(key);
  const log = cleanLog(rawLog);
  const g = replay({ mapId: run.map, mode: run.mode, seed: run.seed, dog: run.dog }, log);
  if (!g.over) throw new DogError("Partie pas terminée.");
  const elapsed = (Date.now() - run.at) / 1000;
  if (g.over.tick / TICK_RATE > elapsed + 5) throw new DogError("Partie invalide.");
  const res: Finish = { ...g.over, ticks: g.over.tick, map: run.map, mode: run.mode, rank: null, best: null, newBest: false, points: 0 };
  const sid = run.sid;
  if (!sid) return res;
  await withLock("ds:records", async () => {
    const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {};
    const s = (stats[sid] ??= { games: 0, perfect: 0 });
    s.games++;
    if (res.perfect) s.perfect++;
    await kv.set(STATS_KEY, stats);
    if (!res.perfect) return;
    const best = (await kv.get<Record<string, Best>>(bestKey(run.mode))) ?? {};
    const old = best[sid];
    if (!old || res.ticks < old.ticks) {
      best[sid] = { ticks: res.ticks, map: run.map, dog: run.dog, at: Date.now() };
      res.newBest = true;
      await kv.set(bestKey(run.mode), best);
    }
  });
  if (res.perfect) {
    const row = (await ranking(run.mode)).find((r) => r.id === sid);
    if (row) {
      res.rank = row.rank;
      res.best = row.ticks;
      res.points = row.points;
    }
  }
  return res;
}

/** Formateur : retire le temps d'un élève d'un mode (triche, erreur). */
export async function removeBest(mode: Mode, studentId: string) {
  await withLock("ds:records", async () => {
    const best = (await kv.get<Record<string, Best>>(bestKey(mode))) ?? {};
    delete best[studentId];
    await kv.set(bestKey(mode), best);
  });
}

/** Suppression du compte de l'élève : ses temps et ses compteurs. */
export async function deleteDogRecords(studentId: string) {
  await withLock("ds:records", async () => {
    for (const mode of MODES) {
      const best = (await kv.get<Record<string, Best>>(bestKey(mode))) ?? {};
      if (best[studentId]) {
        delete best[studentId];
        await kv.set(bestKey(mode), best);
      }
    }
    const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {};
    if (stats[studentId]) {
      delete stats[studentId];
      await kv.set(STATS_KEY, stats);
    }
  });
}
