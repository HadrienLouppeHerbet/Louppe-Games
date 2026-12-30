"use client";
/** Cagnotte : sur le serveur pour un élève inscrit ; dans ce navigateur pour un invité. */
import { api, type Session } from "@/lib/client";
import { bank, cleanSave, pick, type MapId, type Save } from "@/lib/toboggan/game";

const guestKey = (s: Session) => `toboggan:invite:${s.student?.name.toLowerCase() ?? ""}`;
const member = (s: Session) => !!s.student?.id;
function local(s: Session): Save { try { return cleanSave(JSON.parse(localStorage.getItem(guestKey(s)) ?? "null")); } catch { return cleanSave(null); } }
function keep(s: Session, save: Save) { try { localStorage.setItem(guestKey(s), JSON.stringify(save)); } catch {} return save; }

export async function load(s: Session): Promise<Save> {
  return member(s) ? cleanSave((await api<{ save: unknown }>("/api/toboggan")).save) : local(s);
}
export type Ticket = { run: string | null; seed: number; map: MapId };
export async function start(s: Session, map: MapId): Promise<Ticket> {
  if (!member(s)) return { run: null, seed: Math.floor(Math.random() * 2 ** 31), map };
  return { ...(await api<{ run: string; seed: number }>("/api/toboggan", { body: { do: "start", map } })), map };
}
export async function finish(s: Session, t: Ticket, dist: number, coins: number): Promise<{ save: Save; record: boolean }> {
  if (member(s)) return api("/api/toboggan", { body: { do: "finish", run: t.run, dist, coins } });
  const old = local(s);
  return { save: keep(s, bank(old, t.map, dist, coins)), record: Math.floor(dist) > (old.best[t.map] ?? 0) };
}
export async function choose(s: Session, kind: "skin" | "map", id: string, buy: boolean): Promise<Save> {
  if (member(s)) return (await api<{ save: Save }>("/api/toboggan", { body: { do: "pick", kind, id, buy } })).save;
  return keep(s, pick(local(s), kind, id, buy));
}
