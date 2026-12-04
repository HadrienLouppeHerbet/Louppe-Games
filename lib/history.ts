/**
 * Historique des parties des élèves inscrits.
 * Enregistré une seule fois par partie, au moment où la salle passe en phase « end ».
 */
import { addGame } from "./points.ts";
import { getSchool } from "./school.ts";
import { kv } from "./store.ts";

export type GameResult = "win" | "lose" | "draw";
export type Outcome = { name: string; result: GameResult; detail?: string; detailEn?: string };
export type HistoryEntry = { game: string; room: string; at: number; result: GameResult; players: number; detail?: string; detailEn?: string; points?: number };

const MAX = 100;
const key = (studentId: string) => `history:${studentId}`;

export async function getHistory(studentId: string): Promise<HistoryEntry[]> {
  return (await kv.get<HistoryEntry[]>(key(studentId))) ?? [];
}

type Endable = { name: string; phase: string; gamesPlayed: number; historyLogged?: number; solo?: boolean };

/** À appeler juste avant d'enregistrer une salle : note la partie terminée dans l'historique des inscrits. */
export async function logIfEnded<R extends Endable>(game: string, room: R, outcomes: (r: R) => Outcome[]) {
  if (room.phase !== "end" || room.historyLogged === room.gamesPlayed) return;
  room.historyLogged = room.gamesPlayed;
  try {
    const list = outcomes(room);
    if (!list.length) return;
    const school = await getSchool();
    const byName = new Map(school.students.map((s) => [s.name.toLowerCase(), s.id]));
    const at = Date.now();
    // seul contre les robots : pas de points (lib/points.ts)
    const players = (room as { players?: { bot?: boolean }[] }).players;
    const humans = players ? players.filter((p) => !p.bot).length : list.length;
    const vsBots = !!room.solo || humans <= 1;
    await Promise.all(
      list.map(async (o) => {
        const id = byName.get(o.name.toLowerCase());
        if (!id) return; // invité : pas d'historique
        const points = await addGame(id, game, o.result, vsBots);
        const h = await getHistory(id);
        h.unshift({ game, room: room.name, at, result: o.result, players: list.length, detail: o.detail, detailEn: o.detailEn, points });
        await kv.set(key(id), h.slice(0, MAX));
      }),
    );
  } catch (e) {
    console.error("historique", e); // ne jamais bloquer la partie pour ça
  }
}

/** Efface l'historique d'un élève (suppression de son compte : droit à l'effacement). */
export const deleteHistory = (studentId: string) => kv.del(key(studentId));
