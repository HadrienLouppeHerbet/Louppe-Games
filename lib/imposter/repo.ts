import { logIfEnded } from "../history.ts";
import { kv, withLock } from "../store.ts";
import { advanceIfDue, type Room } from "./logic.ts";

const INDEX = "imposter:rooms";
const key = (id: string) => `imposter:room:${id}`;
const TTL = 60 * 60 * 24; // rooms vanish 24h after their last activity

export async function getRoom(id: string): Promise<Room | null> {
  return kv.get<Room>(key(id));
}

export async function saveRoom(room: Room) {
  room.updatedAt = Date.now();
  await logIfEnded("imposter", room, (r) =>
    r.players.map((p) => {
      const imp = p.id === r.imposterId;
      return {
        name: p.name,
        result: (imp ? r.winner === "imposter" : r.winner === "crew") ? "win" : "lose",
        detail: imp ? "🕵️ Imposteur" : "🧑‍🤝‍🧑 Équipage",
        detailEn: imp ? "🕵️ Imposter" : "🧑‍🤝‍🧑 Crew",
      } as const;
    }),
  );
  await kv.set(key(room.id), room, TTL);
  await kv.sadd(INDEX, room.id);
}

export async function deleteRoom(id: string) {
  await kv.del(key(id));
  await kv.srem(INDEX, id);
}

export async function listRooms(): Promise<Room[]> {
  const ids = await kv.smembers(INDEX);
  const rooms = await Promise.all(ids.map(async (id) => [id, await getRoom(id)] as const));
  const alive: Room[] = [];
  for (const [id, r] of rooms) {
    if (r) alive.push(r);
    else await kv.srem(INDEX, id); // expired
  }
  return alive.sort((a, b) => a.createdAt - b.createdAt);
}

/** Load, mutate and save a room under a lock. */
export async function mutateRoom<T>(id: string, fn: (room: Room) => T): Promise<{ room: Room; result: T }> {
  return withLock(`imposter:${id}`, async () => {
    const room = await getRoom(id);
    if (!room) throw new NotFound();
    const result = fn(room);
    await saveRoom(room);
    return { room, result };
  });
}

/** Read a room, applying time-based transitions (end of reveal screen) if due. */
export async function readRoom(id: string): Promise<Room | null> {
  const room = await getRoom(id);
  if (!room) return null;
  if (room.phase === "reveal" && room.phaseEndsAt !== null && Date.now() >= room.phaseEndsAt) {
    try {
      return (await mutateRoom(id, (r) => advanceIfDue(r))).room;
    } catch {
      return getRoom(id);
    }
  }
  return room;
}

export class NotFound extends Error {
  constructor() {
    super("Salle introuvable.");
  }
}
