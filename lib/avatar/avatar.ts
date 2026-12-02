/**
 * Avatar personnalisé des élèves inscrits, d'après le pack « Avatar MFR Premium V3.1 » (proportions V3.1 déjà appliquées aux PNG).
 *
 * Règles du pack (README / manifest.json) :
 * - canevas 512 × 512, chaque PNG dessiné en (0,0) à sa taille d'origine (jamais recadré ni déformé) ;
 * - ordre des calques : LAYER_ORDER (cheveux arrière → cou → mains → tenue → oreilles → visage → … → main gauche → main droite) ;
 * - une seule coiffure (hair_m OU hair_f, deux calques indissociables pour les coiffures longues),
 *   un seul torse (torso_m OU torso_f) ;
 * - une seule carnation : cou et mains communs à tous, oreilles calées sur chaque visage (les visages 1 à 4 ont les leurs) ;
 * - les mains sont nommées côté écran, chacune peut porter un objet différent.
 */
import { BASE_LAYERS, CONFLICTS, HAT_MASK, ITEMS, LAYER_ORDER, type PackItem, type PackLayer } from "./pack.ts";
import { GRIP_MASKS, GRIP_OVERLAYS } from "./adjustments.generated.ts";
import { transformFor, type Transform } from "./transforms.ts";

export const AV_SIZE = 512;

export type Category = keyof typeof ITEMS;

export type SlotName =
  | "face" | "eyes" | "brows" | "mouth" | "nose" | "hair" | "torso"
  | "hat" | "glasses" | "facial_hair" | "face_accessory" | "hand_left" | "hand_right";

/** Configuration enregistrée : l'identifiant de l'élément choisi par emplacement (null = rien). */
export type AvatarConfig = { [K in SlotName]?: string | null } & {
  /** cacher les mèches qui dépassent du chapeau (par défaut : oui) */
  tuck?: boolean;
};

export type Slot = { name: SlotName; fr: string; en: string; icon: string; cats: Category[]; optional: boolean };

export const SLOTS: Slot[] = [
  { name: "face", fr: "Visage", en: "Face", icon: "🙂", cats: ["face"], optional: false },
  { name: "eyes", fr: "Yeux", en: "Eyes", icon: "👀", cats: ["eyes"], optional: false },
  { name: "brows", fr: "Sourcils", en: "Eyebrows", icon: "〰️", cats: ["brows"], optional: false },
  { name: "nose", fr: "Nez", en: "Nose", icon: "👃", cats: ["nose"], optional: false },
  { name: "mouth", fr: "Bouche", en: "Mouth", icon: "👄", cats: ["mouth"], optional: false },
  { name: "hair", fr: "Coiffure", en: "Hair", icon: "💇", cats: ["hair_m", "hair_f"], optional: false },
  { name: "torso", fr: "Tenue", en: "Outfit", icon: "👕", cats: ["torso_m", "torso_f"], optional: false },
  { name: "facial_hair", fr: "Barbe", en: "Beard", icon: "🧔", cats: ["facial_hair"], optional: true },
  { name: "face_accessory", fr: "Visage +", en: "Face extras", icon: "✨", cats: ["face_accessory"], optional: true },
  { name: "glasses", fr: "Lunettes", en: "Glasses", icon: "👓", cats: ["glasses"], optional: true },
  { name: "hat", fr: "Chapeau", en: "Hat", icon: "🎩", cats: ["hat"], optional: true },
  { name: "hand_left", fr: "Main gauche", en: "Left hand", icon: "🫲", cats: ["hand_item"], optional: true },
  { name: "hand_right", fr: "Main droite", en: "Right hand", icon: "🫱", cats: ["hand_item"], optional: true },
];

export const slotDef = (s: SlotName) => SLOTS.find((x) => x.name === s)!;

/** Tous les éléments possibles d'un emplacement. */
export const choices = (slot: SlotName): PackItem[] => slotDef(slot).cats.flatMap((c) => ITEMS[c]);

const INDEX = new Map<string, { cat: Category; item: PackItem }>();
for (const cat of Object.keys(ITEMS) as Category[]) for (const item of ITEMS[cat]) INDEX.set(item.id, { cat, item });

export const findItem = (id: string | null | undefined) => (id ? INDEX.get(id) ?? null : null);

export const assetUrl = (p: string) => `/avatar/${p}`;

/* ------------------------------- composition ------------------------------- */

