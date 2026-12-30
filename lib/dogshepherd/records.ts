/**
 * Dog Shepherd côté serveur : parties lancées, vérification par rejeu, classement par temps et points.
 *
 * - Chaque partie est lancée par le serveur (graine tirée ici, gardée 2 h) ; à la fin, le navigateur envoie ses
 *   commandes, le serveur rejoue la partie (lib/dogshepherd/sim.ts) et ne croit que le résultat du rejeu.
 * - Classement par mode : la moyenne des meilleurs temps de l'élève sur les 7 cartes (parties où toutes les brebis
 *   sont rentrées vivantes) ; un élève n'est classé dans un mode qu'une fois les 7 cartes réussies.
 * - Points : seuls les 10 premiers de chaque mode, selon leur place (retirés s'ils sont dépassés) :
 *   normal 500, 450… 50 ; facile la moitié ; difficile × 1,5. Calculés à la lecture, jamais stockés.
 */
import { randomBytes } from "node:crypto";
import { logGame } from "../gameLog.ts";
import { kv, withLock } from "../store.ts";
import { CONTEST_MAPS, mapById, MAPS } from "./maps.ts";
import { pointsFor } from "./pointsTable.ts";
import { ALL_MODES, DOGS, isClassic, MAX_TICKS, MODE_INFO, MODES, replay, TICK_RATE, type ClassicMode, type DogKind, type InputLog, type Mode, type Tight } from "./sim.ts";

export const GAME = "dog-shepherd";

export class DogError extends Error {}

/* ------------------------------ parties lancées ------------------------------ */

/** `tight` : brebis plus proches au départ (absent des parties d'avant le 19/12/2026, rejouées avec leurs anciennes places) */
type Run = { sid: string | null; name: string | null; map: string; mode: Mode; dog: DogKind; seed: number; at: number; tight?: Tight };
const runKey = (id: string) => `ds:run:${id}`;
const RUN_TTL = 2 * 60 * 60;

export async function startRun(input: { map?: unknown; mode?: unknown; dog?: unknown; tight?: unknown }, who: { id?: string; name: string } | null) {
  const map = mapById(String(input.map ?? ""));
  if (!map) throw new DogError("Carte inconnue.");
  const mode = ALL_MODES.find((m) => m === input.mode);
  if (!mode) throw new DogError("Mode inconnu.");
  if (!!map.course !== (mode === "concours")) throw new DogError("Cette carte n'est pas jouable dans ce mode.");
  const dog = DOGS.find((d) => d.id === input.dog)?.id;
  if (!dog) throw new DogError("Chien inconnu.");
  const id = randomBytes(9).toString("hex");
  const seed = randomBytes(4).readUInt32BE(0);
  // demandé par la page : une page restée ouverte sur l'ancienne version garde l'ancien placement des deux côtés
  const tight: Tight = input.tight === 4 || input.tight === 3 || input.tight === 2 || input.tight === true ? input.tight : false;
  const run: Run = { sid: who?.id ?? null, name: who?.name ?? null, map: map.id, mode, dog, seed, at: Date.now(), tight };
  await kv.set(runKey(id), run, RUN_TTL);
  return { runId: id, seed, map: map.id, mode, dog, tight };
}

/* --------------------------------- classement --------------------------------- */

/** Meilleur temps d'un élève sur une carte (partie sans brebis perdue). */
export type Best = { ticks: number; dog: DogKind; at: number };
/** Temps d'un mode : élève → carte → meilleur temps. */
type Times = Record<string, Record<string, Best>>;
type Stats = { games: number; perfect: number };
const timesKey = (mode: ClassicMode) => `ds:times:${mode}`;
/** ancien format (un seul meilleur temps par mode, avant le classement par moyenne des 7 cartes) */
const oldKey = (mode: ClassicMode) => `ds:best:${mode}`;
const STATS_KEY = "ds:stats";
const MAP_IDS = MAPS.map((m) => m.id);

