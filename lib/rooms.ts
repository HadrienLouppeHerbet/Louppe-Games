/**
 * Stockage générique des salles d'un jeu (Redis / mémoire), avec verrou
 * et transitions temporelles appliquées à la lecture.
 */
import { NotFound } from "./imposter/repo.ts";
import { logIfEnded, type Outcome } from "./history.ts";
import { kv, withLock } from "./store.ts";
import { endedLongAgo, markEnded } from "./roomExpiry.ts";
import { byNum } from "./roomOrder.ts";
import { ensureNum } from "./roomNum.ts";

export type BaseRoom = { id: string; createdAt: number; updatedAt: number };

const TTL = 60 * 60 * 24;

export function createRepo<R extends BaseRoom>(
  prefix: string,
  advance?: (r: R, now: number) => boolean,
  /** fin de partie : résultat de chaque joueur, pour l'historique des élèves inscrits */
  outcomes?: (r: R) => Outcome[] | Promise<Outcome[]>,
) {
  const INDEX = `${prefix}:rooms`;
  const key = (id: string) => `${prefix}:room:${id}`;

  /** partie terminée depuis 5 minutes : la salle est supprimée (lib/roomExpiry.ts) */
  async function getRoom(id: string): Promise<R | null> {
    const r = await kv.get<R>(key(id));
    if (r && endedLongAgo(r as R & { phase?: unknown })) {
      await deleteRoom(id);
      return null;
    }
    return r;
  }

  async function saveRoom(room: R) {
    room.updatedAt = Date.now();
    markEnded(room as R & { phase?: unknown; endedAt?: number | null });
    await ensureNum(prefix, room, INDEX, key);
    const e = room as R & { name?: string; phase?: string; gamesPlayed?: number };
    if (outcomes && typeof e.phase === "string" && typeof e.gamesPlayed === "number")
      await logIfEnded(prefix, e as R & { name: string; phase: string; gamesPlayed: number }, outcomes);
    await kv.set(key(room.id), room, TTL);
    await kv.sadd(INDEX, room.id);
  }

  async function deleteRoom(id: string) {
    await kv.del(key(id));
    await kv.srem(INDEX, id);
  }

  async function mutateRoom<T>(id: string, fn: (room: R) => T): Promise<{ room: R; result: T }> {
    return withLock(`${prefix}:${id}`, async () => {
      const room = await getRoom(id);
      if (!room) throw new NotFound();
      advance?.(room, Date.now());
      const result = fn(room);
      await saveRoom(room);
      return { room, result };
    });
  }

  /** Lecture avec application des étapes dues (ex. résolution pas à pas). */
  async function readRoom(id: string): Promise<R | null> {
    const room = await getRoom(id);
    if (!room || !advance) return room;
    const probe = structuredClone(room);
    if (!advance(probe, Date.now())) return room;
    try {
      return (await mutateRoom(id, () => undefined)).room;
    } catch {
      return getRoom(id);
    }
  }

  async function listRooms(): Promise<R[]> {
    const ids = await kv.smembers(INDEX);
    const rooms = await Promise.all(ids.map(async (id) => [id, await readRoom(id)] as const));
    const out: R[] = [];
    for (const [id, r] of rooms) {
      if (r) out.push(r);
      else await kv.srem(INDEX, id);
    }
    return out.sort(byNum);
  }

  return { prefix, getRoom, saveRoom, deleteRoom, mutateRoom, readRoom, listRooms };
}
