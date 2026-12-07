/**
 * Ordre fixe des salles et relance automatique des parties.
 *  - Chaque salle reçoit un numéro (`num`) : le plus petit libre dans le jeu (une salle supprimée libère le sien).
 *    Toutes les listes (formateur et joueurs) sont triées par ce numéro : les salles ne bougent plus.
 *  - Une partie terminée est relancée RESTART_MS après le bilan, s'il reste assez de joueurs (sinon elle reste finie).
 */
import { kv, withLock } from "./store.ts";

export type Numbered = { id: string; num?: number | null; createdAt?: number };

/** Plus petit numéro libre (1, 2, 3…). */
export function freeNum(taken: Iterable<number | null | undefined>) {
  const used = new Set(taken);
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

/** Tri des salles : numéro, puis date de création, puis identifiant (jamais d'égalité). */
export const byNum = (a: Numbered, b: Numbered) =>
  (a.num ?? Number.MAX_SAFE_INTEGER) - (b.num ?? Number.MAX_SAFE_INTEGER) || (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id);

/**
 * Avant d'enregistrer une salle : lui donne un numéro si elle n'en a pas encore.
 * `index` : clé de l'ensemble des salles du jeu, `key` : clé d'une salle.
 */
export async function ensureNum(prefix: string, room: Numbered, index: string, key: (id: string) => string) {
  if (typeof room.num === "number") return;
  await withLock(`${prefix}:num`, async () => {
    const ids = (await kv.smembers(index)).filter((id) => id !== room.id);
    const others = await Promise.all(ids.map((id) => kv.get<Numbered>(key(id))));
    room.num = freeNum(others.map((r) => r?.num));
  });
}

/** Délai entre le bilan de fin de partie et la partie suivante. */
export const RESTART_MS = 20_000;

type Endable = { phase?: unknown; endedAt?: number | null };

/** Heure prévue de la relance (null : partie pas terminée). */
export const restartAt = (r: Endable) => (r.phase === "end" && typeof r.endedAt === "number" ? r.endedAt + RESTART_MS : null);

/** La relance est-elle due ? */
export const restartDue = (r: Endable, now = Date.now()) => {
  const at = restartAt(r);
  return at !== null && now >= at;
};

/** Relance la partie si c'est l'heure ; false si ce n'est pas l'heure ou s'il manque des joueurs. */
export function tryRestart<R extends Endable>(r: R, start: (r: R) => void, now = Date.now()) {
  if (!restartDue(r, now)) return false;
  try {
    start(r);
    return true;
  } catch {
    return false;
  }
}
