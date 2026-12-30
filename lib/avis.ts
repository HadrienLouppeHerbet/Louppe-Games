/**
 * Avis des élèves inscrits : quelques touches par jeu, une idée facultative, et des idées de nouveaux jeux.
 * Un seul avis par élève et par jeu (il peut le changer). Lus par le formateur seulement (/admin/avis).
 */
import { randomBytes } from "node:crypto";
import { cleanAnswers, cleanText, type Avis } from "./avisForm.ts";
import { hasBadWord } from "./chatFilter.ts";
import { PLAYED_GAMES } from "./games.ts";
import { GameError } from "./imposter/logic.ts";
import { kv, withLock } from "./store.ts";

/** idées de nouveaux jeux gardées par élève, puis pour tout le site (les plus anciennes partent) */
export const IDEAS_EACH = 5, IDEAS_ALL = 500;
export type SavedAvis = Avis & { at: number };
export type Idea = { id: string; by: string; text: string; at: number };

const gameKey = (slug: string) => `avis:${slug}`, IDEAS = "avis-idees";
const ofGame = async (slug: string) => (await kv.get<Record<string, SavedAvis>>(gameKey(slug))) ?? {};
export const ideas = async () => (await kv.get<Idea[]>(IDEAS)) ?? [];

function polite(raw: unknown) {
  const text = cleanText(raw);
  if (hasBadWord(text)) throw new GameError("Pas d'insultes ni de gros mots.");
  return text;
}

/** Enregistre (ou remplace) l'avis d'un élève sur un jeu. */
export async function saveAvis(by: string, slug: unknown, raw: Record<string, unknown>, now = Date.now()): Promise<Avis> {
  if (typeof slug !== "string" || !PLAYED_GAMES.some((g) => g.slug === slug)) throw new GameError("Jeu inconnu.");
  const answers = cleanAnswers(raw), idee = polite(raw.idee);
  if (!Object.keys(answers).length && !idee) throw new GameError("Choisis au moins une réponse.");
  const avis: Avis = { ...answers, ...(idee ? { idee } : {}) };
  await withLock(gameKey(slug), async () => kv.set(gameKey(slug), { ...(await ofGame(slug)), [by]: { ...avis, at: now } }));
  return avis;
}

/** Ajoute une idée de nouveau jeu. */
export async function addIdea(by: string, raw: unknown, now = Date.now()) {
  const text = polite(raw);
  if (text.length < 3) throw new GameError("Écris ton idée.");
  await withLock(IDEAS, async () => {
    const all = await ideas(), mine = all.filter((x) => x.by === by);
    if (mine.some((x) => x.text === text)) return; // double appui
    const old = new Set(mine.slice(0, Math.max(0, mine.length - IDEAS_EACH + 1)).map((x) => x.id));
    await kv.set(IDEAS, [...all.filter((x) => !old.has(x.id)), { id: randomBytes(6).toString("hex"), by, text, at: now }].slice(-IDEAS_ALL));
  });
}

/** Mes avis, jeu par jeu (pour les revoir et les changer). */
export async function myAvis(by: string): Promise<Record<string, Avis>> {
  const rows = await Promise.all(PLAYED_GAMES.map(async (g) => [g.slug, (await ofGame(g.slug))[by]] as const));
  return Object.fromEntries(rows.filter((r) => r[1]));
}

/** Tout, pour le formateur. */
export async function allAvis() {
  const games = await Promise.all(PLAYED_GAMES.map(async (g) => ({ slug: g.slug, avis: Object.entries(await ofGame(g.slug)).map(([by, a]) => ({ by, ...a })).sort((a, b) => b.at - a.at) })));
  return { games: games.filter((g) => g.avis.length), ideas: (await ideas()).reverse() };
}

/** Le formateur retire une idée de jeu, ou l'avis d'un élève sur un jeu. */
export const removeIdea = (id: string) => withLock(IDEAS, async () => kv.set(IDEAS, (await ideas()).filter((x) => x.id !== id)));
export async function removeAvis(slug: string, by: string) {
  if (!PLAYED_GAMES.some((g) => g.slug === slug)) throw new GameError("Jeu inconnu.");
  await withLock(gameKey(slug), async () => {
    const all = await ofGame(slug);
    if (!Object.hasOwn(all, by)) return;
    delete all[by];
    await kv.set(gameKey(slug), all);
  });
}

/** Suppression du compte de l'élève (droit à l'effacement). */
export async function deleteAvis(by: string) {
  for (const g of PLAYED_GAMES) await removeAvis(g.slug, by);
  await withLock(IDEAS, async () => kv.set(IDEAS, (await ideas()).filter((x) => x.by !== by)));
}
