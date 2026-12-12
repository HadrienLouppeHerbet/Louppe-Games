/**
 * Tag-Tag : la MFR du Perche (asets/jeu-du-chat/mfr, données dans mfrData.ts).
 * Deux zones : la cour (extérieur) et le rez-de-chaussée de l'école (trois ailes reliées par les couloirs),
 * reliées par trois portes : l'escalier, l'entrée de service et l'arche. Grille de 1 254 unités.
 */
import { inRect, segRect, spawnGrid, type Portal, type Rect, type TagMap } from "../world.ts";
import { MFR } from "./mfrData.ts";

export const OUTSIDE = "cour";
export const INSIDE = "ecole-rdc";
const S = MFR.size,
  R = MFR.radius;
const wings: Rect[] = MFR.wings.map(([, x, y, w, h]) => [x, y, w, h] as const);
const walls: Rect[] = MFR.walls.map(([x, y, w, h]) => [x, y, w, h] as const);
/** empreinte au sol d'un objet (avant le rayon du joueur) */
export const footprint = (o: { x: number; base: number; footW: number; footH: number }): Rect => [o.x - o.footW / 2, o.base - o.footH, o.footW, o.footH];
const feet = { out: MFR.objects.filter((o) => !o.inside).map(footprint), in: MFR.objects.filter((o) => o.inside).map(footprint) };
/** clôture : bounds [27, 27, 1227, 1227] (marge de la clôture), rayon compris */
const lo = MFR.bounds[0] + R;

/** Pièces du rez-de-chaussée (identification seulement : leurs ouvertures sont celles des murs). */
export const ROOMS = MFR.rooms.map((r, i) => ({ id: ["classe-a", "classe-b", "informatique", "reserve", "bureau", "foyer", "cdi", "atelier"][i] ?? `piece-${i}`, rect: [r.x, r.y, r.w, r.h] as Rect, name: r.n }));
/** La pièce où se trouvent les pieds, ou « couloir » sur le sol intérieur hors des pièces. */
export function placeAt(z: string, x: number, y: number): string | null {
  if (z !== INSIDE) return null;
  return ROOMS.find((r) => inRect(r.rect, x, y))?.name ?? "Couloir";
}

function free(z: string, x: number, y: number) {
  if (x < lo || x > S - lo || y < lo || y > S - lo) return false;
  if (z === INSIDE) return wings.some((w) => inRect(w, x, y, 0.01)) && !walls.some((w) => inRect(w, x, y, R)) && !feet.in.some((f) => inRect(f, x, y, R));
  if (z === OUTSIDE) return !wings.some((w) => inRect(w, x, y)) && !feet.out.some((f) => inRect(f, x, y, R));
  return false;
}

const portals: Portal[] = MFR.doors.map((d) => ({
  id: d.id,
  kind: "door",
  half: 17,
  a: { zone: OUTSIDE, x: d.x, y: d.y, dx: d.dx, dy: d.dy },
  b: { zone: INSIDE, x: d.x, y: d.y, dx: -d.dx, dy: -d.dy },
}));

const base: Omit<TagMap, "spawns"> = {
  id: "mfr",
  name: { fr: "La MFR", en: "The school" },
  W: S,
  H: S,
  R,
  speed: 140,
  catSpeed: 154,
  slow: 50,
  reach: 24,
  zones: [
    { id: OUTSIDE, kind: "outside", level: 0, name: { fr: "Cour", en: "Yard" } },
    { id: INSIDE, kind: "inside", level: 0, building: "ecole", name: { fr: "École · rez-de-chaussée", en: "School · ground floor" } },
  ],
  portals,
  free,
  wall: (z, x0, y0, x1, y1) => z === INSIDE && walls.some((w) => segRect(x0, y0, x1, y1, w)),
  solid: (z, x0, y0, x1, y1) =>
    z === INSIDE ? walls.some((w) => segRect(x0, y0, x1, y1, w)) || feet.in.some((f) => segRect(x0, y0, x1, y1, f)) : wings.some((w) => segRect(x0, y0, x1, y1, w)) || feet.out.some((f) => segRect(x0, y0, x1, y1, f)),
  hidden: true,
  playable: true,
};
export const MFR_MAP: TagMap = { ...base, spawns: spawnGrid(base, OUTSIDE, 24, 12) };
/** Pour le dessin : murs et ailes (rectangles). */
export const GEOMETRY = { wings, walls };
