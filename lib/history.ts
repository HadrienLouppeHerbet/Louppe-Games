/**
 * Historique des parties des élèves inscrits.
 * Enregistré une seule fois par partie, au moment où la salle passe en phase « end ».
 */
import { readDetail, roomFacts, type Facts } from "./gameFacts.ts";
import { logGame } from "./gameLog.ts";
import { addFixedGame, addGame, applyGame, savePoints, type Points } from "./points.ts";
import { getSchool, staffIds } from "./school.ts";
import { kv } from "./store.ts";

export type GameResult = "win" | "lose" | "draw";
/** `place` : rang du joueur à la fin de la partie (1 = premier ; jeux en équipes : 1 gagnants, 2 perdants) */
/** `replay` : partie gardée pour être revue (Échecs à deux, lib/chess/replays.ts) */
/** `points` : points de base imposés par le jeu (Échecs : selon le niveau des deux joueurs), avant le coefficient du jeu */
export type Outcome = { name: string; result: GameResult; detail?: string; detailEn?: string; place?: number; points?: number; replay?: string };
/** `base` : jeux qui fixent leurs points (Tag-Tag, Échecs) : points avant le coefficient du jeu, pour les recalculer si le coefficient change */
/** `guests` : partie hors classement car il y avait un invité (jamais noté pour un formateur, dont la partie compte) */
export type HistoryEntry = { game: string; room: string; at: number; result: GameResult; players: number; detail?: string; detailEn?: string; points?: number; base?: number; place?: number; replay?: string; guests?: true };

/** Rangs « de compétition » (ex æquo au même rang) d'après un score ; `lowWins` : le plus petit score gagne. */
export function placesBy<T>(list: T[], score: (x: T) => number, lowWins = false): number[] {
  const s = list.map(score);
  return s.map((v) => 1 + s.filter((o) => (lowWins ? o < v : o > v)).length);
}

/** Place d'une partie de l'historique : enregistrée, sinon déduite (anciennes parties). */
export function placeOfEntry(e: HistoryEntry): number | undefined {
  if (typeof e.place === "number") return e.place;
  const m = e.detail && /· (\d+)(?:re|er|e) ·/.exec(e.detail); // Rural Empire : « 🐄 Les Vaches · 2e · 120 pts »
  if (m) return Number(m[1]);
  if (e.game === "imposter" || e.game === "werewolf") return e.result === "win" ? 1 : 2;
  if (e.result === "win") return 1;
  if (e.players === 2) return 2;
  return undefined; // inconnue
}

const MAX = 100;
const key = (studentId: string) => `history:${studentId}`;

export async function getHistory(studentId: string): Promise<HistoryEntry[]> {
  return (await kv.get<HistoryEntry[]>(key(studentId))) ?? [];
}

/** Ajoute une partie à l'historique d'un élève (jeux solo comme Dog Shepherd ; `points: 0` : hors points par partie). */
export async function addHistory(studentId: string, entry: HistoryEntry) {
  const h = await getHistory(studentId);
  h.unshift(entry);
  await kv.set(key(studentId), h.slice(0, MAX));
}

type Endable ={ name: string; phase: string; gamesPlayed: number; historyLogged?: number; solo?: boolean };

/** À appeler juste avant d'enregistrer une salle : note la partie terminée dans l'historique des inscrits. */
export async function logIfEnded<R extends Endable>(game: string, room: R, outcomes: (r: R) => Outcome[] | Promise<Outcome[]>) {
  if (room.phase !== "end" || room.historyLogged === room.gamesPlayed) return;
  room.historyLogged = room.gamesPlayed;
  try {
    const list = await outcomes(room);
    if (!list.length) return;
    const school = await getSchool();
    const byName = new Map(school.students.map((s) => [s.name.toLowerCase(), s.id]));
    const staff = staffIds(school);
    const at = Date.now();
    // seul contre les robots : pas de points (lib/points.ts)
    const players = (room as { players?: { name?: string; bot?: boolean }[] }).players;
    const humans = players ? players.filter((p) => !p.bot).length : list.length;
    const vsBots = !!room.solo || humans <= 1;
    // classement réservé aux parties entre inscrits : un seul invité parmi les joueurs, et la partie ne compte que pour les formateurs
    const bots = new Set(players?.filter((p) => p.bot).map((p) => p.name));
    await logRoom(game, room, at, humans, vsBots, list.filter((o) => !bots.has(o.name) && !staff.has(byName.get(o.name.toLowerCase()) ?? "")));
    const withGuest = !vsBots && list.some((o) => !bots.has(o.name) && !byName.has(o.name.toLowerCase()));
    await Promise.all(
      list.map(async (o) => {
        const id = byName.get(o.name.toLowerCase());
        if (!id) return; // invité : pas d'historique
        const guests = withGuest && !staff.has(id);
        // exception : au Rami, les formateurs gagnent des points même seuls contre les robots
        const fixed = typeof o.points === "number" && !vsBots && !guests;
        const points = fixed
          ? await addFixedGame(id, game, o.result, o.points!, o.place)
          : await addGame(id, game, o.result, guests || (vsBots && !(game === "rummy" && staff.has(id))), o.place);
        const h = await getHistory(id);
        h.unshift({ game, room: room.name, at, result: o.result, players: list.length, detail: o.detail, detailEn: o.detailEn, points, ...(fixed ? { base: o.points } : {}), place: o.place, ...(o.replay ? { replay: o.replay } : {}), ...(guests ? { guests } : {}) });
        await kv.set(key(id), h.slice(0, MAX));
      }),
    );
  } catch (e) {
    console.error("historique", e); // ne jamais bloquer la partie pour ça
  }
}

