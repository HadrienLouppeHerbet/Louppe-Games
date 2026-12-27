/**
 * Joueur parti = partie en pause (demande de l'utilisateur, 27/12/2026) : le jeu ne joue jamais à la place de quelqu'un
 * qui a quitté l'écran. Quand la partie attend un joueur absent, plus rien n'avance et les chronos sont arrêtés ;
 * à son retour, il retrouve le temps qui lui restait. L'hôte ou le formateur peut toujours retirer le joueur ou passer l'étape.
 *
 * Présence : l'écran d'un joueur interroge le serveur toutes les 2,5 s au plus tant que l'onglet est visible (lib/client.ts usePoll).
 * Un joueur présent mais trop lent reste soumis au tempo de la salle.
 * Fichier sans code serveur (importé par les règles des jeux) : le stockage est dans lib/rooms.ts.
 */

/** sans nouvelles depuis ce temps : le joueur est parti */
export const ABSENT_MS = 12_000;
/** temps laissé au minimum à celui qui revient */
export const BACK_MS = 15_000;
/** au-delà de ce nombre de joueurs (partie menée en classe), un téléphone en veille ne bloque pas tout le monde */
export const MAX_HUMANS = 8;

/** `who` : ceux que la partie attend (un groupe = une équipe, il suffit d'un présent) ; `until` : heure où le jeu jouerait à leur place */
export type Waits = { who: string[][]; until: number | null };
export type Standby = { since: number; ids: string[] };
export type Viewer = { pid: string; token: string } | null;
type P = { id: string; name?: string; token?: string; bot?: boolean; away?: boolean };
export type Holder = { id: string; updatedAt: number; phase?: unknown; players?: P[]; standby?: Standby | null };

/** Attente d'un seul joueur (null, ou un robot : personne). */
export const waitFor = (p: P | null | undefined, until: number | null): Waits => ({ who: p && !p.bot ? [[p.id]] : [], until });

/** Heures d'une salle décalées de la durée de la pause. */
const CLOCKS = ["actBy", "deadline", "turnAt", "lastActionAt", "phaseEndsAt", "nextAt"];
function shift(r: object, ms: number) {
  const o = r as Record<string, unknown>;
  for (const k of CLOCKS) if (typeof o[k] === "number") o[k] = (o[k] as number) + ms;
  const t = o.timer as { endsAt?: number | null } | null | undefined;
  if (t && typeof t.endsAt === "number") t.endsAt += ms;
}

/**
 * Met la pause à jour. `seen` : dernier passage connu de chaque joueur ; `viewer` : celui dont c'est la demande (il est donc là).
 * `hold` : ne pas faire avancer la partie ; `changed` : la salle est à enregistrer.
 */
export function settle(r: Holder, waits: (r: never) => Waits, seen: Record<string, number>, now: number, viewer: string | null, enter = true): { changed: boolean; hold: boolean } {
  const humans = (r.players ?? []).filter((p) => !p.bot).length;
  const live = r.phase !== "lobby" && r.phase !== "end" && humans >= 2 && humans <= MAX_HUMANS;
  const look = () => (live ? waits(r as never) : { who: [], until: null });
  // jamais vu (salle d'avant cette règle) : compté depuis le dernier changement de la salle
  const last = (id: string) => seen[id] ?? (r.standby ? 0 : r.updatedAt);
  const lastOf = (g: string[], v: string | null) => Math.max(...g.map((id) => (id === v ? now : last(id))));
  const gone = (v: string | null) => look().who.filter((g) => now - lastOf(g, v) > ABSENT_MS);
  const before = JSON.stringify(r.standby ?? null);

  // d'abord sans compter la demande en cours : celui qui revient était peut-être parti sans que personne ne le voie
  const out = gone(null);
  if (!r.standby && enter && out.length) r.standby = { since: Math.min(now, Math.max(r.updatedAt, Math.min(...out.map((g) => lastOf(g, null))))), ids: [] };
  if (r.standby) {
    const ids = gone(viewer).flat();
    if (ids.length) {
      r.standby.ids = ids;
      return { changed: JSON.stringify(r.standby) !== before, hold: true };
    }
    shift(r, Math.max(0, now - r.standby.since));
    r.standby = null;
    for (const p of r.players ?? []) if (p.away) p.away = false;
    const { who, until } = look();
    if (who.length && until !== null && until < now + BACK_MS) shift(r, now + BACK_MS - until);
    return { changed: true, hold: false };
  }
  // temps écoulé : il faut l'avoir revu depuis, sinon il vient peut-être de partir
  const { who, until } = look();
  return { changed: false, hold: until !== null && now >= until && who.some((g) => lastOf(g, viewer) < until) };
}

/** Avant une action pendant la pause : les chronos sont remis à l'heure, pour ne pas décaler ceux que l'action va lancer. */
export function thaw(r: Holder, now: number) {
  if (!r.standby) return;
  shift(r, Math.max(0, now - r.standby.since));
  r.standby.since = now;
}

/** Vue de la salle en pause : noms des absents, chronos arrêtés. */
export function standbyView(r: Holder, view: object): object {
  const s = r.standby;
  if (!s) return view;
  const v = { ...view } as Record<string, unknown>;
  for (const k of ["actBy", "deadline", "turnEndsAt", "phaseEndsAt"]) if (k in v) v[k] = null;
  const t = v.timer as { endsAt: number | null } | null | undefined;
  if (t && t.endsAt !== null) v.timer = { ...t, endsAt: null, left: Math.max(0, t.endsAt - s.since), paused: true };
  return { ...v, standby: s.ids.map((id) => r.players?.find((p) => p.id === id)?.name ?? "").filter(Boolean) };
}

/** Joueur de la salle qui fait la demande (identifiants vérifiés). */
export const viewerOf = (r: Holder, v: Viewer | undefined) => (v && r.players?.find((p) => p.id === v.pid && p.token === v.token)?.id) || null;
