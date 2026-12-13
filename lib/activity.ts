/**
 * Temps passé sur le site par les élèves inscrits (tableau de bord du formateur).
 * Chaque page ouverte et visible envoie un signal par minute (components/Presence.tsx) ;
 * une minute est comptée au plus une fois par élève, même avec plusieurs onglets.
 * Compteurs par jour (heure de Paris), gardés 40 jours.
 */
import { kv } from "./store.ts";

const KEEP_S = 40 * 86400;

/** Jour (heure de Paris) au format AAAA-MM-JJ. */
export const parisDay = (t: number) => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(t);

const minutesKey = (day: string, id: string) => `act:${day}:${id}`;
const daySet = (day: string) => `act-days:${day}`;

/** Compte une minute de présence (au plus une par tranche de 55 s). */
export async function ping(studentId: string, now = Date.now()) {
  if (!(await kv.setnx(`act-lock:${studentId}`, "1", 55_000))) return;
  const day = parisDay(now);
  await kv.incr(minutesKey(day, studentId), KEEP_S);
  await kv.sadd(daySet(day), studentId);
}

/** Minutes de chaque élève venu ce jour-là. */
export async function minutesOn(day: string): Promise<Map<string, number>> {
  const ids = await kv.smembers(daySet(day));
  const vals = await Promise.all(ids.map((id) => kv.get<number>(minutesKey(day, id))));
  return new Map(ids.map((id, i) => [id, Number(vals[i] ?? 0)]));
}

/** Efface la liste d'un jour trop ancien (les compteurs, eux, expirent seuls). */
export const forgetDay = (day: string) => kv.del(daySet(day));
