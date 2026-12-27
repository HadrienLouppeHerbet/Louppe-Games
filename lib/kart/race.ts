/** Une course de Grand Prix de la ferme : la grille de départ et le rejeu (le navigateur et le serveur partagent ce code). */
import { COUNTDOWN, createRace, DT, ranking, step, VEHICLE_IDS, VEHICLES, type Input, type Race, type VehicleId } from "./sim.ts";
import { buildTrack, TRACKS, type TrackDef } from "./track.ts";

/** À augmenter si la conduite ou un circuit change : une page restée ouverte sur l'ancienne version ne donne plus de record. */
export const RULES = 3;
export const LEVELS = { easy: 0.86, normal: 0.94, hard: 1 } as const;
export type Level = keyof typeof LEVELS;
export const LEVEL_NAMES: Record<Level, [string, string]> = { easy: ["Facile", "Easy"], normal: ["Normal", "Normal"], hard: ["Difficile", "Hard"] };
/** petite image de chaque engin (listes) */
export const EMOJI: Record<VehicleId, string> = { geometrie: "📐", minibus: "🚌", crayon: "✏️", cartable: "🎒", bureau: "💻", traineau: "🛷", canin: "🛻", toutou: "🐶" };
/** engins retirés du jeu : des temps du classement ont été faits avec */
const RETIRED: Record<string, { name: [string, string]; emoji: string }> = { tractor: { name: ["Tracteur", "Tractor"], emoji: "🚜" }, quad: { name: ["Quad", "Quad bike"], emoji: "🏍️" }, pickup: { name: ["Camionnette", "Pickup truck"], emoji: "🚚" }, harvester: { name: ["Moissonneuse", "Harvester"], emoji: "🌾" }, sled: { name: ["Traîneau à chiens", "Dog sled"], emoji: "🐕" } };
/** nom et petite image de l'engin d'un temps, même s'il n'existe plus */
export const carOf = (id: string): { name: [string, string]; emoji: string } => Object.hasOwn(VEHICLES, id) ? { name: VEHICLES[id as VehicleId].name, emoji: EMOJI[id as VehicleId] } : Object.hasOwn(RETIRED, id) ? RETIRED[id] : { name: ["Engin", "Vehicle"], emoji: "🏁" };
/** le joueur part dernier de la grille */
export const ME = 5;
export const BOTS = ["Ada", "Max", "Zoé", "Tom", "Lou"];
export type Setup = { circuit: string; car: VehicleId; level: Level; seed: number };
/** commandes : [pas, code], notées seulement quand elles changent */
export type Log = [number, number][];
export const MAX_STEPS = 8 * 60 * 60;

export const circuitOf = (id: string): TrackDef | undefined => TRACKS.find((t) => t.id === id);
export function newRace(s: Setup, name: string): Race {
  const others = VEHICLE_IDS.filter((v) => v !== s.car), base = LEVELS[s.level];
  return createRace(buildTrack(circuitOf(s.circuit)!), [...BOTS.map((n, i) => ({ name: n, vehicle: others[(i + s.seed) % others.length], skill: base + (2 - i) * 0.015 })), { name, vehicle: s.car }], s.seed);
}
export const encode = (i: Input) => i.gas + 1 + 3 * (i.steer + 1) + (i.drift ? 9 : 0) + (i.use ? 18 : 0);
export const decode = (c: number): Input => ({ gas: (c % 3) - 1, steer: (Math.floor(c / 3) % 3) - 1, drift: Math.floor(c / 9) % 2 === 1, use: c >= 18 });

/** Rejoue la course ; null si le joueur n'a pas fini. Temps en centièmes de seconde. */
export function replay(s: Setup, log: Log): { time: number; lap: number; place: number } | null {
  const race = newRace(s, ""), me = race.karts[ME];
  let input: Input = decode(4), next = 0;
  for (let n = 0; n < MAX_STEPS && me.finish === null; n++) {
    while (next < log.length && log[next][0] === n) input = decode(log[next++][1]);
    step(race, { [ME]: input });
  }
  return me.finish === null ? null : { time: Math.round(me.finish * 100), lap: Math.round(me.bestLap! * 100), place: ranking(race).indexOf(me) + 1 };
}
export const secondsOf = (steps: number) => steps * DT - COUNTDOWN;
/** 15245 → « 2:32.45 » */
export const formatCs = (cs: number) => `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
