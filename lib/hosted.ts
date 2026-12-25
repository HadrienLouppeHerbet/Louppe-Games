/**
 * Salles créées par les élèves (« salles d'élèves ») :
 *  - au plus maxHosted(jeu) en même temps dans chaque jeu (MAX_HOSTED, 10 aux échecs) (les salles avec des joueurs virtuels ne comptent pas),
 *    et une seule par élève ;
 *  - temporaires : supprimées après idleS(jeu) sans action d'un élève dans la partie (IDLE_S, 24 h aux échecs) ;
 *  - l'élève qui l'a créée en est l'hôte : il la lance, la règle et la ferme, sans aucun droit sur les autres salles.
 * Les salles du formateur (et de la classe Formateur) ne sont pas concernées.
 */
import { GameError } from "./imposter/logic.ts";
import { kv, withLock } from "./store.ts";
import { endedLongAgo } from "./roomExpiry.ts";

export const MAX_HOSTED = 5;
export const IDLE_S = 2 * 60 * 60;
/** Réglages propres à un jeu (les échecs : parties longues, jouées sur plusieurs séances). */
const MAX_BY_GAME: Record<string, number> = { chess: 10 };
const IDLE_BY_GAME: Record<string, number> = { chess: 24 * 60 * 60 };
export const maxHosted = (slug: string) => MAX_BY_GAME[slug] ?? MAX_HOSTED;
export const idleS = (slug: string) => IDLE_BY_GAME[slug] ?? IDLE_S;

/** Membres « jeu:id:nom de l'hôte » (le nom peut contenir « : », il est donc en dernier). */
const SET = "hosted:rooms";
const alive = (slug: string, id: string) => `hosted:alive:${slug}:${id}`;

export type Hosted = { slug: string; id: string; host: string };

const parse = (m: string): Hosted => {
  const [slug, id, ...rest] = m.split(":");
  return { slug, id, host: rest.join(":") };
};
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Nom du jeu, pour les messages. */
const GAME_NAMES: Record<string, string> = { imposter: "L'Imposteur", werewolf: "Loup-Garou", train: "Le Dernier Wagon", rummy: "Five Crowns", tarot: "Tarot africain", president: "Président", sillons: "Mille Sillons", affreux: "Les Affreux", veilleurs: "Les Veilleurs du Val", alerte: "Alerte au Val", gribouille: "Gribouille", petitbac: "Petit Bac", codes: "Mission Codée", alpage: "Terres d'Alpage", rural: "Rural Empire", chess: "Échecs" };

/** L'élève est-il l'hôte de cette salle ? */
export const isHost = (room: { host?: string | null }, studentName: string | null | undefined) =>
  !!room.host && !!studentName && sameName(room.host, studentName);

/** Une action d'élève dans la salle : elle reste ouverte idleS(jeu) de plus. */
export async function touchHosted(slug: string, room: { id: string; host?: string | null }) {
  if (room.host) await kv.set(alive(slug, room.id), Date.now(), idleS(slug));
}

/** Retire la salle du registre (fermée par l'hôte ou le formateur). */
export async function unregisterHosted(slug: string, id: string) {
  for (const m of await kv.smembers(SET)) {
    const h = parse(m);
    if (h.slug === slug && h.id === id) await kv.srem(SET, m);
  }
  await kv.del(alive(slug, id));
}

/** Supprime les salles d'élèves inactives depuis idleS(jeu) ; renvoie celles qui restent (`bots` : avec des joueurs virtuels). */
async function purgeNow(): Promise<(Hosted & { bots: boolean })[]> {
  const live: (Hosted & { bots: boolean })[] = [];
  for (const m of await kv.smembers(SET)) {
    const h = parse(m);
    // salle encore active : ni expirée, ni supprimée, ni terminée depuis 5 minutes (lib/roomExpiry.ts)
    const room = await kv.get<{ phase?: unknown; endedAt?: number | null; updatedAt?: number; players?: { bot?: boolean }[] }>(`${h.slug}:room:${h.id}`);
    if ((await kv.get(alive(h.slug, h.id))) && room && !endedLongAgo(room)) {
      live.push({ ...h, bots: !!room.players?.some((p) => p.bot) });
      continue;
    }
    await kv.del(`${h.slug}:room:${h.id}`);
    await kv.srem(`${h.slug}:rooms`, h.id);
    await kv.srem(SET, m);
  }
  return live;
}

/** Ménage des salles inactives, au plus une fois par minute (appelé à chaque liste de salles). */
export async function purgeHosted() {
  if (await kv.setnx("hosted:purge", "1", 60_000)) await purgeNow();
}

/**
 * Un élève crée une salle : vérifie les limites, puis enregistre la salle créée par `make`.
 * `make` renvoie la salle (déjà marquée `host`) une fois enregistrée.
 */
export async function createHosted<R extends { id: string; name: string }>(slug: string, studentName: string, make: () => Promise<R>): Promise<R> {
  return withLock("hosted", async () => {
    const live = await purgeNow();
    const mine = live.find((h) => sameName(h.host, studentName));
    if (mine)
      throw new GameError(`Tu as déjà une salle ouverte (${GAME_NAMES[mine.slug] ?? mine.slug}). Ferme-la avant d'en créer une autre.`);
    const max = maxHosted(slug);
    if (live.filter((h) => h.slug === slug && !h.bots).length >= max)
      throw new GameError(`Il y a déjà ${max} salles d'élèves ouvertes dans ${GAME_NAMES[slug] ?? "ce jeu"}. Rejoins l'une d'elles ou attends qu'une se libère.`);
    const room = await make();
    await kv.sadd(SET, `${slug}:${room.id}:${studentName}`);
    await kv.set(alive(slug, room.id), Date.now(), idleS(slug));
    return room;
  });
}

/** Nom de salle choisi par l'élève (court), ou « Salle de Prénom ». */
export function hostedName(raw: unknown, studentName: string) {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
  return s || `Salle de ${studentName.split(" ")[0]}`.slice(0, 30);
}

export function notHost(): never {
  throw new GameError("Seul l'hôte de la salle (ou le formateur) peut faire ça.");
}
