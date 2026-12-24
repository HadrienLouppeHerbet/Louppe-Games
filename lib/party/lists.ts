/** Listes de mots du formateur (Gribouille, Mission Codée) : proposées à tous à la création d'une salle. */
import { GameError, randomId } from "../imposter/logic.ts";
import { kv, withLock } from "../store.ts";
import { clean, parseWords } from "./common.ts";

export type WordList = { id: string; name: string; words: string[] };
const KEY = "party:lists", MAX = 40;
export const getLists = async () => (await kv.get<WordList[]>(KEY)) ?? [];
export const saveList = (o: { id?: unknown; name?: unknown; words?: unknown }) => withLock(KEY, async () => {
  const name = clean(o.name, 30), words = parseWords(o.words), all = await getLists();
  if (!name) throw new GameError("Donne un nom à ta liste.");
  if (words.length < 10) throw new GameError("Il faut au moins 10 mots dans la liste.");
  const old = all.find((l) => l.id === o.id);
  if (old) Object.assign(old, { name, words });
  else if (all.length >= MAX) throw new GameError(`${MAX} listes au plus : supprimes-en une.`);
  else all.push({ id: randomId(8), name, words });
  await kv.set(KEY, all);
  return all;
});
export const deleteList = (id: unknown) => withLock(KEY, async () => {
  const all = (await getLists()).filter((l) => l.id !== id);
  await kv.set(KEY, all);
  return all;
});
