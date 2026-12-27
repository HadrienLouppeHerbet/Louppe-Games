/**
 * Gribouille, la palissade : qui regarde par-dessus les planches (calcul pur, testé).
 * La place manque pour toute une classe : on montre ceux qui viennent de répondre, et chacun garde sa place tant qu'il reste.
 */
export function seats(prev: string[], players: string[], feed: { id?: string }[], cap: number): string[] {
  const last = [...new Set(feed.map((f) => f.id).reverse())].filter((id): id is string => !!id && players.includes(id));
  const keep = new Set([...new Set([...last, ...players.filter((id) => prev.includes(id)), ...players])].slice(0, cap));
  const out: (string | null)[] = Array.from({ length: Math.min(cap, players.length) }, (_, i) => (keep.has(prev[i]) ? prev[i] : null));
  // ceux dont la place n'existe plus, puis les nouveaux, prennent les places libres
  const free = players.filter((id) => keep.has(id) && !out.includes(id));
  return out.map((id) => id ?? free.shift()!).filter(Boolean);
}
/** Moitié gauche et moitié droite de l'affiche. */
export const halves = <T>(list: T[]): [T[], T[]] => { const n = Math.ceil(list.length / 2); return [list.slice(0, n), list.slice(n)]; };
/** Dernière réponse affichée de chaque joueur. */
export const lastWords = (feed: { id?: string; text: string; ok?: boolean }[]) => new Map(feed.filter((f) => f.id && !f.ok).map((f) => [f.id!, f.text]));
