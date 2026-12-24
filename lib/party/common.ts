/** Base commune des jeux d'ambiance (Gribouille, Petit Bac, Mission Codée) : salle, arrivée des joueurs, comparaison de mots, listes de mots du formateur. */
import type { AvatarConfig } from "../avatar/avatar.ts";
import { hasBadWord } from "../chatFilter.ts";
import { GameError, randomId } from "../imposter/logic.ts";
import { speedOf, type Speed } from "../timer.ts";

export type PartyPlayer = { id: string; token: string; name: string; look?: AvatarConfig | null; score: number; bot?: boolean };
export type Party<P extends PartyPlayer = PartyPlayer> = {
  id: string; name: string; createdAt: number; updatedAt: number; gamesPlayed: number; host?: string | null;
  phase: string; autoStart: boolean; maxPlayers: number; players: P[]; speed: Speed;
  /** fin de l'étape en cours */
  endsAt: number | null;
};
export const newParty = (o: { name: string; maxPlayers?: unknown; autoStart?: unknown; speed?: unknown }, min: number, max: number, def: number) => ({
  id: randomId(8), name: o.name, createdAt: Date.now(), updatedAt: Date.now(), gamesPlayed: 0, phase: "lobby" as const, autoStart: o.autoStart !== false,
  maxPlayers: Math.max(min, Math.min(max, Math.floor(Number(o.maxPlayers)) || def)), speed: speedOf(o.speed), endsAt: null as number | null,
});
export function joinParty<P extends PartyPlayer>(r: Party<P>, name: string, extra: Omit<P, keyof PartyPlayer>, start: () => void): P {
  const old = r.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (old) return old;
  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length >= r.maxPlayers) throw new GameError("Cette salle est complète.");
  const p = { id: randomId(), token: randomId(24), name, score: 0, ...extra } as P;
  r.players.push(p);
  if (r.autoStart && r.players.length === r.maxPlayers) start();
  return p;
}
export const needPlayers = (r: Party, min: number) => {
  if (r.phase !== "lobby" && r.phase !== "end") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length < min) throw new GameError(`Il faut au moins ${min} joueurs.`);
};
export const partyView = (r: Party, id: string | null) => ({
  id: r.id, name: r.name, maxPlayers: r.maxPlayers, autoStart: r.autoStart, speed: r.speed, gamesPlayed: r.gamesPlayed, endsAt: r.endsAt, serverNow: Date.now(),
  players: r.players.map((p) => ({ id: p.id, name: p.name, look: p.look ?? null, score: p.score })),
  me: r.players.some((p) => p.id === id) ? { id: id! } : null,
});

export type Rng = () => number;
export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Texte simplifié pour comparer : minuscules, sans accents ni ponctuation. */
export const plain = (s: string) => s.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const ARTICLE = /^(le|la|les|l|un|une|des|du|de la|de l|the|an|a) (?=.)/;
export const noArticle = (s: string) => s.replace(ARTICLE, "");
/** Clé d'une réponse : sans article, et sans le pluriel de chaque mot. */
export const wordKey = (s: string) => noArticle(plain(s)).split(" ").map((w) => (w.length > 3 ? w.replace(/[sx]$/, "") : w)).join(" ");

/** Une seule lettre d'écart (en trop, en moins ou changée). */
export function near(a: string, b: string) {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0, x = a.length, y = b.length;
  while (i < x && i < y && a[i] === b[i]) i++;
  while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
  return x - i <= 1 && y - i <= 1;
}
export const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const MAX_CUSTOM = 300;
/** Liste tapée à la création : un mot par ligne (ou séparés par des virgules) ; insultes et doublons retirés. */
export function parseWords(raw: unknown, max = MAX_CUSTOM): string[] {
  const seen = new Set<string>();
  return String(raw ?? "").slice(0, 20_000).split(/[\n,;]+/).map((w) => clean(w, 24)).filter((w) => {
    const k = wordKey(w);
    return k.length >= 2 && !hasBadWord(w) && !seen.has(k) && !!seen.add(k);
  }).slice(0, max);
}
export const ids = (raw: unknown, allowed: readonly string[], def: string[]) => {
  const l = Array.isArray(raw) ? allowed.filter((a) => raw.includes(a)) : [];
  return l.length ? l : def;
};