/** Journal sans nom de « Stats par jeu » ; `list` : résultats des vrais joueurs, hors formateurs. */
async function logRoom(game: string, room: Endable & { endedAt?: number | null; playAt?: number }, at: number, n: number, solo: boolean, list: Outcome[]) {
  if (!list.length) return;
  const rows = list.map((o) => ({ ...readDetail(game, o.detail, room.name), w: { win: 1, draw: 0.5, lose: 0 }[o.result] }));
  const f: Facts = Object.assign({}, ...rows.map((r) => r.f), roomFacts(game, room));
  await logGame(game, { at, n, ...(solo ? { solo: true as const } : {}), ...(room.playAt ? { ms: (room.endedAt ?? at) - room.playAt } : {}), f, p: rows.map(({ f: _, ms: __, ...p }) => p) });
}

/** Parties solo d'avant les points : reconnues au nom de la salle (« Solo · … » au rami, « Test · … » à Rural Empire). */
const SOLO_ROOM = /^(Solo|Test) · /;

/**
 * Recalcule les points de chaque élève inscrit à partir de son historique (classement rétroactif)
 * et note les points gagnés sur chaque partie de l'historique. Sans danger si on le relance : tout est recalculé.
 */
export async function rebuildPoints() {
  const school = await getSchool();
  let games = 0;
  let students = 0;
  await Promise.all(
    school.students.map(async (s) => {
      const h = await getHistory(s.id);
      if (!h.length) return;
      const p: Points = { total: 0, games: {} };
      // du plus ancien au plus récent
      for (const e of [...h].reverse()) {
        if (e.guests) {
          e.points = 0; // partie avec un invité : hors classement
          continue;
        }
        // Tag-Tag (vainqueur seulement) et Échecs (selon le niveau) : le jeu fixe les points de base ; on garde ceux
        // enregistrés (`base`, ou `points` pour les parties d'avant le coefficient, alors ×1) et on applique le coefficient
        if (e.game === "tag-tag" || (e.game === "chess" && !SOLO_ROOM.test(e.room) && typeof e.points === "number")) {
          e.base = e.base ?? e.points ?? 0;
          e.points = applyGame(p, e.game, e.result, false, placeOfEntry(e), e.base);
          games++;
          continue;
        }
        const vsBots = typeof e.points === "number" ? e.points === 0 : SOLO_ROOM.test(e.room);
        e.points = applyGame(p, e.game, e.result, vsBots, placeOfEntry(e));
        if (!vsBots) games++;
      }
      students++;
      await savePoints(s.id, p);
      await kv.set(key(s.id), h);
    }),
  );
  return { students, games };
}

// v2 : recalcul avec la place de chaque partie (classement moyen)
// v3 : recalcul avec les coefficients par jeu (GAME_COEF, lib/points.ts)
// v4 : Rami ×8 → ×4
// v5 : Échecs ×3 et Tag-Tag ×2 (points de base gardés dans `base`)
const BACKFILL = "points:backfill:v5";

/** Classement rétroactif : fait une seule fois, à la première ouverture du classement. */
export async function backfillPointsOnce() {
  if (await kv.get(BACKFILL)) return;
  if (!(await kv.setnx(`${BACKFILL}:lock`, "1", 60_000))) return;
  const done = await rebuildPoints();
  await kv.set(BACKFILL, { at: Date.now(), ...done });
}

/** Efface l'historique d'un élève (suppression de son compte : droit à l'effacement). */
export const deleteHistory = (studentId: string) => kv.del(key(studentId));
