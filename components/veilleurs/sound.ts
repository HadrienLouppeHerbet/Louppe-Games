/** Sons des Veilleurs du Val : quel bruitage pour quel changement (lib/sound/engine.ts). */
import type { Effect } from "@/lib/veilleurs/effects";
import { play, type Sound } from "@/lib/sound/engine";

const nameOf = (e: Effect): Sound => (e.k === "lamps" ? (e.n < 0 ? "dim" : "relight") : e.k === "courage" ? (e.n < 0 ? "afraid" : "brave") : e.k);
export const playEffects = (list: Effect[]) => play(list.map(nameOf));
