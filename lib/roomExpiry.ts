/**
 * Une salle dont la partie est terminée est supprimée 5 minutes après la fin
 * (tous les jeux : lib/rooms.ts, lib/imposter/repo.ts, lib/werewolf/repo.ts, et les salles d'élèves dans lib/hosted.ts).
 * Si on relance une partie (retour au salon, « Rejouer »), la salle n'est plus « terminée » et reste.
 */
export const ENDED_TTL_MS = 5 * 60_000;

type Endable = { phase?: unknown; endedAt?: number | null; updatedAt?: number };

/** À appeler avant d'enregistrer : note l'heure de fin de partie (ou l'efface si la partie a repris). */
export function markEnded(r: Endable, now = Date.now()) {
  if (r.phase === "end") {
    if (!r.endedAt) r.endedAt = now;
  } else if (r.endedAt) r.endedAt = null;
}

/** Partie terminée depuis au moins 5 minutes : la salle doit disparaître. */
export function endedLongAgo(r: Endable | null | undefined, now = Date.now()) {
  if (!r || r.phase !== "end") return false;
  const at = r.endedAt ?? r.updatedAt; // salles terminées avant cette règle : depuis leur dernière activité
  return typeof at === "number" && now - at >= ENDED_TTL_MS;
}
