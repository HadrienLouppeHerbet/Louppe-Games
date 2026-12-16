/**
 * Score en direct d'une partie d'échecs (barre de components/chess/Material.tsx) : valeur des pièces de chaque camp
 * encore sur l'échiquier (pion 1, cavalier 3, fou 3, tour 5, dame 9 ; le roi ne compte pas), 39 au départ.
 */
export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const;
const START = { p: 8, n: 2, b: 2, r: 2, q: 1 } as const;
type Kind = keyof typeof START;
const KINDS: Kind[] = ["q", "r", "b", "n", "p"];

/** Points de chaque camp et pièces prises (manquantes par rapport au départ), d'après la position (FEN). */
export function material(fen: string) {
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(" ")[0]) {
    const k = ch.toLowerCase() as Kind;
    if (!(k in START)) continue;
    count[ch === k ? "b" : "w"][k]++;
  }
  const score = (c: "w" | "b") => KINDS.reduce((s, k) => s + count[c][k] * VALUES[k], 0);
  // pièces perdues : celles qui manquent (une promotion peut en « rendre » une, jamais en dessous de 0)
  const lost = (c: "w" | "b") => KINDS.flatMap((k) => Array<Kind>(Math.max(0, START[k] - count[c][k])).fill(k));
  return { w: score("w"), b: score("b"), lostW: lost("w"), lostB: lost("b") };
}
