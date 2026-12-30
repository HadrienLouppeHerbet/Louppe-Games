/**
 * Une salle dont la partie est terminée est supprimée 5 minutes après la fin
 * (tous les jeux : lib/rooms.ts, lib/imposter/repo.ts, lib/werewolf/repo.ts, et les salles d'élèves dans lib/hosted.ts).
 * Si on relance une partie (retour au salon, « Rejouer »), la salle n'est plus « terminée » et reste.
 */
export const ENDED_TTL_MS = 5 * 60_000;

/** `playAt` : début de la partie en cours (0 : au salon ; absent : inconnu, partie commencée avant ce suivi) */
type Endable = { phase?: unknown; endedAt?: number | null; playAt?: number; createdAt?: number; updatedAt?: number };
/** salle créée depuis moins longtemps que ça et déjà en jeu : la partie commence (seul contre les robots) */
const JUST_CREATED = 10_000;

/** À appeler avant d'enregistrer : note l'heure de début et de fin de partie (ou efface la fin si une partie a repris). */
export function markEnded(r: Endable, now = Date.now()) {
  if (r.phase === "lobby") r.playAt = 0;
  else if (r.phase !== "end" && (r.playAt === 0 || r.endedAt || (r.playAt === undefined && now - (r.createdAt ?? 0) < JUST_CREATED))) r.playAt = now;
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
