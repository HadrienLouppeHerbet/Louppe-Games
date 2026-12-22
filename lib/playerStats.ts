/**
 * Statistiques d'un joueur inscrit, pour le formateur (page /admin/joueurs).
 * Sources : historique des 100 dernières parties (lib/history.ts), points et classements (lib/points.ts),
 * temps de présence des 30 derniers jours (lib/activity.ts), cote aux échecs, temps de Dog Shepherd.
 */
import { minutesOn, parisDay } from "./activity.ts";
import { getRating } from "./chess/rating.ts";
import { lastDays } from "./dashboard.ts";
import { MAPS } from "./dogshepherd/maps.ts";
import { progress, ranking } from "./dogshepherd/records.ts";
import { MODES, TICK_RATE, type ClassicMode } from "./dogshepherd/sim.ts";
import { getHistory, placeOfEntry, type GameResult, type HistoryEntry } from "./history.ts";
import { ALL, studentRanking } from "./leaderView.ts";
import { leaderboard } from "./points.ts";
import { getSchool } from "./school.ts";
import type { AvatarConfig } from "./avatar/avatar.ts";
import { isSolo } from "./soloGame.ts";

export { isSolo };

export type PlayerListItem = { id: string; name: string; classe: string; games: number };

export type DayPlay = { day: string; games: number; minutes: number };
export type GameLine = {
  game: string;
  /** parties dans l'historique (contre les robots comprises) */
  played: number;
  wins: number;
  draws: number;
  losses: number;
  /** place moyenne (parties dont la place est connue) */
  avgPlace: number | null;
  last: number;
  /** classement de ce jeu (parties comptées au classement) */
  pts: number | null;
  rank: number | null;
  of: number;
};
export type Tally = { games: number; wins: number; draws: number; losses: number; winRate: number | null };
export type Summary = {
  total: number;
  results: Record<GameResult, number>;
  /** part de victoires, en % (null : aucune partie) */
  winRate: number | null;
  days: DayPlay[];
  activeDays: number;
  /** minutes moyennes par jour de présence mesuré (30 jours) */
  avgMinutes: number | null;
  totalMinutes: number;
  /** lundi → dimanche */
  weekdays: number[];
  /** 0 h → 23 h (heure de Paris) */
  hours: number[];
  bestStreak: number;
  streak: number;
  /** seul (Dog Shepherd, contre les robots) ou à plusieurs */
  solo: Tally;
  multi: Tally;
  bestGame: HistoryEntry | null;
  first: number | null;
  last: number | null;
  games: Omit<GameLine, "pts" | "rank" | "of">[];
  /** l'historique, la partie la plus récente d'abord */
  recent: HistoryEntry[];
};

const HOUR = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" });
const parisHour = (t: number) => Number(HOUR.formatToParts(t).find((x) => x.type === "hour")!.value);
/** 0 = lundi … 6 = dimanche */
const parisWeekday = (t: number) => (new Date(parisDay(t) + "T12:00:00Z").getUTCDay() + 6) % 7;

function tally(list: HistoryEntry[]): Tally {
  const wins = list.filter((e) => e.result === "win").length;
  const draws = list.filter((e) => e.result === "draw").length;
  return { games: list.length, wins, draws, losses: list.length - wins - draws, winRate: list.length ? Math.round((wins / list.length) * 100) : null };
}

/** Calcul pur (testé) : historique (le plus récent d'abord) et minutes par jour → statistiques. */
export function summarize(history: HistoryEntry[], minutes: Map<string, number>, days: string[]): Summary {
  const results: Record<GameResult, number> = { win: 0, draw: 0, lose: 0 };
  const weekdays = Array(7).fill(0);
  const hours = Array(24).fill(0);
  const perDay = new Map<string, number>();
  const games = new Map<string, Omit<GameLine, "pts" | "rank" | "of"> & { placeSum: number; placed: number }>();
  let bestGame: HistoryEntry | null = null;
  for (const e of history) {
    results[e.result]++;
    weekdays[parisWeekday(e.at)]++;
    hours[parisHour(e.at)]++;
    const d = parisDay(e.at);
    perDay.set(d, (perDay.get(d) ?? 0) + 1);
    const g = games.get(e.game) ?? { game: e.game, played: 0, wins: 0, draws: 0, losses: 0, avgPlace: null, last: 0, placeSum: 0, placed: 0 };
    g.played++;
    if (e.result === "win") g.wins++;
    else if (e.result === "draw") g.draws++;
    else g.losses++;
    const place = placeOfEntry(e);
    if (place) {
      g.placeSum += place;
      g.placed++;
    }
    g.last = Math.max(g.last, e.at);
    games.set(e.game, g);
    if ((e.points ?? 0) > 0 && (!bestGame || (e.points ?? 0) > (bestGame.points ?? 0))) bestGame = e;
  }
  // séries de victoires, de la plus ancienne partie à la plus récente
  let run = 0,
    bestStreak = 0;
  for (const e of [...history].reverse()) {
    run = e.result === "win" ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }
  const dayPlays = days.map((day) => ({ day, games: perDay.get(day) ?? 0, minutes: minutes.get(day) ?? 0 }));
  const measured = dayPlays.filter((d) => d.minutes > 0);
  const totalMinutes = measured.reduce((s, d) => s + d.minutes, 0);
  return {
    total: history.length,
    results,
    winRate: history.length ? Math.round((results.win / history.length) * 100) : null,
    days: dayPlays,
    activeDays: dayPlays.filter((d) => d.games > 0 || d.minutes > 0).length,
    avgMinutes: measured.length ? Math.round(totalMinutes / measured.length) : null,
    totalMinutes,
    weekdays,
    hours,
    bestStreak,
    streak: run,
    solo: tally(history.filter(isSolo)),
    multi: tally(history.filter((e) => !isSolo(e))),
    bestGame,
    first: history.length ? history.at(-1)!.at : null,
    last: history.length ? history[0].at : null,
    games: [...games.values()]
      .map(({ placeSum, placed, ...g }) => ({ ...g, avgPlace: placed ? Math.round((placeSum / placed) * 10) / 10 : null }))
      .sort((a, b) => b.played - a.played || b.last - a.last),
    recent: history,
  };
}

