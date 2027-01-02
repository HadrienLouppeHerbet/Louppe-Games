/**
 * Nom affiché dans une partie : sans le nom de famille. Les noms des élèves sont « Prénom NOM » (NOM en majuscules,
 * voir makeStudent dans lib/auth.ts) : on retire les mots tout en majuscules à la fin.
 * « Hadrien LOUPPE HERBET » → « Hadrien » ; « Solo · Léa MARTIN » → « Solo · Léa » ; « Robot · Facile » ne change pas.
 */
export function withoutSurname(name: string) {
  const words = name.trim().split(/\s+/);
  let n = words.length;
  while (n > 1 && /\p{L}.*\p{L}/u.test(words[n - 1]) && words[n - 1] === words[n - 1].toUpperCase() && words[n - 1] !== words[n - 1].toLowerCase()) n--;
  return words.slice(0, n).join(" ");
}

/** Conserver le numéro des places anonymes sur les plateaux compacts. */
export function seatName(name: string) {
  return /^(Joueur|Player) \d+$/.test(name) ? name : name.split(" ")[0];
}