/** Reprend une fois les temps de l'ancien format : chacun devient le meilleur temps de sa carte. */
async function migrateOld() {
  const olds = await Promise.all(MODES.map((m) => kv.get<Record<string, Best & { map: string }>>(oldKey(m))));
  if (olds.every((o) => !o)) return;
  await withLock("ds:records", async () => {
    for (const mode of MODES) {
      const old = await kv.get<Record<string, Best & { map: string }>>(oldKey(mode));
      if (!old) continue;
      const t = (await kv.get<Times>(timesKey(mode))) ?? {};
      for (const [sid, b] of Object.entries(old)) {
        const mine = (t[sid] ??= {});
        if (!mine[b.map] || b.ticks < mine[b.map].ticks) mine[b.map] = { ticks: b.ticks, dog: b.dog, at: b.at };
      }
      await kv.set(timesKey(mode), t);
      await kv.del(oldKey(mode));
    }
  });
}

const getTimes = async (mode: ClassicMode) => (await kv.get<Times>(timesKey(mode))) ?? {};

/**
 * Ligne du classement d'un mode : seulement les élèves qui ont réussi les 7 cartes.
 * `avg` : moyenne de leurs meilleurs temps (en pas de simulation), `at` : dernière amélioration.
 */
export type RankRow = { id: string; rank: number; avg: number; at: number; points: number; maps: Record<string, number> };

const complete = (maps: Record<string, Best>) => MAP_IDS.every((id) => maps[id]);

/** Classement d'un mode : la plus petite moyenne des 7 cartes d'abord ; à égalité, le premier arrivé devant. */
export async function ranking(mode: ClassicMode): Promise<RankRow[]> {
  await migrateOld();
  const t = await getTimes(mode);
  return Object.entries(t)
    .filter(([, maps]) => complete(maps))
    .map(([id, maps]) => ({
      id,
      avg: MAP_IDS.reduce((sum, m) => sum + maps[m].ticks, 0) / MAP_IDS.length,
      at: Math.max(...MAP_IDS.map((m) => maps[m].at)),
      maps: Object.fromEntries(MAP_IDS.map((m) => [m, maps[m].ticks])),
    }))
    .sort((a, b) => a.avg - b.avg || a.at - b.at)
    .map((r, i) => ({ ...r, rank: i + 1, points: pointsFor(mode, i + 1) }));
}

/** Progression d'un élève : ses meilleurs temps par carte, dans chaque mode. */
export async function progress(sid: string): Promise<Record<ClassicMode, Record<string, number>>> {
  await migrateOld();
  const out = {} as Record<ClassicMode, Record<string, number>>;
  for (const mode of MODES) {
    const mine = (await getTimes(mode))[sid] ?? {};
    out[mode] = Object.fromEntries(Object.entries(mine).filter(([m]) => MAP_IDS.includes(m)).map(([m, b]) => [m, b.ticks]));
  }
  return out;
}

/** Formateur : les élèves pas encore classés (cartes réussies sur 7) dans un mode. */
export async function inProgress(mode: ClassicMode): Promise<{ id: string; done: number }[]> {
  const t = await getTimes(mode);
  return Object.entries(t)
    .map(([id, maps]) => ({ id, done: MAP_IDS.filter((m) => maps[m]).length }))
    .filter((r) => r.done < MAP_IDS.length && r.done > 0)
    .sort((a, b) => b.done - a.done);
}

/* --------------------------------- visionnage --------------------------------- */

/**
 * Partie enregistrée du record d'une carte dans un mode (tous élèves confondus) : la graine et les commandes
 * suffisent pour la rejouer à l'identique. Remplacée à chaque nouveau record. Les records d'avant cette
 * fonction n'ont pas de partie : ils restent affichés « sans vidéo » jusqu'à ce qu'ils soient battus.
 * Modes classiques : le meilleur temps ; Concours : le plus de points, puis le plus rapide.
 */
