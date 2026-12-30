/**
 * Course à plusieurs : temps d'un joueur à son arrivée → meilleur temps du circuit, points et historique (élèves inscrits seulement).
 * Appelé par le serveur en direct (ds-live), qui fait lui-même tourner la course : le temps est sûr.
 */
import { addHistory } from "../../history.ts";
import { logGame } from "../../gameLog.ts";
import { circuitOf, formatCs } from "../race.ts";
import { GAME, saveTime } from "../records.ts";
import { VEHICLES, type VehicleId } from "../sim.ts";
import type { Saved } from "./protocol.ts";

/** `helped` : un robot a conduit un moment à sa place, le temps ne compte pas ; `time` et `lap` en centièmes */
export type Arrival = { id: string; circuit: string; car: VehicleId; time: number; lap: number; place: number; karts: number; players: number; room: string; helped: boolean };

export async function recordArrival(a: Arrival): Promise<Saved> {
  const base = { circuit: a.circuit, level: "multi" as const, time: a.time, lap: a.lap, place: a.place, best: null, record: false, rank: null, points: 0, registered: !a.id.startsWith("invite:") };
  if (!a.helped) await logGame(GAME, { at: Date.now(), n: a.players, ms: a.time * 10, f: { circuit: circuitOf(a.circuit)!.name[0], level: "À plusieurs", car: VEHICLES[a.car].name[0] }, p: [{ w: a.place === 1 ? 1 : 0, v: a.place }] }, a.id);
  if (!base.registered) return base;
  const res = a.helped ? null : await saveTime(a.circuit, a.id, { time: a.time, lap: a.lap, car: a.car, level: "multi", at: Date.now() }, a.place === 1);
  const nth = a.place === 1 ? "1er" : `${a.place}e`;
  await addHistory(a.id, {
    game: GAME, room: `${a.room} · ${circuitOf(a.circuit)!.name[0]}`, at: Date.now(), result: a.place === 1 ? "win" : "lose", players: a.players, points: 0, base: 0, place: a.place,
    detail: `🏁 ${formatCs(a.time)} · ${nth} sur ${a.karts} (à plusieurs)${res?.record ? " · record battu" : ""}`,
    detailEn: `🏁 ${formatCs(a.time)} · #${a.place} of ${a.karts} (with friends)${res?.record ? " · new best time" : ""}`,
  }).catch((e) => console.error("kart historique", e));
  return { ...base, ...res, helped: a.helped };
}
