/**
 * Journal des parties de chaque jeu, pour « Stats par jeu » (lib/gameStats.ts) : aucun nom ni identifiant.
 * Les parties jouées seulement par des formateurs n'y sont pas. Un échec ici ne gêne jamais une partie.
 */
import type { Rec } from "./gameFacts.ts";
import { getSchool, staffIds } from "./school.ts";
import { kv, withLock } from "./store.ts";

/** parties gardées par jeu (les plus anciennes partent) */
export const LOG_MAX = 1000;
/** au-delà, la salle est restée ouverte sans jouer : la durée ne veut rien dire */
const TOO_LONG = 3 * 3600_000;
const key = (slug: string) => `gamelog:${slug}`;

/** De la plus récente à la plus ancienne. */
export const getLog = async (slug: string) => (await kv.get<Rec[]>(key(slug))) ?? [];

/** Ajoute une partie. `by` : le joueur d'un jeu solo ; s'il est formateur, la partie n'est pas comptée. */
export async function logGame(slug: string, { ms, ...rec }: Rec, by?: string | null) {
  try {
    if (by && staffIds(await getSchool()).has(by)) return;
    const row: Rec = { ...rec, ...(ms && ms > 0 && ms < TOO_LONG ? { ms: Math.round(ms) } : {}) };
    await withLock(key(slug), async () => kv.set(key(slug), [row, ...(await getLog(slug))].slice(0, LOG_MAX)));
  } catch (e) {
    console.error("journal des parties", e);
  }
}
