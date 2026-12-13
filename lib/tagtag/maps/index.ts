/** Tag-Tag : les cartes jouables. Une carte de test peut être ajoutée par les tests (jamais proposée aux élèves). */
import type { TagMap } from "../world.ts";
import { FERME } from "./ferme.ts";
import { MFR_MAP } from "./mfr.ts";
import { ZONE_MAP } from "./zone.ts";

export const MAPS = new Map<string, TagMap>([
  [MFR_MAP.id, MFR_MAP],
  [ZONE_MAP.id, ZONE_MAP],
  [FERME.id, FERME],
]);
/** carte proposée par défaut à la création d'une salle */
export const DEFAULT_MAP = MFR_MAP.id;
export const playableMaps = () => [...MAPS.values()].filter((m) => m.playable);
export const mapById = (id: string) => MAPS.get(id) ?? FERME;
