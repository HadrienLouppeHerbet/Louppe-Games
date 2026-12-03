/**
 * Chrono des étapes (Rural Empire, Le Dernier Wagon) : chaque étape a une durée ; à la fin du temps, le jeu passe
 * à l'étape suivante. L'hôte de la salle (ou le formateur) peut mettre en pause, ajouter du temps, passer l'étape
 * et choisir le rythme (lent, normal, rapide).
 */
export type Speed = "lent" | "normal" | "rapide";
export const SPEEDS: Record<Speed, { label: string; en: string; factor: number }> = {
  lent: { label: "Lent", en: "Slow", factor: 1.5 },
  normal: { label: "Normal", en: "Normal", factor: 1 },
  rapide: { label: "Rapide", en: "Fast", factor: 0.6 },
};
export const SPEED_IDS = Object.keys(SPEEDS) as Speed[];
export const speedOf = (v: unknown): Speed => (SPEED_IDS.includes(v as Speed) ? (v as Speed) : "normal");
/** Durée d'une étape au rythme choisi, arrondie à 5 s. */
export const stepMs = (baseSeconds: number, speed: Speed | undefined) => Math.max(5, Math.round((baseSeconds * SPEEDS[speedOf(speed)].factor) / 5) * 5) * 1000;

/** Temps ajouté par le bouton « + 30 s ». */
export const ADD_MS = 30_000;

/** `key` : l'étape en cours (le chrono repart à chaque nouvelle étape) ; `endsAt` en marche, `left` en pause. */
export type StepTimer = { key: string; total: number; endsAt: number | null; left: number | null };
type Holder = { timer?: StepTimer | null; timerPaused?: boolean };

/**
 * Met le chrono à jour pour l'étape `key` (null : pas de chrono pour cette étape), de durée `ms`.
 * `frozen` : partie en pause. Renvoie `expired` quand le temps est écoulé : à l'appelant de passer l'étape.
 */
export function tickTimer(h: Holder, key: string | null, ms: number, now: number, frozen = false): { changed: boolean; expired: boolean } {
  const none = { changed: false, expired: false }, changed = { changed: true, expired: false };
  if (key === null) {
    if (!h.timer) return none;
    h.timer = null;
    return changed;
  }
  const paused = frozen || !!h.timerPaused;
  const t = h.timer;
  if (!t || t.key !== key) {
    h.timer = { key, total: ms, endsAt: paused ? null : now + ms, left: paused ? ms : null };
    return changed;
  }
  if (paused) {
    if (t.endsAt === null) return none;
    t.left = Math.max(0, t.endsAt - now);
    t.endsAt = null;
    return changed;
  }
  if (t.endsAt === null) {
    t.endsAt = now + (t.left ?? ms);
    t.left = null;
    return changed;
  }
  return now >= t.endsAt ? { changed: true, expired: true } : none;
}

/** L'étape n'a pas pu être passée automatiquement : on réessaie un peu plus tard. */
export function retryLater(h: Holder, now: number) {
  if (h.timer) {
    h.timer.endsAt = now + 15_000;
    h.timer.left = null;
  }
}

export function addTime(h: Holder, ms = ADD_MS) {
  const t = h.timer;
  if (!t) return;
  if (t.endsAt !== null) t.endsAt += ms;
  else t.left = (t.left ?? 0) + ms;
  t.total += ms;
}

/** Ce que voient les joueurs : échéance (en marche) ou temps restant (en pause). */
export const timerView = (h: Holder) =>
  h.timer ? { endsAt: h.timer.endsAt, left: h.timer.left, total: h.timer.total, paused: h.timer.endsAt === null } : null;
export type TimerView = ReturnType<typeof timerView>;
