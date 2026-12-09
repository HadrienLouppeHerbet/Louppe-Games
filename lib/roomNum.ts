/** Numérotation des salles (côté serveur : utilise le stockage). Voir lib/roomOrder.ts. */
import { kv, withLock } from "./store.ts";
import { freeNum, type Numbered } from "./roomOrder.ts";

/**
 * Avant d'enregistrer une salle : lui donne un numéro si elle n'en a pas encore.
 * `index` : clé de l'ensemble des salles du jeu, `key` : clé d'une salle.
 */
export async function ensureNum(prefix: string, room: Numbered, index: string, key: (id: string) => string) {
  if (typeof room.num === "number") return;
  await withLock(`${prefix}:num`, async () => {
    const ids = (await kv.smembers(index)).filter((id) => id !== room.id);
    const others = await Promise.all(ids.map((id) => kv.get<Numbered>(key(id))));
    room.num = freeNum(others.map((r) => r?.num));
  });
}
