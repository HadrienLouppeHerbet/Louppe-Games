/**
 * Thèmes choisis par les joueurs, pour l'espace admin. Seuls les vrais choix comptent (pas le thème par défaut).
 * Inscrits : leur thème actuel (la classe Formateur n'est pas comptée, comme dans le tableau de bord).
 * Invités : un simple compteur, sans nom ; chaque invité compte une fois, pour son dernier choix.
 */
import { getSchool, isStaffClass } from "./school.ts";
import { kv, withLock } from "./store.ts";
import { THEMES, type ThemeId } from "./themes.ts";

export type ThemeCount = Record<ThemeId, number>;
export type ThemeStats = {
  members: ThemeCount;
  guests: ThemeCount;
  /** inscrits qui ont choisi un thème, et ceux qui ont encore celui par défaut */
  chosen: number;
  untouched: number;
};

const KEY = "themes:invites";
const zero = () => Object.fromEntries(THEMES.map((t) => [t.id, 0])) as ThemeCount;

/** Un invité choisit `next` ; `prev` : son choix d'avant, à retirer du compte. */
export async function countGuestTheme(prev: ThemeId | undefined, next: ThemeId) {
  if (prev === next) return;
  await withLock("themes", async () => {
    const n = { ...zero(), ...(await kv.get<Partial<ThemeCount>>(KEY)) };
    if (prev) n[prev] = Math.max(0, n[prev] - 1);
    n[next]++;
    await kv.set(KEY, n);
  });
}

export async function themeStats(): Promise<ThemeStats> {
  const [school, saved] = await Promise.all([getSchool(), kv.get<Partial<ThemeCount>>(KEY)]);
  const staff = new Set(school.classes.filter((c) => isStaffClass(c.name)).map((c) => c.id));
  const members = zero();
  let chosen = 0, untouched = 0;
  for (const s of school.students) {
    if (staff.has(s.classId)) continue;
    if (s.theme) {
      members[s.theme]++;
      chosen++;
    } else untouched++;
  }
  return { members, guests: { ...zero(), ...saved }, chosen, untouched };
}
