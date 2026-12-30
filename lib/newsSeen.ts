/** Dernière nouveauté vue par chaque élève inscrit (lib/news.ts). Un invité : sur son appareil. */
import { parisDay } from "./activity.ts";
import { freshNews, LAST_NEWS } from "./news.ts";
import { kv } from "./store.ts";

const key = (id: string) => `nouveautes:${id}`;
export const newsFor = async (id: string, createdAt: number) => freshNews(await kv.get<number>(key(id)), parisDay(createdAt)).map((x) => x.n);
export const sawNews = (id: string) => kv.set(key(id), LAST_NEWS);
export const deleteNewsSeen = (id: string) => kv.del(key(id));
