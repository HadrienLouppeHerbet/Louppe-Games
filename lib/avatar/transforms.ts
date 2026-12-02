/**
 * Recalages du pack Avatar V3.2 : chaque PNG reste entier, mais peut être légèrement agrandi et déplacé
 * selon le visage choisi (yeux, sourcils, nez, bouche, oreilles, cheveux, lunettes, barbe, accessoire)
 * ou selon l'objet tenu en main. Unités : pixels du canevas 512 × 512 (repère V3.1).
 * Les données viennent de scripts/avatar-adjustments.mjs.
 */
import { ADJ_BY_FACE, ADJ_HAND, ADJ_PATHS, ADJ_TABLE } from "./adjustments.generated.ts";

/** Pixel (x, y) du PNG → (x·sx + dx, y·sy + dy) sur le canevas. */
export type Transform = { sx: number; sy: number; dx: number; dy: number };
export const IDENTITY: Transform = { sx: 1, sy: 1, dx: 0, dy: 0 };

const PATH_INDEX = new Map(ADJ_PATHS.map((p, i) => [p, i]));
const asTransform = ([sx, sy, dx, dy]: readonly [number, number, number, number]): Transform => ({ sx, sy, dx, dy });

/** Transformation d'un PNG du pack pour un visage donné (identité si rien n'est prévu). */
export function transformFor(src: string, face?: string | null): Transform {
  const i = face ? PATH_INDEX.get(src) : undefined;
  const k = i !== undefined ? ADJ_BY_FACE[face!]?.[i] ?? -1 : -1;
  if (k >= 0) return asTransform(ADJ_TABLE[k]);
  const h = ADJ_HAND[src];
  return h ? asTransform(h) : IDENTITY;
}

export const isIdentity = (t?: Transform) => !t || (t.sx === 1 && t.sy === 1 && t.dx === 0 && t.dy === 0);
