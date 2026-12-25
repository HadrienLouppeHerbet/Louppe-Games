/**
 * Tempo d'une partie, choisi à la création de la salle puis verrouillé (personne ne peut plus le changer) :
 * rapide, normal, tranquille ou sans limite. Jeux au tour par tour : temps de chaque tour (turnMs, untimed).
 * Seul contre des robots : jamais de limite.
 *
 * Chrono des étapes (Rural Empire, Le Dernier Wagon) : chaque étape a une durée ; à la fin du temps, le jeu passe
 * à l'étape suivante. L'hôte de la salle (ou le formateur) peut mettre en pause, ajouter du temps et passer l'étape.
 */
export type Speed = "lent" | "normal" | "rapide" | "libre";
export const SPEEDS: Record<Speed, { label: string; en: string; factor: number }> = {
  rapide: { label: "Rapide", en: "Fast", factor: 0.6 },
  normal: { label: "Normal", en: "Normal", factor: 1 },
  lent: { label: "Tranquille", en: "Relaxed", factor: 1.5 },
  libre: { label: "Sans limite", en: "No limit", factor: 1 },
};
export const SPEED_IDS = Object.keys(SPEEDS) as Speed[];
export const speedOf = (v: unknown): Speed => (SPEED_IDS.includes(v as Speed) ? (v as Speed) : "normal");
/** Durée d'une étape au rythme choisi, arrondie à 5 s. */
export const stepMs = (baseSeconds: number, speed: Speed | undefined) => Math.max(5, Math.round((baseSeconds * SPEEDS[speedOf(speed)].factor) / 5) * 5) * 1000;

type Table = { solo?: boolean; speed?: Speed; players: { bot?: boolean }[] };
/** Un seul vrai joueur (contre des robots) : il prend son temps. */
export const alone = (r: Table) => !!r.solo || r.players.filter((p) => !p.bot).length < 2;
/** Aucune limite de temps par tour. */
export const untimed = (r: Table) => r.speed === "libre" || alone(r);
/** Temps d'un tour (ms) au tempo de la salle. */
export const turnMs = (r: Table, baseMs: number) => stepMs(baseMs / 1000, r.speed);

/**
 * Jeux où le tempo se choisit à la création. `base` : secondes au tempo normal ; `per` : ce que dure ce temps ;
 * `def` : tempo proposé au départ ; `ids` : tempos possibles (tous par défaut).
 */
export const TEMPO: Record<string, { base: number; per: "turn" | "plan" | "phase" | "game"; def?: Speed; ids?: Speed[] }> = {
  president: { base: 25, per: "turn" },
  sillons: { base: 30, per: "turn" },
  affreux: { base: 60, per: "turn" },
  veilleurs: { base: 75, per: "turn" },
  alerte: { base: 90, per: "turn" },
  tarot: { base: 20, per: "turn" },
  rummy: { base: 75, per: "turn" },
  alpage: { base: 120, per: "turn" },
  train: { base: 60, per: "plan" },
  // jeux d'ambiance : le chrono fait partie du jeu, pas de « sans limite »
  gribouille: { base: 80, per: "turn", ids: ["rapide", "normal", "lent"] },
  petitbac: { base: 90, per: "turn", ids: ["rapide", "normal", "lent"] },
  codes: { base: 90, per: "turn", ids: ["rapide", "normal", "lent"] },
  // chaque étape finit avec son chrono : pas de « sans limite »
  rural: { base: 0, per: "phase", ids: ["rapide", "normal", "lent"] },
  chess: { base: 0, per: "game", def: "libre" },
};
export const tempoIds = (slug: string) => TEMPO[slug]?.ids ?? SPEED_IDS;
export const tempoDef = (slug: string): Speed => TEMPO[slug]?.def ?? "normal";
/** Échecs : temps de chaque joueur pour toute la partie (minutes). */
export const CHESS_MINUTES: Record<Speed, number | null> = { rapide: 5, normal: 10, lent: 20, libre: null };
/** « 25 s par tour » */
export function tempoText(slug: string, s: Speed): [string, string] {
  const g = TEMPO[slug];
  if (!g || s === "libre") return ["", ""];
  if (g.per === "phase") return s === "normal" ? ["", ""] : s === "lent" ? ["temps × 1,5", "time × 1.5"] : ["temps × 0,6", "time × 0.6"];
  if (g.per === "game") return [`${CHESS_MINUTES[s]} min chacun`, `${CHESS_MINUTES[s]} min each`];
  const n = stepMs(g.base, s) / 1000, time = n < 90 ? `${n} s` : n % 60 ? `${Math.floor(n / 60)} min ${n % 60}` : `${n / 60} min`;
  return g.per === "plan" ? [`${time} pour programmer`, `${time} to plan`] : [`${time} par tour`, `${time} per turn`];
}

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
