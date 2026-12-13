/**
 * Tableau de bord du formateur : fréquentation, jeux les plus joués, élèves qui jouent le plus.
 * Sources : l'historique des parties des inscrits (lib/history.ts) et le temps de présence (lib/activity.ts).
 * Un « joueur » d'un jour = un élève inscrit qui a joué une partie ou qui est venu sur le site ce jour-là.
 * La classe Formateur n'est pas comptée.
 */
import { forgetDay, minutesOn, parisDay } from "./activity.ts";
import { getHistory } from "./history.ts";
import { getSchool, isStaffClass } from "./school.ts";

export type DayStat = { day: string; players: number; games: number };
export type GameStat = { game: string; games: number; players: number };
export type StudentStat = { id: string; name: string; classe: string; games: number; days: number; minutes: number | null; fav: string | null };
export type Period = {
  days: DayStat[];
  players: number;
  games: number;
  /** minutes moyennes par élève et par jour de présence (null : pas encore mesuré) */
  minutes: number | null;
  best: DayStat | null;
  byGame: GameStat[];
  students: StudentStat[];
};
export type Dashboard = { week: Period; month: Period; since: string | null };

const DAY = 86400_000;
const TOP = 15;

/** Les `n` derniers jours (heure de Paris), du plus ancien à aujourd'hui. */
export function lastDays(n: number, now = Date.now()): string[] {
  // calcul sur la date du jour (en UTC à midi) : pas de jour sauté ni doublé aux changements d'heure
  const today = Date.parse(parisDay(now) + "T12:00:00Z");
  return Array.from({ length: n }, (_, i) => new Date(today - (n - 1 - i) * DAY).toISOString().slice(0, 10));
}

type Sample = { id: string; day: string; game: string };

/** Calcul pur (testé) : parties et minutes de présence → statistiques d'une période. */
export function period(days: string[], plays: Sample[], minutes: Map<string, Map<string, number>>, who: Map<string, { name: string; classe: string }>): Period {
  const inside = new Set(days);
  const ps = plays.filter((p) => inside.has(p.day));
  const seen = new Map<string, Set<string>>(days.map((d) => [d, new Set()]));
  for (const p of ps) seen.get(p.day)!.add(p.id);
  for (const d of days) for (const id of minutes.get(d)?.keys() ?? []) if (who.has(id)) seen.get(d)!.add(id);
  const dayStats = days.map((d) => ({ day: d, players: seen.get(d)!.size, games: ps.filter((p) => p.day === d).length }));
  const everyone = new Set(days.flatMap((d) => [...seen.get(d)!]));
  let sum = 0,
    count = 0;
  const perStudent = new Map<string, { sum: number; count: number }>();
  for (const d of days)
    for (const [id, m] of minutes.get(d) ?? []) {
      if (!who.has(id) || m <= 0) continue;
      sum += m;
      count++;
      const s = perStudent.get(id) ?? { sum: 0, count: 0 };
      s.sum += m;
      s.count++;
      perStudent.set(id, s);
    }
  const games = new Map<string, { games: number; players: Set<string> }>();
  for (const p of ps) {
    const g = games.get(p.game) ?? { games: 0, players: new Set() };
    g.games++;
    g.players.add(p.id);
    games.set(p.game, g);
  }
  const students: StudentStat[] = [...everyone].map((id) => {
    const mine = ps.filter((p) => p.id === id);
    const fav = new Map<string, number>();
    for (const p of mine) fav.set(p.game, (fav.get(p.game) ?? 0) + 1);
    const top = [...fav].sort((a, b) => b[1] - a[1])[0];
    const t = perStudent.get(id);
    return {
      id,
      name: who.get(id)!.name,
      classe: who.get(id)!.classe,
      games: mine.length,
      days: days.filter((d) => seen.get(d)!.has(id)).length,
      minutes: t ? Math.round(t.sum / t.count) : null,
      fav: top ? top[0] : null,
    };
  });
  students.sort((a, b) => b.games - a.games || b.days - a.days || (b.minutes ?? 0) - (a.minutes ?? 0) || a.name.localeCompare(b.name, "fr"));
  const best = dayStats.reduce<DayStat | null>((b, d) => (d.players > 0 && (!b || d.players >= b.players) ? d : b), null);
  return {
    days: dayStats,
    players: everyone.size,
    games: ps.length,
    minutes: count ? Math.round(sum / count) : null,
    best,
    byGame: [...games].map(([game, g]) => ({ game, games: g.games, players: g.players.size })).sort((a, b) => b.games - a.games),
    students: students.slice(0, TOP),
  };
}

export async function dashboard(now = Date.now()): Promise<Dashboard> {
  const days = lastDays(30, now);
  const school = await getSchool();
  const classes = new Map(school.classes.map((c) => [c.id, c.name]));
  const who = new Map(
    school.students
      .filter((s) => !isStaffClass(classes.get(s.classId)))
      .map((s) => [s.id, { name: s.name, classe: classes.get(s.classId) ?? "" }]),
  );
  const start = now - 31 * DAY;
  const plays: Sample[] = [];
  await Promise.all(
    [...who.keys()].map(async (id) => {
      for (const e of await getHistory(id)) if (e.at >= start) plays.push({ id, day: parisDay(e.at), game: e.game });
    }),
  );
  const minutes = new Map(await Promise.all(days.map(async (d) => [d, await minutesOn(d)] as const)));
  // listes de présence de plus de 40 jours : plus utiles
  void Promise.all(lastDays(45, now).slice(0, 15).map(forgetDay)).catch(() => {});
  const since = days.find((d) => (minutes.get(d)?.size ?? 0) > 0) ?? null;
  return { week: period(days.slice(-7), plays, minutes, who), month: period(days, plays, minutes, who), since };
}
