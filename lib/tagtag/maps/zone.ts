/**
 * Tag-Tag : la zone d'activités animale (asets/jeu-du-chat/zone, données dans zoneData.ts).
 * Dehors (voies, parkings, parc des goldens) et quatre bâtiments où l'on entre, chacun sa zone :
 * l'élevage de golden retrievers, l'entrepôt (deux entrées), l'animalerie et le salon de toilettage.
 */
import { buildingsMap } from "./buildings.ts";
import { ZONE } from "./zoneData.ts";

export const ZONE_OUTSIDE = "zone-dehors";
export const ZONE_MAP = buildingsMap(ZONE, {
  id: "zone",
  name: { fr: "La zone d'activités", en: "The business park" },
  outside: { id: ZONE_OUTSIDE, name: { fr: "Dehors", en: "Outside" } },
  insides: [
    { id: "elevage", name: { fr: "Élevage de goldens", en: "Golden retriever breeder" }, building: "elevage", wings: ["elevage"], fallback: "Élevage" },
    { id: "entrepot", name: { fr: "Entrepôt", en: "Warehouse" }, building: "entrepot", wings: ["entrepot"], fallback: "Entrepôt" },
    { id: "animalerie", name: { fr: "Animalerie", en: "Pet shop" }, building: "animalerie", wings: ["animalerie"], fallback: "Animalerie" },
    { id: "toilettage", name: { fr: "Salon de toilettage", en: "Grooming salon" }, building: "toilettage", wings: ["toilettage"], fallback: "Toilettage" },
  ],
  alias: { exterieur: ZONE_OUTSIDE },
  speed: 140,
  catSpeed: 154,
  slow: 50,
  reach: 24,
});
