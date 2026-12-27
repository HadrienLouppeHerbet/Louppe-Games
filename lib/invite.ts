/**
 * Invitation à une salle (QR code) : l'adresse mène à la page de connexion, qui demande prénom et nom
 * puis fait entrer directement dans la salle (app/page.tsx).
 */
/** Jeux en direct : la page du jeu rejoint elle-même la salle donnée dans l'adresse (useInvited). */
const LIVE: Record<string, string> = { kart: "/kart/multi", "dog-shepherd": "/dog-shepherd/multi", "tag-tag": "/tag-tag" };
const ROOMS = ["imposter", "werewolf", "gribouille", "petitbac", "codes", "train", "rummy", "president", "sillons", "affreux", "veilleurs", "alerte", "tarot", "alpage", "rural", "chess"];

export type Invite = { slug: string; id: string; /** page d'un jeu en direct, salle comprise */ live?: string };

export const invitePath = (slug: string, id: string) => `/?rejoindre=${slug}.${id}`;

/** Lit l'adresse (modifiable par le visiteur) : seuls les jeux connus sont acceptés. */
export function parseInvite(raw: string | null | undefined): Invite | null {
  const m = /^([a-z-]+)\.([A-Za-z0-9_-]{1,32})$/.exec(raw ?? "");
  if (!m) return null;
  const [, slug, id] = m;
  if (Object.hasOwn(LIVE, slug)) return { slug, id, live: `${LIVE[slug]}?salle=${id}` };
  return ROOMS.includes(slug) ? { slug, id } : null;
}
