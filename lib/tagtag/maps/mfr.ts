/**
 * Tag-Tag : la MFR du Perche (asets/jeu-du-chat/mfr-v3, données dans mfrData.ts).
 * Deux zones : la cour (extérieur) et le rez-de-chaussée de l'école (trois ailes reliées par les couloirs),
 * reliées par trois portes : l'escalier, l'entrée de service et l'arche. Grille de 1 254 unités.
 */
import type { Rect } from "../world.ts";
import { buildingsMap } from "./buildings.ts";
import { MFR } from "./mfrData.ts";

export { footprint } from "./buildings.ts";
export const OUTSIDE = "cour";
export const INSIDE = "ecole-rdc";

export const MFR_MAP = buildingsMap(MFR, {
  id: "mfr",
  name: { fr: "La MFR", en: "The school" },
  outside: { id: OUTSIDE, name: { fr: "Cour", en: "Yard" } },
  insides: [{ id: INSIDE, name: { fr: "École · rez-de-chaussée", en: "School · ground floor" }, building: "ecole", wings: ["nord", "est", "sud"], fallback: "Couloir" }],
  roomIds: ["classe-a", "classe-b", "informatique", "reserve", "bureau", "foyer", "cdi", "atelier"],
  speed: 140,
  catSpeed: 154,
  slow: 50,
  reach: 24,
});

/** Pièces du rez-de-chaussée (identification seulement : leurs ouvertures sont celles des murs). */
export const ROOMS: { id: string; rect: Rect; name: string }[] = MFR_MAP.rooms;
/** La pièce où se trouvent les pieds, ou « couloir » sur le sol intérieur hors des pièces. */
export const placeAt = MFR_MAP.placeAt;
/** Pour le dessin : murs et ailes (rectangles). */
export const GEOMETRY = { wings: MFR_MAP.wingRects, walls: MFR_MAP.wallsOf(INSIDE) };
