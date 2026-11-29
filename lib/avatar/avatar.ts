/**
 * Avatar personnalisé des élèves inscrits : un empilement de pièces (visage, yeux, cheveux…).
 * Les pièces viennent du pack d'avatar (public/avatar/<catégorie>/<id>.webp).
 */
import { PARTS } from "./parts.ts";

export type Category = keyof typeof PARTS;

export type SlotName = "visage" | "yeux" | "sourcils" | "bouche" | "cheveux" | "vetements" | "lunettes" | "chapeau" | "tete" | "main";

/** Une pièce choisie : « catégorie/id », ex. « cheveux_fille/05 ». */
export type AvatarConfig = Partial<Record<SlotName, string | null>>;

export const SLOTS: { name: SlotName; fr: string; en: string; cats: Category[]; optional: boolean }[] = [
  { name: "visage", fr: "Visage", en: "Face", cats: ["visages"], optional: false },
  { name: "cheveux", fr: "Cheveux", en: "Hair", cats: ["cheveux_garcon", "cheveux_fille"], optional: true },
  { name: "yeux", fr: "Yeux", en: "Eyes", cats: ["yeux"], optional: false },
  { name: "sourcils", fr: "Sourcils", en: "Eyebrows", cats: ["sourcils"], optional: false },
  { name: "bouche", fr: "Bouche", en: "Mouth", cats: ["bouches"], optional: false },
  { name: "vetements", fr: "Vêtements", en: "Clothes", cats: ["vetements_garcon", "vetements_fille"], optional: false },
  { name: "lunettes", fr: "Lunettes", en: "Glasses", cats: ["lunettes"], optional: true },
  { name: "chapeau", fr: "Chapeau", en: "Hat", cats: ["chapeaux"], optional: true },
  { name: "tete", fr: "Accessoire de tête", en: "Head accessory", cats: ["accessoires_tete"], optional: true },
  { name: "main", fr: "Dans la main", en: "In the hand", cats: ["accessoires_main"], optional: true },
];

/** Toutes les pièces possibles d'un emplacement. */
export const choices = (slot: SlotName) =>
  SLOTS.find((s) => s.name === slot)!.cats.flatMap((c) => PARTS[c].map(([id]) => `${c}/${id}`));

export function partSize(key: string): [number, number] | null {
  const [cat, id] = key.split("/");
  const it = (PARTS as Record<string, readonly (readonly [string, number, number])[]>)[cat]?.find((p) => p[0] === id);
  return it ? [it[1], it[2]] : null;
}

export const partUrl = (key: string) => `/avatar/${key}.webp`;

/* ------------------------------- mise en page ------------------------------- */

/** Zone de dessin de l'avatar (en px « virtuels »). */
export const AV_W = 200;
export const AV_H = 260;
const S = 1.5; // échelle du visage
type Anchor = { k: number; x: number; cy?: number; top?: number; bottom?: number };
export const LAYOUT: Record<SlotName, Anchor> = {
  vetements: { k: 1.15, x: 100, top: 146 },
  cheveux: { k: 1.05, x: 100, bottom: 161 },
  visage: { k: 1, x: 100, cy: 114 },
  yeux: { k: 0.72, x: 100, cy: 125 },
  sourcils: { k: 0.85, x: 100, cy: 100 },
  bouche: { k: 0.45, x: 100, cy: 144 },
  lunettes: { k: 1.1, x: 100, cy: 125 },
  tete: { k: 0.95, x: 100, cy: 80 },
  chapeau: { k: 1.2, x: 100, bottom: 100 },
  main: { k: 1, x: 158, cy: 214 },
};
/** Ovale du visage : les cheveux n'y sont dessinés que sur le haut (la frange). */
export const FACE_HOLE = { cx: 100, cy: 128, rx: 41, ry: 34 };

/** Ordre de dessin, du fond vers l'avant. « frange » = les cheveux redessinés devant le visage. */
export const DRAW_ORDER: (SlotName | "frange")[] = ["vetements", "cheveux", "visage", "frange", "yeux", "sourcils", "bouche", "lunettes", "tete", "chapeau", "main"];

export function placement(slot: SlotName, key: string) {
  const size = partSize(key);
  if (!size) return null;
  const l = LAYOUT[slot];
  const w = size[0] * S * l.k;
  const h = size[1] * S * l.k;
  const y = l.cy !== undefined ? l.cy - h / 2 : l.bottom !== undefined ? l.bottom - h : l.top!;
  return { x: l.x - w / 2, y, w, h };
}

/* ------------------------------- validation ------------------------------- */

export function cleanAvatar(input: unknown): AvatarConfig | null {
  if (!input || typeof input !== "object") return null;
  const out: AvatarConfig = {};
  for (const s of SLOTS) {
    const v = (input as Record<string, unknown>)[s.name];
    if (typeof v === "string" && choices(s.name).includes(v)) out[s.name] = v;
    else if (!s.optional) return null;
    else out[s.name] = null;
  }
  return out;
}

export function randomAvatar(rng: () => number = Math.random): AvatarConfig {
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  const girl = rng() < 0.5;
  const g = (slot: SlotName, cat?: Category) => pick(choices(slot).filter((k) => !cat || k.startsWith(cat + "/")));
  return {
    visage: g("visage"),
    cheveux: g("cheveux", girl ? "cheveux_fille" : "cheveux_garcon"),
    yeux: g("yeux"),
    sourcils: g("sourcils"),
    bouche: g("bouche"),
    vetements: g("vetements", girl ? "vetements_fille" : "vetements_garcon"),
    lunettes: rng() < 0.25 ? g("lunettes") : null,
    chapeau: rng() < 0.25 ? g("chapeau") : null,
    tete: null,
    main: rng() < 0.3 ? g("main") : null,
  };
}

/* ------------------------- « boutique » (pour rire) ------------------------- */

/**
 * Certaines pièces affichent un prix ou un gage… mais tout reste gratuit : la pièce s'applique quand même.
 * Le prix est fixe pour une pièce donnée (tiré de son nom). Les visages ne sont jamais « payants ».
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

export function priceOf(key: string): Price | null {
  if (key.startsWith("visages/")) return null;
  const h = hash(key);
  if (h % 100 >= 38) return null; // ~38 % des pièces sont « premium »
  const r = (h >>> 8) % 1000;
  if (r % 2 === 0) return { kind: "euros", amount: AMOUNTS[(r >> 1) % AMOUNTS.length] };
  const g = GAGES[(h >>> 4) % GAGES.length];
  return { kind: "gage", fr: g.fr, en: g.en };
}

export const euros = (n: number, lang: "fr" | "en" = "fr") => (lang === "fr" ? `${n.toFixed(2).replace(".", ",")} €` : `€${n.toFixed(2)}`);