/**
 * Un calque : PNG 512 × 512 posé avec `transform` (identité si absent).
 * `mask` (PNG 512 × 512 posé avec `maskTransform`) ne garde que les pixels du calque où le masque est opaque.
 */
export type DrawLayer = { layer: PackLayer; src: string; mask?: string; transform?: Transform; maskTransform?: Transform };

/** Masques de chapeau V3.2 (mêmes noms, dossier masques_v32 ; les anciens restent en place). */
const hatMaskOf = (hat: string) => HAT_MASK[hat]?.replace(/^masques\//,"masques_v32/");

/**
 * Les calques à dessiner, du fond vers l'avant, sur 512 × 512.
 * V3.2 : chaque calque reçoit le recalage prévu pour le visage choisi, et un objet tenu en main
 * est suivi de son calque « prise » (les doigts sur l'objet), effacé là où la tenue passe devant.
 */
export function layersOf(av: AvatarConfig): DrawLayer[] {
  const from: Partial<Record<PackLayer, SlotName>> = {
    face: "face", ears: "face", nose: "nose", facial_hair: "facial_hair", mouth: "mouth", eyes: "eyes", brows: "brows",
    face_accessory: "face_accessory", glasses: "glasses", hair_back: "hair", hair_front: "hair", torso: "torso",
    hat: "hat", hand_left: "hand_left", hand_right: "hand_right",
  };
  const hatMask = av.hat && av.tuck !== false ? hatMaskOf(av.hat) : undefined;
  const hatSrc = av.hat ? findItem(av.hat)?.item.layers.hat : undefined;
  const torsoSrc = av.torso ? findItem(av.torso)?.item.layers.torso : undefined;
  const face = av.face;
  const out: DrawLayer[] = [];
  for (const layer of LAYER_ORDER) {
    if (layer === "neck" || layer === "hands") {
      out.push({ layer, src: BASE_LAYERS[layer], transform: transformFor(BASE_LAYERS[layer], face) });
      continue;
    }
    const slot = from[layer];
    const it = slot ? findItem(av[slot])?.item : null;
    const p = it?.layers[layer];
    if (!p) continue;
    const masked = (layer === "hair_back" || layer === "hair_front") && hatMask;
    out.push({
      layer,
      src: p,
      transform: transformFor(p, face),
      ...(masked && { mask: hatMask, maskTransform: hatSrc ? transformFor(hatSrc, face) : undefined }),
    });
    const grip = (layer === "hand_left" || layer === "hand_right") && GRIP_OVERLAYS[p];
    if (grip) out.push({ layer, src: grip, mask: torsoSrc ? GRIP_MASKS[torsoSrc] : undefined });
  }
  return out;
}

/* --------------------------- compatibilités graphiques --------------------------- */

const CAT_SLOT: Partial<Record<Category, SlotName>> = { nose: "nose", mouth: "mouth", eyes: "eyes", brows: "brows", facial_hair: "facial_hair" };

/**
 * Si choisir `id` pour `slot` crée un défaut graphique avec l'avatar actuel, renvoie l'emplacement en conflit.
 * - chevauchements mesurés dans verification.json (ex. certains nez avec la bouche « cri ») ;
 * - cache-œil + lunettes (déconseillé par le pack).
 */
export function conflictWith(av: AvatarConfig, slot: SlotName, id: string | null): SlotName | null {
  if (!id) return null;
  for (const [ca, ia, cb, ib] of CONFLICTS) {
    const sa = CAT_SLOT[ca as Category], sb = CAT_SLOT[cb as Category];
    if (sa === slot && ia === id && sb && av[sb] === ib) return sb;
    if (sb === slot && ib === id && sa && av[sa] === ia) return sa;
  }
  const patch = (x: string | null | undefined) => !!findItem(x)?.item.eyePatch;
  if (slot === "glasses" && patch(av.face_accessory)) return "face_accessory";
  if (slot === "face_accessory" && patch(id) && av.glasses) return "glasses";
  return null;
}

export const hasConflict = (av: AvatarConfig) => SLOTS.some((s) => conflictWith(av, s.name, av[s.name] ?? null));

/* ------------------------------- validation ------------------------------- */

/** Identifiant au format du pack (ex. « eyes_09 ») d'un élément retiré entre deux versions du pack. */
const retired = (s: Slot, v: unknown) => typeof v === "string" && s.cats.some((c) => new RegExp(`^${c}_\\d{2}$`).test(v));

export function cleanAvatar(input: unknown): AvatarConfig | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const out: AvatarConfig = {};
  for (const s of SLOTS) {
    const v = raw[s.name];
    const found = typeof v === "string" ? findItem(v) : null;
    if (found && s.cats.includes(found.cat)) out[s.name] = v as string;
    else if (retired(s, v)) out[s.name] = DEFAULT_AVATAR[s.name] ?? null; // l'élève garde son avatar
    else if (!s.optional) return null; // ancien format ou élément inconnu
    else out[s.name] = null;
  }
  if (raw.tuck === false) out.tuck = false;
  if (hasConflict(out)) return null;
  return out;
}

