/**
 * Tchat de chaque salle (tous les jeux) : les joueurs de la salle s'écrivent ; le formateur le lit depuis son espace
 * et peut l'effacer (l'élève hôte d'une salle d'élève aussi).
 */
import { GameError } from "./imposter/logic.ts";
import { hasBadWord } from "./chatFilter.ts";

export type ChatMessage = { pid: string; name: string; text: string; at: number };
export const CHAT_MAX = 200;
/** messages gardés dans la salle */
export const CHAT_KEEP = 50;
/** délai minimal entre deux messages d'un même joueur */
export const CHAT_GAP_MS = 1000;
/** élèves : au plus CHAT_PER_MIN messages sur une minute glissante (les formateurs ne sont pas limités) */
export const CHAT_PER_MIN = 2;
const MINUTE = 60_000;

type WithChat = { chat?: ChatMessage[] | null; chatTimes?: Record<string, number[]> | null };

/** Ajoute le message au fil de la salle et le renvoie (pour l'archive des tchats, lib/chatArchive.ts). */
export function addChat(r: WithChat, who: { id: string; name: string; staff?: boolean }, raw: unknown, now = Date.now()): ChatMessage {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
  if (!text) throw new GameError("Message vide.");
  // insultes refusées pour tout le monde (lib/chatFilter.ts) ; un message refusé ne compte pas dans la limite par minute
  if (hasBadWord(text)) throw new GameError("Message refusé : pas d'insultes ni de gros mots dans le tchat.");
  const chat = r.chat ?? [];
  const last = [...chat].reverse().find((m) => m.pid === who.id);
  if (last && now - last.at < CHAT_GAP_MS) throw new GameError("Doucement : attends une seconde entre deux messages.");
  // heures d'envoi gardées à part (le fil ne garde que les derniers messages de la salle)
  const times = (r.chatTimes?.[who.id] ?? []).filter((t) => now - t < MINUTE);
  if (!who.staff && times.length >= CHAT_PER_MIN) {
    const wait = Math.ceil((times[0] + MINUTE - now) / 1000);
    throw new GameError(`Tu as déjà envoyé ${CHAT_PER_MIN} messages en une minute : réessaie dans ${wait} s.`);
  }
  r.chatTimes = { ...(r.chatTimes ?? {}), [who.id]: [...times, now].slice(-CHAT_PER_MIN) };
  const msg = { pid: who.id, name: who.name, text, at: now };
  r.chat = [...chat, msg].slice(-CHAT_KEEP);
  return msg;
}

export function clearChat(r: WithChat) {
  r.chat = [];
  r.chatTimes = {};
}

/** Ce que voit chacun : les joueurs de la salle et le formateur ; personne d'autre. */
export const chatFor = (r: WithChat, canSee: boolean) => (canSee ? r.chat ?? [] : null);
