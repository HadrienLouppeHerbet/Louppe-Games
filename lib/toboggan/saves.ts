/** Splash Toboggan : cagnotte et records de chaque élève inscrit, gardés sur le serveur (Redis). C'est le serveur qui compte les pièces et fait payer. */
import { logGame } from "../gameLog.ts";
import { kv, withLock } from "../store.ts";
import { bank, cleanSave, limits, mapOf, MAPS, pick, type MapId, type Save } from "./game.ts";

const key = (id: string) => `toboggan:save:${id}`, runKey = (id: string) => `toboggan:run:${id}`, WHO = "toboggan:eleves";
/** Descente en cours : une seule à la fois par élève, oubliée au bout de 2 h. */
type Run = { id: string; map: MapId; seed: number; at: number };

export const getSave = async (id: string): Promise<Save> => cleanSave(await kv.get(key(id)));
async function change(id: string, f: (s: Save) => Save | Promise<Save>) {
  return withLock(`toboggan:${id}`, async () => {
    const s = await f(await getSave(id));
    await kv.set(key(id), s);
    await kv.sadd(WHO, id);
    return s;
  });
}

/** Départ : le serveur choisit la piste. */
export async function startRun(id: string, map: unknown, now = Date.now()) {
  const m = mapOf(map), s = await getSave(id);
  if (!m || !s.maps.includes(m.id)) throw new Error("Pas encore débloqué.");
  const run: Run = { id: crypto.randomUUID(), map: m.id, seed: Math.floor(Math.random() * 2 ** 31), at: now };
  await kv.set(runKey(id), run, 7200);
  return { run: run.id, seed: run.seed };
}
/**
 * Arrivée : les pièces ne sont comptées que si elles existaient sur cette piste et si le temps passé suffit pour aller si loin.
 * Une descente ne se compte qu'une fois : la deuxième demande est refusée.
 */
export async function finishRun(id: string, runId: unknown, dist: unknown, coins: unknown, now = Date.now()) {
  if (typeof dist !== "number" || typeof coins !== "number" || !(dist >= 0 && dist < 200000) || !Number.isInteger(coins) || coins < 0) throw new Error("Descente invalide.");
  let best = 0, record = false, done: Run | null = null;
  const save = await change(id, async (s) => {
    const run = await kv.get<Run>(runKey(id));
    if (!run || run.id !== runId) throw new Error("Cette descente a déjà été comptée.");
    const max = limits(mapOf(run.map)!, run.seed, dist);
    if (coins > max.coins || (now - run.at) / 1000 < max.seconds * 0.97 - 1.5) throw new Error("Descente invalide.");
    await kv.del(runKey(id));
    done = run;
    best = s.best[run.map] ?? 0;
    record = Math.floor(dist) > best;
    return bank(s, run.map, dist, coins);
  });
  const run = done as Run | null;
  if (run) await logGame("toboggan", { at: now, n: 1, solo: true, ms: now - run.at, f: { map: mapOf(run.map)!.name[0], record }, p: [{ w: record ? 1 : 0, s: Math.floor(dist), v: coins }] }, id);
  return { save, record };
}
export const choose = (id: string, kind: "skin" | "map", what: unknown, buy: boolean) => change(id, (s) => pick(s, kind, what, buy));

/** Classement d'une carte : la descente la plus longue de chacun. Même distance : même place. */
export async function boards(map: MapId) {
  const ids = await kv.smembers(WHO);
  const rows = (await Promise.all(ids.map(async (id) => { const s = await getSave(id); return { id, meters: s.best[map] ?? 0, skin: s.skin, earned: s.earned, runs: s.runs, maps: s.maps.length }; }))).filter((r) => r.meters > 0).sort((a, b) => b.meters - a.meters);
  return rows.map((r) => ({ ...r, rank: 1 + rows.filter((x) => x.meters > r.meters).length }));
}
export const mapParam = (x: string | null): MapId => mapOf(x)?.id ?? MAPS[0].id;
/** Suppression du compte de l'élève (droit à l'effacement). */
export async function deleteToboggan(id: string) { await kv.del(key(id)); await kv.del(runKey(id)); await kv.srem(WHO, id); }
