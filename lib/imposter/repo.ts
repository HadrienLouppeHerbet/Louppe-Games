import { logIfEnded } from "../history.ts";
import { kv, withLock } from "../store.ts";
import { endedLongAgo, markEnded } from "../roomExpiry.ts";
import { byNum, restartDue } from "../roomOrder.ts";
import { ensureNum } from "../roomNum.ts";
import { advanceIfDue, GameError, isImposter, kickPlayer, migrate, type Room } from "./logic.ts";

const INDEX = "imposter:rooms";
const key = (id: string) => `imposter:room:${id}`;
const TTL = 60 * 60 * 24; // rooms vanish 24h after their last activity

export async function getRoom(id: string): Promise<Room | null> {
  const r = await kv.get<Room>(key(id));
  // partie terminée depuis 5 minutes : la salle est supprimée (lib/roomExpiry.ts)
  if (r && endedLongAgo(r as Room & { endedAt?: number | null })) {
    await deleteRoom(id);
    return null;
  }
  return r ? migrate(r) : null;
}

export async function saveRoom(room: Room) {
  room.updatedAt = Date.now();
  markEnded(room as Room & { endedAt?: number | null });
  await ensureNum("imposter", room, INDEX, key);
  await logIfEnded("imposter", room, (r) =>
    r.players.map((p) => {
      const imp = isImposter(r, p.id);
      return {
        name: p.name,
        result: (imp ? r.winner === "imposter" : r.winner === "crew") ? "win" : "lose",
        detail: imp ? "🕵️ Imposteur" : "🧑‍🤝‍🧑 Équipage",
        detailEn: imp ? "🕵️ Imposter" : "🧑‍🤝‍🧑 Crew",
        place: (imp ? r.winner === "imposter" : r.winner === "crew") ? 1 : 2,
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
  return alive.sort(byNum);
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

/** Read a room, applying time-based transitions (end of reveal screen, new game 20 s after the end) if due. */
export async function readRoom(id: string): Promise<Room | null> {
  const room = await getRoom(id);
  if (!room) return null;
  const due =
    (room.phase === "reveal" && room.phaseEndsAt !== null && Date.now() >= room.phaseEndsAt) ||
    (restartDue(room as Room & { endedAt?: number | null }) && advanceIfDue(structuredClone(room)));
  if (due) {
    try {
      return (await mutateRoom(id, (r) => advanceIfDue(r))).room;
    } catch {
      return getRoom(id);
    }
  }
  return room;
}

/**
 * Un élève ne peut être que dans une seule partie : avant de rejoindre la salle `roomId`, il quitte les autres salles
 * en attente ou terminées. S'il joue encore dans une partie en cours, il ne peut pas rejoindre une autre salle.
 * `check` : vérifie seulement (avant de rejoindre) ; sinon, le retire des autres salles (après avoir rejoint).
 */
export async function leaveOtherRooms(name: string, roomId: string, check: boolean) {
  const same = (n: string) => n.toLowerCase() === name.toLowerCase();
  for (const r of await listRooms()) {
    if (r.id === roomId) continue;
    const p = r.players.find((x) => same(x.name));
    if (!p) continue;
    const playing = r.phase !== "lobby" && r.phase !== "end";
    if (playing) {
      if (p.alive && check) throw new GameError(`Tu joues déjà dans la salle « ${r.name} ». Termine cette partie avant d'en rejoindre une autre.`);
      continue; // éliminé : il reste affiché dans l'ancienne partie jusqu'à la fin
    }
    if (check) continue;
    await mutateRoom(r.id, (room) => {
      const me = room.players.find((x) => same(x.name));
      if (me && (room.phase === "lobby" || room.phase === "end")) kickPlayer(room, me.id);
    }).catch(() => {});
  }
}

export class NotFound extends Error {
  constructor() {
    super("Salle introuvable.");
  }
}