export type ReplayMode = ClassicMode | "concours";
export const REPLAY_MODES: ReplayMode[] = [...MODES, "concours"];
export type Replay = { sid: string; map: string; mode: ReplayMode; dog: DogKind; seed: number; ticks: number; points?: number; at: number; log: InputLog; tight?: Tight };
const replayKey = (mode: ReplayMode, map: string) => `ds:replay:${mode}:${map}`;
const replayMaps = (mode: ReplayMode) => (mode === "concours" ? CONTEST_MAPS.map((m) => m.id) : MAP_IDS);

/** Résultat d'un élève sur une carte (points = 0 hors Concours). */
type Entry = { sid: string; ticks: number; points: number; dog: DogKind; at: number };

async function entries(mode: ReplayMode, map: string): Promise<Entry[]> {
  if (mode === "concours") return Object.entries(await getContest(map)).map(([sid, b]) => ({ sid, ticks: b.ticks, points: b.points, dog: b.dog, at: b.at }));
  return Object.entries(await getTimes(mode)).flatMap(([sid, maps]) => (maps[map] ? [{ sid, ticks: maps[map].ticks, points: 0, dog: maps[map].dog, at: maps[map].at }] : []));
}

/** Le record d'une carte : le plus de points, puis le plus rapide ; à égalité, `prefer`, sinon le premier arrivé. */
function holder(list: Entry[], prefer?: string) {
  let best: Entry | null = null;
  for (const e of list) {
    if (
      !best ||
      e.points > best.points ||
      (e.points === best.points && (e.ticks < best.ticks || (e.ticks === best.ticks && (e.sid === prefer || (best.sid !== prefer && e.at < best.at)))))
    )
      best = e;
  }
  return best;
}

/** La partie gardée correspond toujours au résultat de l'élève (pas retiré par le formateur). */
const valid = (r: Replay, list: Entry[]) => list.some((e) => e.sid === r.sid && e.ticks === r.ticks && e.points === (r.points ?? 0));

/** Garde la partie si elle est (au moins à égalité) le record de la carte et meilleure que la partie gardée. */
async function keepReplay(mode: ReplayMode, run: Run, sid: string, ticks: number, points: number, log: InputLog) {
  const list = await entries(mode, run.map);
  const top = holder(list, sid);
  if (!top || top.sid !== sid || top.ticks !== ticks || top.points !== points) return;
  const old = await kv.get<Replay>(replayKey(mode, run.map));
  // à égalité avec une partie d'un autre élève déjà gardée : le premier arrivé reste
  if (old && old.sid !== sid && valid(old, list) && old.ticks === ticks && (old.points ?? 0) === points) return;
  const r: Replay = { sid, map: run.map, mode, dog: run.dog, seed: run.seed, ticks, points, at: Date.now(), log, tight: run.tight };
  await kv.set(replayKey(mode, run.map), r);
}

export type RecordCell = { map: string; sid: string; ticks: number; points: number; dog: DogKind; at: number; video: boolean };

/** Visionnage : le record de chaque carte dans chaque mode (Concours compris), et s'il a sa partie enregistrée. */
export async function mapRecords(): Promise<Record<ReplayMode, RecordCell[]>> {
  await migrateOld();
  const out = {} as Record<ReplayMode, RecordCell[]>;
  for (const mode of REPLAY_MODES) {
    out[mode] = [];
    for (const id of replayMaps(mode)) {
      const list = await entries(mode, id);
      const r = await kv.get<Replay>(replayKey(mode, id));
      const ok = r && valid(r, list) ? r : null;
      const top = holder(list, ok?.sid);
      if (!top) continue;
      out[mode].push({ map: id, sid: top.sid, ticks: top.ticks, points: top.points, dog: top.dog, at: top.at, video: !!ok && ok.sid === top.sid });
    }
  }
  return out;
}

/** La partie du record d'une carte, si elle est enregistrée et toujours le record. */
export async function getReplay(mode: ReplayMode, map: string): Promise<Replay | null> {
  if (!replayMaps(mode).includes(map)) return null;
  const r = await kv.get<Replay>(replayKey(mode, map));
  if (!r) return null;
  const list = await entries(mode, map);
  return valid(r, list) && holder(list, r.sid)?.sid === r.sid ? r : null;
}