/* ------------------------------- avatars tout faits ------------------------------- */

/** Avatar de départ (bouton « Réinitialiser ») : sans aucun accessoire. */
export const DEFAULT_AVATAR: AvatarConfig = {
  face: "face_01", eyes: "eyes_01", brows: "brows_05", nose: "nose_01", mouth: "mouth_01",
  hair: "hair_m_01", torso: "torso_m_21",
  facial_hair: null, face_accessory: null, glasses: null, hat: null, hand_left: null, hand_right: null,
};

export function randomAvatar(rng: () => number = Math.random): AvatarConfig {
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  const girl = rng() < 0.5;
  const g = girl ? "fille" : "garcon";
  const ids = (cat: Category, group?: string) => ITEMS[cat].filter((i) => !group || !i.group || i.group === group).map((i) => i.id);
  for (let tries = 0; tries < 50; tries++) {
    const hand = rng() < 0.4 ? pick(ids("hand_item")) : null;
    const av: AvatarConfig = {
      face: pick(ids("face", g)),
      eyes: pick(ids("eyes", g)),
      brows: pick(ids("brows", g)),
      nose: pick(ids("nose")),
      mouth: pick(ids("mouth", g)),
      hair: pick(ids(girl ? "hair_f" : "hair_m")),
      torso: pick(ids(girl ? "torso_f" : "torso_m")),
      facial_hair: !girl && rng() < 0.25 ? pick(ids("facial_hair")) : null,
      face_accessory: rng() < 0.3 ? pick(ids("face_accessory")) : null,
      glasses: rng() < 0.25 ? pick(ids("glasses")) : null,
      hat: rng() < 0.3 ? pick(ids("hat")) : null,
      hand_left: rng() < 0.5 ? hand : null,
      hand_right: rng() < 0.5 ? (rng() < 0.5 ? hand : pick(ids("hand_item"))) : null,
    };
    if (!hasConflict(av)) return av;
  }
  return { ...DEFAULT_AVATAR };
}

/* ------------------------- « boutique » (pour rire) ------------------------- */

/**
 * Certains éléments affichent un prix ou un gage… mais tout reste gratuit : l'élément s'applique quand même.
 * Le prix est fixe pour un élément donné (tiré de son identifiant). Les visages ne sont jamais « payants ».
 */
export type Price = { kind: "euros"; amount: number } | { kind: "gage"; fr: string; en: string };

const GAGES = [
  { fr: "Fais 5 pompes", en: "Do 5 push-ups" },
  { fr: "Fais un compliment au formateur", en: "Pay the teacher a compliment" },
  { fr: "Fais un bisou à Ashe", en: "Give Ashe a kiss" },
  { fr: "Fais une caresse à Ashe", en: "Give Ashe a cuddle" },
  { fr: "Donne un biscuit à Ashe", en: "Give Ashe a biscuit" },
];
const AMOUNTS = [0.99, 1.99, 2.99, 4.99, 7.99, 9.99, 14.99, 49.99];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function priceOf(id: string): Price | null {
  if (id.startsWith("face_") && !id.startsWith("face_accessory")) return null;
  const h = hash(id);
  if (h % 100 >= 38) return null; // ~38 % des éléments sont « premium »
  const r = (h >>> 8) % 1000;
  if (r % 2 === 0) return { kind: "euros", amount: AMOUNTS[(r >> 1) % AMOUNTS.length] };
  const g = GAGES[(h >>> 4) % GAGES.length];
  return { kind: "gage", fr: g.fr, en: g.en };
}

export const euros = (n: number, lang: "fr" | "en" = "fr") => (lang === "fr" ? `${n.toFixed(2).replace(".", ",")} €` : `€${n.toFixed(2)}`);
