/** Tag-Tag : la ferme (première carte, dessinée en Canvas par app/tag-tag/draw.ts), une seule zone, sans murs. */
import { inRect, segRect, spawnGrid, type TagMap } from "../world.ts";

export const W = 1560,
  H = 1740,
  R = 17;
export type Block = { x: number; y: number; w: number; h: number; k: string };
export const blocks: Block[] = [];
// Quartiers en miroir, place centrale et quatre chemins traversants
for (const sx of [1, -1])
  for (const sy of [1, -1]) {
    for (const [x, y, w, h, k] of [
      [120, 160, 165, 104, "barn"],
      [450, 175, 170, 54, "hedge"],
      [170, 420, 60, 165, "hedge"],
      [345, 346, 75, 70, "tree"],
      [565, 410, 85, 80, "tree"],
      [368, 582, 165, 110, "pond"],
      [80, 735, 160, 56, "hay"],
      [641, 681, 56, 108, "hay"],
    ] as const)
      blocks.push({ x: sx > 0 ? x : W - x - w, y: sy > 0 ? y : H - y - h, w, h, k });
  }
blocks.push({ x: 714, y: 804, w: 132, h: 132, k: "pond" });
const rects = blocks.map((b) => [b.x, b.y, b.w, b.h] as const);

const base: Omit<TagMap, "spawns"> = {
  id: "ferme",
  name: { fr: "La ferme", en: "The farm" },
  W,
  H,
  R,
  speed: 240,
  catSpeed: 264,
  slow: 85,
  reach: 46,
  zones: [{ id: "ferme", kind: "outside", level: 0, name: { fr: "Ferme", en: "Farm" } }],
  portals: [],
  free: (_z, x, y) => x >= R && x <= W - R && y >= R && y <= H - R && !rects.some((r) => inRect(r, x, y, R)),
  wall: () => false,
  solid: (_z, x0, y0, x1, y1) => rects.some((r) => segRect(x0, y0, x1, y1, r)),
  hidden: false,
  // retirée du choix des cartes (2026-12-13, demande de l'utilisateur) ; gardée pour les tests du moteur
  playable: false,
};
export const FERME: TagMap = { ...base, spawns: spawnGrid(base, "ferme", 40, 30) };
