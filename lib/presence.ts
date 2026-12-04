/**
 * Salles actives ou endormies : chaque fois qu'un joueur de la salle interroge le serveur (son écran le fait
 * toutes les quelques secondes tant que l'onglet est ouvert et visible), on note l'heure de son passage.
 * Une salle est « active » si un joueur est passé dans la dernière minute et demie, « endormie » sinon
 * (seuil ACTIVE_MS dans components/admin/Liveness.tsx).
 *
 * Pour ne pas écrire à chaque interrogation, chaque serveur n'écrit au plus qu'une fois toutes les 20 s par salle.
 */
import { kv } from "./store.ts";

const THROTTLE_MS = 20_000;
const TTL = 60 * 60 * 24;
const lastWrite = new Map<string, number>();
const seenKey = (prefix: string, id: string) => `${prefix}:seen:${id}`;

/** Un joueur de la salle vient de passer. */
export async function markSeen(prefix: string, id: string, now = Date.now()) {
  const k = seenKey(prefix, id);
  if (now - (lastWrite.get(k) ?? 0) < THROTTLE_MS) return;
  lastWrite.set(k, now);
  if (lastWrite.size > 2000) lastWrite.clear();
  await kv.set(k, now, TTL);
}

/** Ajoute à la vue formateur `idleMs` : le temps depuis le dernier passage d'un joueur (null : aucun joueur n'est encore venu). */
export async function withIdle<V extends object>(prefix: string, room: { id: string }, view: V, now = Date.now()) {
  const seen = await kv.get<number>(seenKey(prefix, room.id));
  return { ...view, idleMs: typeof seen === "number" ? Math.max(0, now - seen) : null };
}
