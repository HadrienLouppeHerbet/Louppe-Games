/**
 * Parties d'échecs jouées à deux, gardées pour être revues coup par coup (/chess/parties).
 * On n'enregistre jamais de nom : seulement l'identifiant des élèves inscrits (le nom et la classe sont relus au moment
 * de l'affichage) ; un invité reste « Invité », et une partie entre deux invités n'est pas gardée.
 */
import { withoutSurname } from "../firstName.ts";
import type { HistoryEntry } from "../history.ts";
import { randomId } from "../imposter/logic.ts";
import { getSchool } from "../school.ts";
import { kv, withLock } from "../store.ts";
import type { Room } from "./logic.ts";

/** `w` / `b` : identifiant de l'élève inscrit, null pour un invité (ou un compte supprimé) */
export type Meta = { id: string; at: number; w: string | null; b: string | null; winner: "w" | "b" | null; reason: string; plies: number };
export type ReplayPlayer = { name: string | null; classe: string };
export type ReplayRow = { id: string; at: number; white: ReplayPlayer; black: ReplayPlayer; winner: "w" | "b" | null; reason: string; plies: number; mine: "w" | "b" | null };
export type ReplayGame = ReplayRow & { moves: string[] };

/** parties gardées (les plus anciennes sont effacées) */
export const MAX_GAMES = 500;
const INDEX = "chess:games";
const key = (id: string) => `chess:game:${id}`;
/** Toutes les parties gardées, sans les coups. */
export const listIndex = () => index();
const index = async () => (await kv.get<Meta[]>(INDEX)) ?? [];

/** Fin d'une partie à deux : garde ses coups ; `ids` dans l'ordre blancs, noirs. Renvoie l'identifiant de la partie gardée. */
export async function saveGame(r: Pick<Room, "players" | "moves" | "winner" | "reason">, ids: (string | undefined)[]): Promise<string | undefined> {
  const [w = null, b = null] = ids;
  if (!r.moves.length || (!w && !b)) return undefined;
  const id = randomId(10);
  const winner = !r.winner ? null : r.winner === r.players[0].id ? "w" : "b";
  await kv.set(key(id), r.moves);
  await withLock(INDEX, async () => {
    const all = [{ id, at: Date.now(), w, b, winner, reason: r.reason, plies: r.moves.length } satisfies Meta, ...(await index())];
    await kv.set(INDEX, all.slice(0, MAX_GAMES));
    await Promise.all(all.slice(MAX_GAMES).map((g) => kv.del(key(g.id))));
  });
  return id;
}

async function rows(list: Meta[], me?: string): Promise<ReplayRow[]> {
  const school = await getSchool();
  const classes = new Map(school.classes.map((c) => [c.id, c.name]));
  const students = new Map(school.students.map((s) => [s.id, s]));
  const who = (id: string | null): ReplayPlayer => {
    const s = id ? students.get(id) : undefined;
    return s ? { name: withoutSurname(s.name), classe: classes.get(s.classId) ?? "" } : { name: null, classe: "" };
  };
  return list.map(({ w, b, ...g }) => ({ ...g, white: who(w), black: who(b), mine: !me ? null : w === me ? "w" : b === me ? "b" : null }));
}

/** Toutes les parties gardées, de la plus récente à la plus ancienne ; `me` : élève inscrit qui regarde. */
export const listGames = async (me?: string) => rows(await index(), me);

export async function getGame(id: string, me?: string): Promise<ReplayGame | null> {
  const meta = (await index()).find((g) => g.id === id);
  const moves = meta && (await kv.get<string[]>(key(id)));
  return meta && moves ? { ...(await rows([meta], me))[0], moves } : null;
}

/** Historique du profil : adversaire de chaque partie d'échecs gardée ; le lien d'une partie effacée depuis est retiré. */
export async function withOpponents(history: HistoryEntry[], me: string): Promise<(HistoryEntry & { opponent?: string | null })[]> {
  if (!history.some((h) => h.replay)) return history;
  const games = new Map((await listGames(me)).map((g) => [g.id, g]));
  return history.map((h) => {
    if (!h.replay) return h;
    const g = games.get(h.replay);
    return g ? { ...h, opponent: (g.mine === "w" ? g.black : g.white).name } : { ...h, replay: undefined };
  });
}

/** Suppression du compte d'un élève : il devient « Invité » ; une partie sans plus aucun inscrit est effacée. */
export async function forgetInGames(studentId: string) {
  await withLock(INDEX, async () => {
    const all = await index();
    if (!all.some((g) => g.w === studentId || g.b === studentId)) return;
    const next = all.map((g) => ({ ...g, w: g.w === studentId ? null : g.w, b: g.b === studentId ? null : g.b }));
    await kv.set(INDEX, next.filter((g) => g.w || g.b));
    await Promise.all(next.filter((g) => !g.w && !g.b).map((g) => kv.del(key(g.id))));
  });
}
