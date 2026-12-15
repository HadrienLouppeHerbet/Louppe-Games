/** Écran de victoire des échecs : l'image à afficher selon le gagnant. */

type P = { id: string; name: string };

// minuscules, sans accents ni tirets : « Chloé Ouvier » → « chloe ouvier »
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
const is = (p: P | undefined, ...words: string[]) => !!p && words.every(w => plain(p.name).split(" ").includes(w));
const hadrien = (p?: P) => is(p, "hadrien", "louppe", "herbet");
const chloe = (p?: P) => is(p, "chloe", "ouvier");

/**
 * Image de victoire, ou null pour une partie nulle.
 * « Cheh Chloé » seulement quand Hadrien Louppe-Herbet bat Chloé Ouvier ; sinon l'écran normal.
 */
export function victoryImage(players: P[], winner: string | null): string | null {
  const i = players.findIndex(p => p.id === winner);
  if (i < 0) return null;
  const color = i === 0 ? "blancs" : "noirs";
  const cheh = hadrien(players[i]) && chloe(players[1 - i]);
  return `/chess/victoire/${cheh ? "cheh" : "normal"}-${color}.webp`;
}
