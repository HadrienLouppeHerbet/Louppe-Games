"use client";
/** Sauvegardes : toujours dans ce navigateur, et sur le serveur pour un élève inscrit (il reprend sur un autre appareil). La plus récente gagne. */
import { api, type Session } from "@/lib/client";
import { cleanSave, type Save } from "@/lib/animalerie/game";

export type Saves = (Save | null)[];
const SLOTS = 3;
const keyOf = (s: Session | null) => `animalerie:${s?.student?.id ?? (s?.student ? "invite:" + s.student.name.toLowerCase() : "invite")}`;
function local(s: Session | null): Saves {
  let raw: unknown[] = [];
  try { raw = JSON.parse(localStorage.getItem(keyOf(s)) ?? "[]"); } catch {}
  return Array.from({ length: SLOTS }, (_, i) => cleanSave(raw?.[i]));
}
const keep = (s: Session | null, all: Saves) => { try { localStorage.setItem(keyOf(s), JSON.stringify(all)); return true; } catch { return false; } };

export async function loadSaves(s: Session | null): Promise<{ saves: Saves; offline: boolean }> {
  const mine = local(s);
  if (!s?.student?.id) return { saves: mine, offline: false };
  try {
    const { saves } = await api<{ saves: Saves }>("/api/animalerie");
    return { saves: mine.map((m, i) => (saves[i] && (!m || saves[i]!.at >= m.at) ? saves[i] : m)), offline: false };
  } catch { return { saves: mine, offline: true }; }
}
/** Enregistre dans ce navigateur ; `server` : aussi sur le serveur. Répond vrai si la partie est bien gardée. */
export async function writeSave(s: Session | null, slot: number, save: Save, server: boolean): Promise<boolean> {
  const all = local(s); all[slot] = save;
  const here = keep(s, all);
  if (!server || !s?.student?.id) return here;
  try { return (await fetch("/api/animalerie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slot, save }), keepalive: true })).ok; } catch { return false; }
}
export async function eraseSave(s: Session | null, slot: number) {
  if (s?.student?.id) await api("/api/animalerie", { body: { slot, save: null } });
  const all = local(s); all[slot] = null; keep(s, all);
}
