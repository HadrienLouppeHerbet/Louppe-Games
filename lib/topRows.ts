/** Classement : nombre de lignes affichées en tête. */
export const TOP = 5;

/** Les 5 premiers, puis sa propre ligne si elle est plus bas ; `gap` : il faut une ligne « … » avant elle. */
export function topAndMine<T>(list: T[], isMine: (r: T) => boolean, top = TOP): { shown: T[]; gap: boolean } {
  const shown = list.slice(0, top);
  const mine = list.findIndex(isMine);
  if (mine >= top) return { shown: [...shown, list[mine]], gap: mine > top };
  return { shown, gap: false };
}
