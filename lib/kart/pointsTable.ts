/**
 * Points du Grand Prix de la ferme (sans code serveur : importable par les pages) : les 10 premiers de chaque circuit, selon leur place,
 * comme Dog Shepherd en normal (500, 450… 50). Seul ou à plusieurs, et quel que soit le niveau des robots.
 */
import { RANK_POINTS } from "../dogshepherd/pointsTable.ts";

export { RANK_POINTS };
export const pointsFor = (rank: number | null) => (rank ? RANK_POINTS[rank - 1] ?? 0 : 0);
