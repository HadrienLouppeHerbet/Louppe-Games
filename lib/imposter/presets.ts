/**
 * Configurations enregistrées pour « L'Imposteur » (réglages + liste de mots),
 * choisies par le formateur au moment de créer des salles.
 */
import { kv, withLock } from "../store.ts";
import { MAX_IMPOSTERS, MAX_PLAYERS, MIN_PLAYERS, minPlayersFor, NO_LIMIT, randomId, type ClueMode, type ImposterMode } from "./logic.ts";
import { cleanCategories, parseWordList } from "./words.ts";

export type Preset = {
  id: string;
  name: string;
  maxPlayers: number;
  autoStart: boolean;
  clueMode: ClueMode;
  /** indices en anglais uniquement (absent : non) */
  englishOnly?: boolean;
  imposterMode: ImposterMode;
  /** nombre d'imposteurs par partie (1 si absent : anciennes configurations) */
  imposterCount?: number;
  /** Liste de mots au format texte : « mot ; mot proche ; catégorie » par ligne. */
  words: string;
  /** catégories de la liste intégrée (utilisées si la liste de mots est vide ; absent ou vide : toutes) */
  categories?: string[];
  updatedAt: number;
};

const KEY = "imposter:presets";

/** Exemple créé au premier usage (modifiable / supprimable ensuite). */
const EXAMPLES: Omit<Preset, "id" | "updatedAt">[] = [
  {
    name: "Imposteur 2nd Canin",
    maxPlayers: 6,
    autoStart: true,
    clueMode: "written",
    imposterMode: "nothing",
    words: [
      "German shepherd ; Belgian shepherd ; Breeds",
      "Labrador ; golden retriever ; Breeds",
      "poodle ; bichon ; Breeds",
      "bulldog ; pug ; Breeds",
      "chihuahua ; Yorkshire terrier ; Breeds",
      "beagle ; basset hound ; Breeds",
      "border collie ; Australian shepherd ; Breeds",
      "husky ; malamute ; Breeds",
      "dachshund ; corgi ; Breeds",
      "brush ; comb ; Grooming",
      "shampoo ; conditioner ; Grooming",
      "clippers ; scissors ; Grooming",
      "hair dryer ; towel ; Grooming",
      "nail clippers ; nail file ; Grooming",
      "vaccine ; pill ; Health",
      "flea ; tick ; Health",
      "vet ; nurse ; Jobs",
      "groomer ; hairdresser ; Jobs",
      "dog trainer ; dog walker ; Jobs",
      "breeder ; pet sitter ; Jobs",
      "collar ; harness ; Equipment",
      "leash ; muzzle ; Equipment",
      "crate ; kennel ; Equipment",
      "bowl ; feeder ; Equipment",
      "dog food ; treat ; Food",
      "bone ; chew toy ; Food",
      "ball ; frisbee ; Toys",
      "paw ; claw ; Body",
      "tail ; ear ; Body",
      "fur ; coat ; Body",
      "nose ; tongue ; Body",
      "teeth ; fang ; Body",
      "sit ; lie down ; Commands",
      "fetch ; catch ; Commands",
      "bark ; growl ; Behaviour",
      "wag ; jump ; Behaviour",
      "puppy ; kitten ; Animals",
      "dog ; wolf ; Animals",
      "animal shelter ; pet shop ; Places",
      "vet clinic ; grooming salon ; Places",
    ].join("\n"),
  },
];

export async function listPresets(): Promise<Preset[]> {
  const stored = await kv.get<Preset[]>(KEY);
  if (stored) return stored;
  // Première utilisation : on crée les exemples.
  return withLock(KEY, async () => {
    const again = await kv.get<Preset[]>(KEY);
    if (again) return again;
    const seeded = EXAMPLES.map((p) => ({ ...p, id: randomId(8), updatedAt: Date.now() }));
    await kv.set(KEY, seeded);
    return seeded;
  });
}

export class PresetError extends Error {}

export function cleanPreset(input: Partial<Preset>): Omit<Preset, "id" | "updatedAt"> {
  const name = String(input.name ?? "").trim().slice(0, 50);
  if (!name) throw new PresetError("Donne un nom à la configuration.");
  const maxPlayers = Math.floor(Number(input.maxPlayers));
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS) && maxPlayers !== NO_LIMIT)
    throw new PresetError(`Le nombre de places doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const imposterCount = Math.min(MAX_IMPOSTERS, Math.max(1, Math.floor(Number(input.imposterCount) || 1)));
  if (maxPlayers < minPlayersFor(imposterCount))
    throw new PresetError(`Avec ${imposterCount} imposteurs, il faut au moins ${minPlayersFor(imposterCount)} places.`);
  const words = String(input.words ?? "").slice(0, 20000);
  return {
    name,
    maxPlayers,
    autoStart: maxPlayers !== NO_LIMIT && input.autoStart !== false,
    clueMode: input.clueMode === "oral" ? "oral" : "written",
    englishOnly: input.englishOnly === true,
    imposterMode: input.imposterMode === "category" || input.imposterMode === "decoy" ? input.imposterMode : "nothing",
    imposterCount,
    categories: cleanCategories(input.categories),
    // normalise la liste (une entrée valide par ligne)
    words: parseWordList(words)
      .map((w) => {
        const parts = [w.word, w.decoy ?? "", w.category ?? ""];
        while (parts.length > 1 && !parts[parts.length - 1]) parts.pop();
        return parts.join(" ; ");
      })
      .join("\n"),
  };
}

/** Crée (sans id) ou met à jour (avec id) une configuration. */
export async function savePreset(input: Partial<Preset>): Promise<Preset> {
  const data = cleanPreset(input);
  return withLock(KEY, async () => {
    const list = (await kv.get<Preset[]>(KEY)) ?? [];
    if (list.some((p) => p.name.toLowerCase() === data.name.toLowerCase() && p.id !== input.id))
      throw new PresetError("Une configuration porte déjà ce nom.");
    let preset: Preset;
    const i = input.id ? list.findIndex((p) => p.id === input.id) : -1;
    if (i >= 0) {
      preset = { ...list[i], ...data, updatedAt: Date.now() };
      list[i] = preset;
    } else {
      if (list.length >= 100) throw new PresetError("Trop de configurations (100 max).");
      preset = { ...data, id: randomId(8), updatedAt: Date.now() };
      list.push(preset);
    }
    await kv.set(KEY, list);
    return preset;
  });
}

export async function deletePreset(id: string) {
  await withLock(KEY, async () => {
    const list = (await kv.get<Preset[]>(KEY)) ?? [];
    await kv.set(KEY, list.filter((p) => p.id !== id));
  });
}
