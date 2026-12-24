/** Ma petite animalerie : les 3 parties de chaque élève inscrit, gardées sur le serveur (Redis). */
import { kv, withLock } from "../store.ts";
import { cleanSave, progress, type Save } from "./game.ts";

export const SLOTS = 3;
export type Saves = (Save | null)[];
const key = (id: string) => `animalerie:saves:${id}`, WHO = "animalerie:eleves";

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
    all[slot] = save;
    await kv.set(key(id), all);
    await kv.sadd(WHO, id);
    return all;
  });
}
/** Pour le formateur : la partie la plus avancée de chacun. */
export async function boards() {
  const ids = await kv.smembers(WHO);
  const rows = await Promise.all(ids.map(async (id) => { const best = (await getSaves(id)).filter((s): s is Save => !!s).sort((a, b) => b.built.length - a.built.length || b.earned - a.earned)[0]; return best && { id, progress: progress(best.built), served: best.served, minutes: Math.round(best.time / 60), at: best.at }; }));
  return rows.filter((r) => !!r).sort((a, b) => b.progress - a.progress || b.served - a.served);
}
