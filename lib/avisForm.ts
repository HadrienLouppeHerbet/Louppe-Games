/** Les questions des avis (élèves et espace formateur) : très courtes, une touche par réponse, aucune obligatoire. */
export const IDEA_MAX = 200;
export const QUESTIONS = [
  { key: "fun", fr: "Tu aimes ce jeu ?", en: "Do you like this game?", choices: [
    { id: "super", emoji: "😍", fr: "Super", en: "Love it" }, { id: "bien", emoji: "🙂", fr: "Ça va", en: "It's OK" }, { id: "bof", emoji: "😕", fr: "Bof", en: "Not really" }] },
  { key: "duree", fr: "Une partie, c'est…", en: "A game is…", choices: [
    { id: "court", emoji: "🐇", fr: "Trop court", en: "Too short" }, { id: "bien", emoji: "👌", fr: "Bien", en: "Just right" }, { id: "long", emoji: "🐌", fr: "Trop long", en: "Too long" }] },
  { key: "plus", fr: "Il manque des choses ?", en: "Is something missing?", choices: [
    { id: "oui", emoji: "➕", fr: "Oui, j'en veux plus", en: "Yes, I want more" }, { id: "non", emoji: "👍", fr: "Non, c'est bien", en: "No, it's fine" }] },
] as const;
export type Key = (typeof QUESTIONS)[number]["key"];
export type Avis = Partial<Record<Key, string>> & { idee?: string };

/** Ne garde que les réponses proposées. */
export function cleanAnswers(raw: Record<string, unknown>): Partial<Record<Key, string>> {
  const out: Partial<Record<Key, string>> = {};
  for (const q of QUESTIONS) {
    const c = q.choices.find((x) => x.id === raw[q.key]);
    if (c) out[q.key] = c.id;
  }
  return out;
}
/** Une ligne de texte simple, sans caractères invisibles, coupée à la bonne longueur. */
export const cleanText = (raw: unknown) => (typeof raw === "string" ? [...raw.replace(/[\p{C}\s]+/gu, " ").trim()].slice(0, IDEA_MAX).join("") : "");
