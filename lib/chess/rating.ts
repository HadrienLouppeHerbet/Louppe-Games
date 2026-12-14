/** Niveau aux échecs de chaque élève inscrit (lib/chess/elo.ts). */
import { kv } from "../store.ts";
import { START } from "./elo.ts";

const key = (studentId: string) => `chess:elo:${studentId}`;

export async function getRating(studentId: string): Promise<number> {
  return (await kv.get<number>(key(studentId))) ?? START;
}

export const setRating = (studentId: string, rating: number) => kv.set(key(studentId), rating);

/** Suppression du compte de l'élève. */
export const deleteRating = (studentId: string) => kv.del(key(studentId));
