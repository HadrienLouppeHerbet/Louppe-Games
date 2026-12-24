/** Dessins gardés à part de la salle : une clé par tour, une heure (le temps de les revoir à la fin). */
import { GameError } from "../imposter/logic.ts";
import { kv, withLock } from "../store.ts";
import { cleanOps, MAX_NUMBERS, sizeOf, type Op } from "./drawing.ts";
import { repo } from "./game.ts";
import { drawKey, markDrew } from "./logic.ts";

const TTL = 60 * 60;
const at = (id: string, k: string) => `gribouille:draw:${id}:${k}`;
export async function readDrawing(id: string, k: string, from: number) {
  if (!/^\d+-\d+-\d+$/.test(k)) throw new GameError("Dessin invalide.");
  const all = (await kv.get<Op[]>(at(id, k))) ?? [];
  return { n: all.length, ops: all.slice(Math.max(0, from)) };
}
/** `base` : ordres que le dessinateur sait déjà reçus ; un envoi répété après une coupure n'est pas compté deux fois. */
export async function addDrawing(id: string, b: { pid?: unknown; token?: unknown; k?: unknown; base?: unknown; ops?: unknown }) {
  const ops = cleanOps(b.ops), base = Number(b.base);
  if (!ops || !Number.isInteger(base) || base < 0) throw new GameError("Dessin invalide.");
  const room = await repo.readRoom(id);
  const me = room?.players.find((p) => p.id === b.pid && p.token === b.token);
  if (!room || !me || room.phase !== "draw" || room.drawer !== me.id || drawKey(room) !== b.k) throw new GameError("Ce n'est pas toi qui dessines.");
  const k = at(id, drawKey(room));
  const n = await withLock(k, async () => {
    const all = (await kv.get<Op[]>(k)) ?? [], fresh = ops.slice(Math.max(0, all.length - base));
    if (sizeOf(all) + sizeOf(fresh) > MAX_NUMBERS) throw new GameError("Dessin trop chargé : efface-le pour continuer.");
    all.push(...fresh);
    await kv.set(k, all, TTL);
    return all.length;
  });
  if (!room.drew) await repo.mutateRoom(id, (r) => { if (r.phase === "draw" && drawKey(r) === b.k) markDrew(r); });
  return { n };
}