/* ------------------------------- mode Concours ------------------------------- */

/** Meilleure partie d'un élève sur une carte du Concours : le plus de points, puis le plus rapide. */
export type ContestBest = { points: number; ticks: number; dog: DogKind; at: number };
const contestKey = (map: string) => `ds:contest:${map}`;
const getContest = async (map: string) => (await kv.get<Record<string, ContestBest>>(contestKey(map))) ?? {};
const better = (a: { points: number; ticks: number }, b: { points: number; ticks: number }) => a.points > b.points || (a.points === b.points && a.ticks < b.ticks);

export type ContestRow = { id: string; rank: number; score: number; ticks: number; at: number; points: number };

/** Classement d'une carte du Concours : le plus de points d'abord, puis le temps ; à égalité, le premier arrivé. */
export async function contestRanking(map: string): Promise<ContestRow[]> {
  const t = await getContest(map);
  return Object.entries(t)
    .map(([id, b]) => ({ id, score: b.points, ticks: b.ticks, at: b.at }))
    .sort((a, b) => b.score - a.score || a.ticks - b.ticks || a.at - b.at)
    .map((r, i) => ({ ...r, rank: i + 1, points: pointsFor("concours", i + 1) }));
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
  for (const m of CONTEST_MAPS)
    for (const r of await contestRanking(m.id)) {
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
  /** élève inscrit, partie parfaite : meilleur temps sur cette carte (et s'il vient d'être battu) */
  mapBest: number | null;
  newBest: boolean;
  /** cartes réussies dans ce mode (sur `maps`) */
  done: number;
  maps: number;
  /** classé (7 cartes réussies) : place, moyenne des 7 cartes et points */
  rank: number | null;
  avg: number | null;
  points: number;
  /** Concours : points de la partie, et meilleure partie de l'élève sur la carte */
  score: number | null;
  best: { points: number; ticks: number } | null;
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
 * Fin de partie : rejoue, puis (élève inscrit, toutes les brebis sauvées) met à jour son meilleur temps sur la carte.
 * Une partie ne sert qu'une fois. Le temps rejoué ne peut pas dépasser le temps réellement écoulé (+ marge).
 */
export async function finishRun(runId: string, rawLog: unknown, who: { id?: string } | null): Promise<Finish> {
  const key = runKey(String(runId ?? "").replace(/[^a-f0-9]/g, ""));
  const run = await kv.get<Run>(key);
  if (!run) throw new DogError("Partie introuvable ou déjà terminée.");
  if (run.sid && run.sid !== (who?.id ?? null)) throw new DogError("Cette partie n'est pas la tienne.");
  await kv.del(key);
  const log = cleanLog(rawLog);
  const g = replay({ mapId: run.map, mode: run.mode, seed: run.seed, dog: run.dog, tight: run.tight }, log);
  if (!g.over) throw new DogError("Partie pas terminée.");
  const elapsed = (Date.now() - run.at) / 1000;
  if (g.over.tick / TICK_RATE > elapsed + 5) throw new DogError("Partie invalide.");
  const { points: score = null, ...over } = g.over;
  const res: Finish = { ...over, ticks: g.over.tick, map: run.map, mode: run.mode, mapBest: null, newBest: false, done: 0, maps: MAP_IDS.length, rank: null, avg: null, points: 0, score, best: null };
  const sid = run.sid;
  await logGame(GAME, { at: Date.now(), n: 1, solo: true, ms: (res.ticks / TICK_RATE) * 1000, f: dogFacts(run.mode, run.map, res, [run.dog]), p: [{ w: res.perfect ? 1 : 0 }] }, sid);
  if (!sid) return res;
  if (run.mode === "concours") return finishContest(run, res, sid, log);
  if (!isClassic(run.mode)) return res;
  const mode = run.mode;
  await migrateOld();
  await withLock("ds:records", async () => {
    const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {};
    const s = (stats[sid] ??= { games: 0, perfect: 0 });
    s.games++;
    if (res.perfect) s.perfect++;
    await kv.set(STATS_KEY, stats);
    const t = await getTimes(mode);
    const mine = (t[sid] ??= {});
    if (res.perfect && (!mine[run.map] || res.ticks < mine[run.map].ticks)) {
      mine[run.map] = { ticks: res.ticks, dog: run.dog, at: Date.now() };
      res.newBest = true;
      await kv.set(timesKey(mode), t);
      await keepReplay(mode, run, sid, res.ticks, 0, log);
    }
    res.mapBest = mine[run.map]?.ticks ?? null;
    res.done = MAP_IDS.filter((m) => mine[m]).length;
  });
  const row = (await ranking(mode)).find((r) => r.id === sid);
  if (row) {
    res.rank = row.rank;
    res.avg = row.avg;
    res.points = row.points;
  }
  return res;
}

/** Faits d'une partie pour « Stats par jeu » (mêmes mots que l'historique). */
export const dogFacts = (mode: Mode, map: string, o: { saved: number; total: number; score?: number | null }, dogs: DogKind[]) => ({
  mode: MODE_INFO[mode].fr, map: mapById(map)?.name.fr ?? map, dogs: dogs.map((d) => DOGS.find((x) => x.id === d)?.name ?? d),
  ...(mode === "concours" ? { stars: o.score ?? 0 } : { saved: o.saved, total: o.total }),
});

/** Concours : garde la meilleure partie de l'élève sur la carte, et sa place. */
async function finishContest(run: Run, res: Finish, sid: string, log: InputLog): Promise<Finish> {
  const mine = { points: res.score ?? 0, ticks: res.ticks };
  await withLock("ds:records", async () => {
    const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {};
    const s = (stats[sid] ??= { games: 0, perfect: 0 });
    s.games++;
    await kv.set(STATS_KEY, stats);
    const t = await getContest(run.map);
    if (!t[sid] || better(mine, t[sid])) {
      t[sid] = { ...mine, dog: run.dog, at: Date.now() };
      res.newBest = true;
      await kv.set(contestKey(run.map), t);
      await keepReplay("concours", run, sid, mine.ticks, mine.points, log);
    }
    res.best = { points: t[sid].points, ticks: t[sid].ticks };
  });
  const row = (await contestRanking(run.map)).find((r) => r.id === sid);
  if (row) {
    res.rank = row.rank;
    res.points = row.points;
  }
  return res;
}

/** Formateur : retire le temps d'un élève sur une carte (triche, erreur) ; sans carte : tous ses temps du mode. */
export async function removeBest(mode: Mode, studentId: string, map?: string) {
  if (mode === "concours") {
    await withLock("ds:records", async () => {
      for (const m of CONTEST_MAPS) {
        if (map && m.id !== map) continue;
        const t = await getContest(m.id);
        if (!t[studentId]) continue;
        delete t[studentId];
        await kv.set(contestKey(m.id), t);
      }
    });
    return;
  }
  if (!isClassic(mode)) return;
  await migrateOld();
  await withLock("ds:records", async () => {
    const t = await getTimes(mode);
    if (!t[studentId]) return;
    if (map) delete t[studentId][map];
    if (!map || !Object.keys(t[studentId]).length) delete t[studentId];
    await kv.set(timesKey(mode), t);
  });
}

/** Suppression du compte de l'élève : ses temps et ses compteurs. */
export async function deleteDogRecords(studentId: string) {
  await migrateOld();
  await withLock("ds:records", async () => {
    for (const mode of MODES) {
      const t = await getTimes(mode);
      if (t[studentId]) {
        delete t[studentId];
        await kv.set(timesKey(mode), t);
      }
    }
    for (const m of CONTEST_MAPS) {
      const t = await getContest(m.id);
      if (t[studentId]) {
        delete t[studentId];
        await kv.set(contestKey(m.id), t);
      }
    }
    const stats = (await kv.get<Record<string, Stats>>(STATS_KEY)) ?? {};
    if (stats[studentId]) {
      delete stats[studentId];
      await kv.set(STATS_KEY, stats);
    }
  });
}
