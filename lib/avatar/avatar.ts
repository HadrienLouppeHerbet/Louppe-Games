/**
 * Avatar des élèves inscrits : un animal et, au choix, un accessoire de tête (pack « avatars-mfr-complet »).
 *
 * - Les images (WebP 512 px, fond transparent) sont dans public/avatar-animaux/{animaux,accessoires}/<id>.webp.
 * - L'animal occupe tout le carré ; l'accessoire est posé par-dessus à la même taille, puis réglé pour chaque animal :
 *   mise à l'échelle `scale` autour du point fixe ANCHOR, puis décalage `dx` vers la droite et `dy` vers le bas
 *   (en pixels du canevas d'origine de 1024 px). Un réglage propre à une paire animal + accessoire remplace celui de l'animal.
 * - Les avatars de l'ancien pack (visage, yeux, coiffure…) ne sont plus valides : ils sont remplacés une fois pour toutes
 *   par un tirage au hasard (voir lib/school.ts).
 */
import { ANCHOR, ANIMALS, CANVAS, HATS, type Fit } from "./animals.generated.ts";

export { ANCHOR, ANIMALS, CANVAS, HATS, type Fit };

/** Configuration enregistrée : l'animal et l'accessoire de tête (null = aucun). */
export type AvatarConfig = { animal: string; hat: string | null };

export const DEFAULT_AVATAR: AvatarConfig = { animal: "ours", hat: null };

export const assetUrl = (kind: "animaux" | "accessoires", id: string) => `/avatar-animaux/${kind}/${id}.webp`;

export const animalOf = (id: string) => ANIMALS.find((a) => a.id === id) ?? null;
export const hatOf = (id: string | null | undefined) => (id ? HATS.find((h) => h.id === id) ?? null : null);
/** L'animal accepte-t-il un accessoire de tête ? (non pour les animaux déjà équipés, comme le bouledogue barbare) */
export const allowsHat = (animal: string) => !animalOf(animal)?.noHat;

/** Réglage de l'accessoire sur cet animal. */
export function fitFor(animal: string, hat: string): Fit {
  const a = animalOf(animal) ?? ANIMALS[0];
  return a.overrides?.[hat] ?? a.fit;
}

/** Avatar valide (nouveau format) ou null. */
export function cleanAvatar(input: unknown): AvatarConfig | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  if (typeof o.animal !== "string" || !animalOf(o.animal)) return null;
  const hat = typeof o.hat === "string" && hatOf(o.hat) && allowsHat(o.animal) ? o.hat : null;
  return { animal: o.animal, hat };
}

/** Avatar de l'ancien pack (calques visage, yeux…) : à remplacer par un tirage au hasard. */
export const isLegacyAvatar = (input: unknown) => !!input && typeof input === "object" && !cleanAvatar(input);

/** Un animal au hasard, avec un accessoire 3 fois sur 4. */
export function randomAvatar(rng: () => number = Math.random): AvatarConfig {
  const animal = ANIMALS[Math.floor(rng() * ANIMALS.length)].id;
  const hat = allowsHat(animal) && rng() < 0.75 ? HATS[Math.floor(rng() * HATS.length)].id : null;
  return { animal, hat };
}

/** Nom lisible de l'avatar (« Renard avec Chapeau de paille »). */
export function avatarLabel(av: AvatarConfig, lang: "fr" | "en" = "fr") {
  const a = animalOf(av.animal) ?? ANIMALS[0];
  const h = hatOf(av.hat);
  const name = lang === "fr" ? a.fr : a.en;
  return h ? `${name} ${lang === "fr" ? "avec" : "with"} ${lang === "fr" ? h.fr.toLowerCase() : h.en.toLowerCase()}` : name;
}
