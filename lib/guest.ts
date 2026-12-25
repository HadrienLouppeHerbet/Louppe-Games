/**
 * Invité : tout tient dans le cookie `lg_eleve` (rien n'est gardé sur le serveur après la séance).
 * En plus du prénom et du nom : un avatar tiré au hasard à la connexion, le thème et les pièces d'échecs choisis sur le profil.
 */
import { allowsHat, cleanAvatar, randomAvatar, type AvatarConfig } from "./avatar/avatar.ts";
import { isChessSet, type ChessSet } from "./chess/sets.ts";
import { isTheme, type ThemeId } from "./themes.ts";

export type GuestCookie = { prenom: string; nom: string; avatar: AvatarConfig; theme?: ThemeId; chessSet?: ChessSet };

/** Tirage toujours identique pour un même nom : invités déjà connectés avant l'arrivée des avatars. */
function byName(name: string): AvatarConfig {
  let s = 7;
  for (const c of name) s = (s * 31 + c.codePointAt(0)!) % 2147483647;
  return combo(() => (s = (s * 16807 + 11) % 2147483647) / 2147483647);
}

/** Un animal ET un accessoire au hasard (les animaux déjà équipés, comme le chien samouraï, n'en portent pas d'autre). */
function combo(rng?: () => number): AvatarConfig {
  let a = randomAvatar(rng);
  while (!a.hat && allowsHat(a.animal)) a = randomAvatar(rng);
  return a;
}

/** Nouvel invité : un perso au hasard. */
export const newGuest = (s: { prenom: string; nom: string }): GuestCookie => ({ prenom: s.prenom, nom: s.nom, avatar: combo() });

export const encodeGuest = (g: GuestCookie) => encodeURIComponent(JSON.stringify(g));

/** Lit le cookie (modifiable par le visiteur : seules les valeurs connues sont gardées). */
export function decodeGuest(raw: string | undefined): GuestCookie | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(decodeURIComponent(raw)) as Record<string, unknown>;
    const prenom = String(o.prenom), nom = String(o.nom);
    return {
      prenom,
      nom,
      avatar: cleanAvatar(o.avatar) ?? byName(`${prenom} ${nom}`),
      ...(isTheme(o.theme) ? { theme: o.theme } : {}),
      ...(isChessSet(o.chessSet) ? { chessSet: o.chessSet } : {}),
    };
  } catch {
    return null;
  }
}
