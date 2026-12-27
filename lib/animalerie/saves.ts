/** La rue des animaux : les 3 parties de chaque élève inscrit, gardées sur le serveur (Redis). */
import { kv, withLock } from "../store.ts";
import { cleanSave, progress, type Save } from "./game.ts";

export const SLOTS = 3;
export type Saves = (Save | null)[];
const key = (id: string) => `animalerie:saves:${id}`, WHO = "animalerie:eleves", record = (id: string) => `animalerie:record:${id}`;

export async function getSaves(id: string): Promise<Saves> {
  const raw = (await kv.get<unknown[]>(key(id))) ?? [];
  return Array.from({ length: SLOTS }, (_, i) => cleanSave(raw[i]));
}
/** Écrit une partie (null : l'efface). Une sauvegarde plus ancienne que celle du serveur est ignorée. */
export async function putSave(id: string, slot: number, raw: unknown, now = Date.now()): Promise<Saves> {
  const save = raw === null ? null : cleanSave(raw);
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS || (raw !== null && !save)) throw new Error("Sauvegarde invalide.");
  if (save) save.at = Math.min(save.at, now);
  return withLock(`animalerie:${id}`, async () => {
    const all = await getSaves(id), old = all[slot];
    if (save && old && old.at > save.at) return all;
    // une partie effacée ou remplacée par une moins bonne reste au classement
    if (old && (!save || save.earned < old.earned)) await kv.set(record(id), top([await kv.get<Best>(record(id)), bestOf(old)]));
    all[slot] = save;
    await kv.set(key(id), all);
    await kv.sadd(WHO, id);
    return all;
  });
}
/** La meilleure partie d'un élève, gardée même s'il l'efface pour recommencer. */
export type Best = { coins: number; progress: number; served: number; minutes: number; at: number };
const bestOf = (s: Save): Best => ({ coins: Math.round(s.earned), progress: progress(s.built), served: s.served, minutes: Math.round(s.time / 60), at: s.at });
const top = (list: (Best | null | undefined)[]) => list.filter((b): b is Best => !!b).sort((a, b) => b.coins - a.coins || b.progress - a.progress || a.minutes - b.minutes)[0];
/** Classement : les pièces gagnées en tout dans sa meilleure partie. Même total : même place. */
export async function boards() {
  const ids = await kv.smembers(WHO);
  const rows = (await Promise.all(ids.map(async (id) => { const best = top([await kv.get<Best>(record(id)), ...(await getSaves(id)).map((s) => s && bestOf(s))]); return best && { id, ...best }; }))).filter((r) => !!r).sort((a, b) => b.coins - a.coins || b.progress - a.progress);
  return rows.map((r) => ({ ...r, rank: 1 + rows.filter((x) => x.coins > r.coins).length }));
}
