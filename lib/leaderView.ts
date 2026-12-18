/**
 * Calculs de la page Classement (côté client, testables) : classements par jeu,
 * podium, place de l'élève connecté (ou de sa classe) et écart avec la place au-dessus.
 */
/**
 * `placeSum` / `placed` : pour le classement moyen par partie.
 * `score` : points du classement de ce jeu s'ils diffèrent de ceux comptés dans « tous les jeux » (Échecs : la cote).
 */
export type Stats = { pts: number; games: number; wins: number; placeSum?: number; placed?: number; score?: number };
export type Ranked<T> = T & Stats & { rank: number };
/** élève tel que renvoyé par /api/classement (points par jeu) */
export type RowLike<A = unknown> = { id: string; name: string; classe: string; avatar?: A; games: Record<string, Stats> };
/** une ligne de classement d'élève */
export type Entry<A = unknown> = Stats & { id: string; name: string; classe: string; avatar?: A };

export const ALL = "all";

const zero = (): Stats => ({ pts: 0, games: 0, wins: 0, placeSum: 0, placed: 0 });
const add = (a: Stats, b: Stats): Stats => ({
  pts: a.pts + b.pts, games: a.games + b.games, wins: a.wins + b.wins,
  placeSum: (a.placeSum ?? 0) + (b.placeSum ?? 0), placed: (a.placed ?? 0) + (b.placed ?? 0),
});

/** classement moyen par partie (null si aucune place connue) */
export const avgPlace = (s: Stats): number | null => (s.placed ? (s.placeSum ?? 0) / s.placed : null);

/** points d'un élève pour un jeu, ou pour tous les jeux */
export function statsFor(r: RowLike, game: string): Stats {
  if (game === ALL) return Object.values(r.games).reduce(add, zero());
  const s = r.games[game] ?? zero();
  return add(zero(), { ...s, pts: s.score ?? s.pts });
}

/** Tri par points puis victoires ; les ex æquo ont le même rang. */
export function ranked<T extends Stats>(list: T[], tie: (a: T, b: T) => number): (T & { rank: number })[] {
  const sorted = [...list].sort((a, b) => b.pts - a.pts || b.wins - a.wins || tie(a, b));
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || r.pts !== sorted[i - 1].pts || r.wins !== sorted[i - 1].wins) rank = i + 1;
    return { ...r, rank };
  });
}

/** classement des élèves ayant joué à ce jeu (ou à n'importe quel jeu) */
export function studentRanking<A>(rows: RowLike<A>[], game: string): (Entry<A> & { rank: number })[] {
  const players: Entry<A>[] = rows.map((r) => ({ id: r.id, name: r.name, classe: r.classe, avatar: r.avatar, ...statsFor(r, game) })).filter((r) => r.games > 0);
  return ranked(players, (a, b) => a.name.localeCompare(b.name, "fr"));
}

/** nombre d'élèves de chaque classe pris en compte dans son classement (les meilleurs) */
export const CLASS_TOP = 10;

/** `pts` : moyenne par élève de ses 10 meilleurs (arrondie) ; `total` : somme de leurs points ; `students` : élèves comptés */
export type ClassRow = Stats & { id: string; name: string; students: number; total: number };

/**
 * Classement des classes à la moyenne par élève des 10 meilleurs élèves de la classe (parmi ceux qui ont joué
 * à ce jeu, ou à n'importe quel jeu) : une classe nombreuse n'est pas avantagée, et les élèves qui jouent peu
 * ne font pas baisser la moyenne de leur classe.
 */
export function classRanking<A>(rows: RowLike<A>[], game: string): Ranked<ClassRow>[] {
  const by = new Map<string, Stats[]>();
  for (const r of rows) {
    const s = statsFor(r, game);
    if (s.games === 0) continue;
    by.set(r.classe, [...(by.get(r.classe) ?? []), s]);
  }
  const list: ClassRow[] = [...by].map(([name, all]) => {
    const top = [...all].sort((a, b) => b.pts - a.pts || b.wins - a.wins).slice(0, CLASS_TOP);
    const c = top.reduce(add, zero());
    return { ...c, id: name, name, students: top.length, total: c.pts, pts: Math.round(c.pts / top.length) };
  });
  return ranked(list, (a, b) => b.total - a.total || a.name.localeCompare(b.name, "fr", { numeric: true }));
}

export type Place<T extends Stats & { rank: number }> = {
  me: T;
  total: number;
  /** points qu'il manque pour rattraper la place juste au-dessus (null : déjà premier) */
  toNext: { pts: number; rank: number } | null;
  /** avancée vers la place au-dessus, de 0 à 1 */
  progress: number;
};

/** Sa place dans un classement (null s'il n'y figure pas). */
export function placeOf<T extends Stats & { id: string; rank: number }>(list: T[], id: string | null | undefined): Place<T> | null {
  const i = id == null ? -1 : list.findIndex((r) => r.id === id);
  if (i < 0) return null;
  const me = list[i];
  const above = [...list.slice(0, i)].reverse().find((r) => r.rank < me.rank);
  if (!above) return { me, total: list.length, toNext: null, progress: 1 };
  // à égalité de points, il faut au moins un point de plus pour passer devant
  const pts = Math.max(1, above.pts - me.pts + (above.wins > me.wins ? 1 : 0));
  return { me, total: list.length, toNext: { pts, rank: above.rank }, progress: above.pts > 0 ? Math.min(1, me.pts / above.pts) : 0 };
}