export type DogMode = { mode: ClassicMode; done: number; of: number; rank: number | null; avgSeconds: number | null };
export type PlayerStats = {
  id: string;
  name: string;
  classe: string;
  avatar: AvatarConfig | null;
  createdAt: number;
  /** classement général (tous les jeux) */
  total: number;
  rank: number | null;
  of: number;
  /** rang dans sa classe (tous les jeux) */
  classRank: number | null;
  classOf: number;
  /** parties comptées au classement (sans les robots ni les invités) */
  counted: number;
  chess: number | null;
  dog: DogMode[] | null;
  summary: Summary;
  games: GameLine[];
};

/** Élèves inscrits pour la recherche (la classe Formateur comprise), triés par nom. */
export async function playerList(): Promise<PlayerListItem[]> {
  const school = await getSchool();
  const classes = new Map(school.classes.map((c) => [c.id, c.name]));
  const counts = await Promise.all(school.students.map(async (s) => (await getHistory(s.id)).length));
  return school.students
    .map((s, i) => ({ id: s.id, name: s.name, classe: classes.get(s.classId) ?? "", games: counts[i] }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

export async function playerStats(id: string, now = Date.now()): Promise<PlayerStats | null> {
  const school = await getSchool();
  const st = school.students.find((s) => s.id === id);
  if (!st) return null;
  const classe = school.classes.find((c) => c.id === st.classId)?.name ?? "";
  const days = lastDays(30, now);
  const [history, rows, dayMinutes, rating, dogProgress] = await Promise.all([
    getHistory(id),
    leaderboard(),
    Promise.all(days.map(async (d) => [d, (await minutesOn(d)).get(id) ?? 0] as const)),
    getRating(id),
    progress(id),
  ]);
  const summary = summarize(history, new Map(dayMinutes), days);
  const me = rows.find((r) => r.id === id);

  const general = studentRanking(rows, ALL);
  const mine = general.find((r) => r.id === id);
  const classList = studentRanking(rows.filter((r) => r.classe === classe), ALL);

  const slugs = new Set([...summary.games.map((g) => g.game), ...Object.keys(me?.games ?? {})]);
  const games: GameLine[] = [...slugs].map((game) => {
    const line = summary.games.find((g) => g.game === game) ?? { game, played: 0, wins: 0, draws: 0, losses: 0, avgPlace: null, last: 0 };
    const list = studentRanking(rows, game);
    const r = list.find((x) => x.id === id);
    return { ...line, pts: r ? r.pts : null, rank: r?.rank ?? null, of: list.length };
  });
  games.sort((a, b) => b.played - a.played || (b.pts ?? 0) - (a.pts ?? 0));

  let dog: DogMode[] | null = null;
  if (MODES.some((m) => Object.keys(dogProgress[m]).length)) {
    dog = await Promise.all(
      MODES.map(async (mode) => {
        const r = (await ranking(mode)).find((x) => x.id === id);
        return { mode, done: Object.keys(dogProgress[mode]).length, of: MAPS.length, rank: r?.rank ?? null, avgSeconds: r ? Math.round((r.avg / TICK_RATE) * 10) / 10 : null };
      }),
    );
  }

  return {
    id,
    name: st.name,
    classe,
    avatar: st.avatar,
    createdAt: st.createdAt,
    total: me?.total ?? 0,
    rank: mine?.rank ?? null,
    of: general.length,
    classRank: classList.find((r) => r.id === id)?.rank ?? null,
    classOf: classList.length,
    counted: mine?.games ?? 0,
    chess: me?.games.chess ? rating : null,
    dog,
    summary,
    games,
  };
}
