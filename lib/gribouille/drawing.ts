/**
 * Dessin d'un tour de Gribouille : une suite d'ordres, envoyée par petits bouts et lue par petits bouts (sans relire toute la salle).
 * [0, couleur, épaisseur, x, y, …] nouveau trait · [1, x, y, …] suite du trait · [2] annuler le dernier trait · [3] tout effacer.
 */
export type Op = number[];
export const W = 800, H = 600;
export const COLORS = ["#1b1b1f", "#ffffff", "#8a8f98", "#e03131", "#f76707", "#fcc419", "#2f9e44", "#94d82d", "#1c7ed6", "#74c0fc", "#7048e8", "#f783ac", "#8d5524", "#f1c27d"];
export const SIZES = [5, 12, 26, 60];
/** nombres gardés par dessin : largement assez, sans remplir le serveur */
export const MAX_NUMBERS = 60_000, MAX_BATCH = 4_000;

export function cleanOps(raw: unknown): Op[] | null {
  if (!Array.isArray(raw) || raw.length > 400) return null;
  let total = 0;
  for (const o of raw) {
    if (!Array.isArray(o) || !o.length || !o.every(Number.isInteger) || (total += o.length) > MAX_BATCH) return null;
    const from = o[0] === 0 ? 3 : 1, points = o.length - from;
    if (o[0] === 0 ? !(COLORS[o[1]] && SIZES[o[2]] && points >= 2) : o[0] === 1 ? points < 2 : !((o[0] === 2 || o[0] === 3) && o.length === 1)) return null;
    if (points % 2) return null;
    for (let i = from; i < o.length; i++) if (o[i] < -50 || o[i] > 850) return null;
  }
  return raw as Op[];
}
export const sizeOf = (ops: Op[]) => ops.reduce((n, o) => n + o.length, 0);

export type Stroke = { color: number; size: number; pts: number[] };
/** Applique un ordre à la liste des traits. */
export function applyOp(list: Stroke[], o: Op) {
  if (o[0] === 0) list.push({ color: o[1], size: o[2], pts: o.slice(3) });
  else if (o[0] === 1) list[list.length - 1]?.pts.push(...o.slice(1));
  else if (o[0] === 2) list.pop();
  else list.length = 0;
}
