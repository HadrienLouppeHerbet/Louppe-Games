/**
 * Archive des tchats de toutes les salles (espace formateur, /admin/tchats).
 * Le tchat d'une salle ne garde que ses derniers messages et disparaît avec elle (lib/chat.ts) : chaque message accepté
 * est donc aussi recopié ici, rangé par jeu, par jour (heure de Paris) et par salle. Un message effacé par le formateur
 * dans la salle reste dans l'archive. Les messages refusés (insultes, trop rapides) ne sont jamais archivés.
 * Archive commencée le 13/12/2026 : les discussions d'avant n'ont pas été gardées.
 */
import { parisDay } from "./activity.ts";
import type { ChatMessage } from "./chat.ts";
import { kv, withLock } from "./store.ts";

export type ArchivedMessage = { name: string; text: string; at: number };
export type ArchivedRoom = { game: string; day: string; roomId: string; room: string; messages: ArchivedMessage[] };
/** jeu → jour (AAAA-MM-JJ) → nombre de salles qui ont discuté ce jour-là */
export type ChatIndex = Record<string, Record<string, number>>;

const INDEX = "chatlog:index"; // membres « jeu|jour|salle »
const roomKey = (game: string, day: string, roomId: string) => `chatlog:${game}:${day}:${roomId}`;

/** Recopie un message dans l'archive (ne bloque jamais la salle si ça échoue). */
export async function archiveChat(game: string, room: { id: string; name: string }, m: ChatMessage | null | undefined) {
  if (!m) return;
  try {
    const day = parisDay(m.at);
    const key = roomKey(game, day, room.id);
    await withLock(key, async () => {
      const a = (await kv.get<ArchivedRoom>(key)) ?? { game, day, roomId: room.id, room: room.name, messages: [] };
      a.room = room.name;
      a.messages.push({ name: m.name, text: m.text, at: m.at });
      await kv.set(key, a);
    });
    await kv.sadd(INDEX, `${game}|${day}|${room.id}`);
  } catch (e) {
    console.error("archive du tchat", e);
  }
}

/** Sommaire : pour chaque jeu, les jours qui ont des discussions et le nombre de salles. */
export async function chatIndex(): Promise<ChatIndex> {
  const out: ChatIndex = {};
  for (const m of await kv.smembers(INDEX)) {
    const [game, day] = m.split("|");
    if (!game || !day) continue;
    const days = (out[game] ??= {});
    days[day] = (days[day] ?? 0) + 1;
  }
  return out;
}

/** Discussions d'un jeu un jour donné, salle par salle (la première qui a parlé en premier). */
export async function chatDay(game: string, day: string): Promise<ArchivedRoom[]> {
  const ids = (await kv.smembers(INDEX)).filter((m) => m.startsWith(`${game}|${day}|`)).map((m) => m.split("|")[2]);
  const rooms = await Promise.all(ids.map((id) => kv.get<ArchivedRoom>(roomKey(game, day, id))));
  return rooms.filter((r): r is ArchivedRoom => !!r && r.messages.length > 0).sort((a, b) => a.messages[0].at - b.messages[0].at);
}
