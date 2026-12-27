/**
 * L'Imposteur, la séance d'identification : ranger les joueurs sur les marches du commissariat (calcul pur, testé).
 * Les suspects sont rangés dans l'ordre de passage, de gauche à droite puis marche par marche ; la dernière marche est centrée.
 */
export type Spot = { x: number; feet: number };
export type Lineup = {
  spots: Spot[];
  /** côté du carré de l'avatar, largeur d'une place, hauteur d'une marche */
  b: number; w: number; row: number;
  rows: number; cols: number;
  /** hauteur utilisée : plus grande que H quand la foule ne tient pas (la scène défile) */
  h: number;
};

/** Hauteurs réservées au-dessus (indice) et au-dessous (nom, et têtes de ceux qui accusent). */
export const heights = (big: boolean, votes: boolean) => ({ clue: big ? 58 : 36, label: (big ? 42 : 29) + (votes ? (big ? 38 : 27) : 0) });
/** les avatars ont une marge transparente sur les côtés : ils peuvent dépasser un peu de leur place */
const SPILL = 1.16;

export function lineup(n: number, W: number, H: number, big: boolean, votes = false): Lineup {
  const { clue, label } = heights(big, votes), max = big ? 300 : 165, min = big ? 92 : 60;
  const side = (cols: number) => Math.floor(Math.min(max, (W / cols) * SPILL, H / Math.ceil(n / cols) - clue - label));
  let cols = 1;
  for (let c = 2; c <= n; c++) if (side(c) >= side(cols)) cols = c;
  // des marches aussi remplies l'une que l'autre (4 + 4 plutôt que 6 + 2)
  cols = Math.ceil(n / Math.ceil(n / cols));
  let b = side(cols), h = H;
  if (b < min) {
    // trop de monde : des places à la taille minimum, et la scène défile
    cols = Math.max(1, Math.min(n, Math.floor(W / (min * 1.15))));
    b = min;
    h = Math.max(H, Math.ceil(n / cols) * (min + clue + label));
  }
  const rows = Math.max(1, Math.ceil(n / cols)), w = W / cols, row = h / rows;
  const spots = Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols), here = r === rows - 1 ? n - r * cols : cols;
    return { x: W / 2 + (i - r * cols - (here - 1) / 2) * w, feet: (r + 1) * row - label };
  });
  return { spots, b, w, row, rows, cols, h };
}

/** Taille des lettres d'un indice : sur une ligne si elles restent lisibles, sinon deux lignes plus petites où le mot le plus long tient. */
export function fitText(text: string, width: number, base: number, min = 10) {
  // largeur d'une lettre, plus les marges de la bulle (en parts de la taille des lettres)
  const size = (letters: number) => Math.floor(width / (letters * 0.7 + 1.3));
  const line = size(text.length);
  if (line >= base * 0.68) return Math.min(base, line);
  base = Math.floor(base * 0.68);
  const longest = Math.max(1, ...text.split(/\s+/).map((s) => s.length));
  return Math.max(min, Math.min(base, size(longest)));
}

/** Ordre sur la scène : ceux qui ont parlé dans cette manche, ceux qui vont parler, puis les autres (éliminés). */
export function stageOrder(room: { round: number; order: string[]; clues: { round: number; playerId: string }[]; players: { id: string }[] }): string[] {
  const here = new Set(room.players.map((p) => p.id));
  const spoken = room.clues.filter((c) => c.round === room.round).map((c) => c.playerId);
  return [...new Set([...spoken, ...room.order, ...here])].filter((id) => here.has(id));
}
