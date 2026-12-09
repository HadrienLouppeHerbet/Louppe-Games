import { logIfEnded } from "../history.ts";
import { kv, withLock } from "../store.ts";
import { endedLongAgo, markEnded } from "../roomExpiry.ts";
import { byNum } from "../roomOrder.ts";
import { ensureNum } from "../roomNum.ts";
import { NotFound } from "../imposter/repo.ts";
import { ROLES, type Room } from "./logic.ts";

const INDEX = "werewolf:rooms";
const key = (id: string) => `werewolf:room:${id}`;
const TTL = 60 * 60 * 24;

/** partie terminée depuis 5 minutes : la salle est supprimée (lib/roomExpiry.ts) */
export async function getRoom(id: string): Promise<Room | null> {
  const r = await kv.get<Room>(key(id));
  if (r && endedLongAgo(r as Room & { endedAt?: number | null })) {
    await deleteRoom(id);
    return null;
  }
  return r;
}

export async function saveRoom(room: Room) {
  room.updatedAt = Date.now();
  markEnded(room as Room & { endedAt?: number | null });
  await ensureNum("werewolf", room, INDEX, key);
  await logIfEnded("werewolf", room, (r) =>
    r.players
      .filter((p) => p.role)
      .map((p) => {
        const role = ROLES[p.role!];
        return { name: p.name, result: role.team === r.winner ? "win" : "lose", detail: `${role.emoji} ${role.name}`, detailEn: `${role.emoji} ${role.en}`, place: role.team === r.winner ? 1 : 2 } as const;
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
  const out: Room[] = [];
  for (const [id, r] of rooms) {
    if (r) out.push(r);
    else await kv.srem(INDEX, id);
  }
  return out.sort(byNum);
}

export async function mutateRoom<T>(id: string, fn: (room: Room) => T): Promise<{ room: Room; result: T }> {
  return withLock(`werewolf:${id}`, async () => {
    const room = await getRoom(id);
    if (!room) throw new NotFound();
    const result = fn(room);
    await saveRoom(room);
    return { room, result };
  });
}
