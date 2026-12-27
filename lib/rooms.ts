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
import { MAX_HUMANS, settle, thaw, viewerOf, type Holder, type Viewer, type Waits } from "./standby.ts";

export type BaseRoom = { id: string; createdAt: number; updatedAt: number };

const TTL = 60 * 60 * 24;

const hereKey = (prefix: string, room: string, pid: string) => `${prefix}:here:${room}:${pid}`;
/** Dernier passage de chaque joueur de la salle (lib/standby.ts). */
async function readSeen(prefix: string, r: Holder): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (r.phase === "lobby" || r.phase === "end") return out;
  const humans = (r.players ?? []).filter((p) => !p.bot);
  if (humans.length < 2 || humans.length > MAX_HUMANS) return out;
  await Promise.all(humans.map(async (p) => {
    const at = await kv.get<number>(hereKey(prefix, r.id, p.id));
    if (typeof at === "number") out[p.id] = at;
  }));
  return out;
}
const markHere = (prefix: string, room: string, pid: string, now = Date.now()) => kv.set(hereKey(prefix, room, pid), now, TTL);

/** sans nouvelles depuis ce temps, l'élève a quitté le jeu (son écran interroge le serveur toutes les 2,5 à 4 s) */
export const GONE_MS = 10_000;
/** Élèves partis d'une salle ouverte, pour l'alarme de l'écran de classe (ni robots, ni éliminés, rien après la fin). */
export async function goneFrom(prefix: string, id: string, now = Date.now()): Promise<{ id: string; name: string }[]> {
  const r = await kv.get<{ phase?: unknown; players?: { id: string; name: string; bot?: boolean; status?: string }[] }>(`${prefix}:room:${id}`);
  if (!r?.players || r.phase === "end") return [];
  const list = await Promise.all(r.players.filter((p) => !p.bot && p.status !== "eliminated").map(async (p) => {
    const at = await kv.get<number>(hereKey(prefix, id, p.id));
    return typeof at === "number" && now - at > GONE_MS ? { id: p.id, name: p.name } : null;
  }));
  return list.filter((p) => p !== null);
}

export function createRepo<R extends BaseRoom>(
  prefix: string,
  advance?: (r: R, now: number) => boolean,
  /** fin de partie : résultat de chaque joueur, pour l'historique des élèves inscrits */
  outcomes?: (r: R) => Outcome[] | Promise<Outcome[]>,
  /** joueurs que la partie attend : s'ils sont partis, elle se met en pause (lib/standby.ts) */
  waits?: (r: R) => Waits,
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

  /** Fait avancer la partie, sauf si elle attend quelqu'un qui est parti ; renvoie true si la salle a changé. */
  async function tick(room: R, now: number, viewer?: Viewer): Promise<boolean> {
    if (!waits) return advance?.(room, now) ?? false;
    const h = room as R & Holder;
    const { changed, hold } = settle(h, waits as (r: never) => Waits, await readSeen(prefix, h), now, viewerOf(h, viewer));
    return (!hold && !!advance?.(room, now)) || changed;
  }
  /** Le joueur est là (noté après l'enregistrement de la salle : sa pause est alors déjà levée). */
  async function here(room: R, viewer?: Viewer) {
    const pid = viewerOf(room as R & Holder, viewer);
    if (pid) await markHere(prefix, room.id, pid);
  }

  /** `viewer` : le joueur qui agit */
  async function mutateRoom<T>(id: string, fn: (room: R) => T, viewer?: Viewer): Promise<{ room: R; result: T }> {
    return withLock(`${prefix}:${id}`, async () => {
      const room = await getRoom(id);
      if (!room) throw new NotFound();
      const now = Date.now(), h = room as R & Holder;
      await tick(room, now, viewer);
      if (h.standby) thaw(h, now);
      const result = fn(room);
      // l'action a pu lever l'attente (joueur retiré, étape passée)
      if (waits && h.standby) settle(h, waits as (r: never) => Waits, await readSeen(prefix, h), Date.now(), viewerOf(h, viewer), false);
      await saveRoom(room);
      await here(room, viewer);
      return { room, result };
    });
  }

  /** Lecture avec application des étapes dues (ex. résolution pas à pas). */
  async function readRoom(id: string, viewer?: Viewer): Promise<R | null> {
    const room = await getRoom(id);
    if (!room) return room;
    if (!advance) {
      await here(room, viewer);
      return room;
    }
    const probe = structuredClone(room);
    if (!(await tick(probe, Date.now(), viewer))) {
      await here(room, viewer);
      return room;
    }
    try {
      return (await mutateRoom(id, () => undefined, viewer)).room;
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
