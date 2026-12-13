/**
 * Tag-Tag : carte « dehors + bâtiments » construite à partir d'un carte.json fourni avec les calques
 * (MFR, zone d'activités…). Grille de `size` unités, origine en haut à gauche.
 *
 * - `wings` : rectangles des bâtiments. Chaque aile appartient à une zone intérieure (`zoneOf`) : la MFR a trois
 *   ailes pour un seul intérieur, la zone d'activités un intérieur par bâtiment.
 * - Murs, pièces et objets sont rangés dans la zone dont ils touchent l'aile (ou leur champ `zone` s'il existe).
 * - Les portes relient le dehors et la zone de la porte (`zone`, sinon l'intérieur par défaut).
 * - Dehors, les pieds ne vont pas dans les ailes ; dedans, ils restent dans les ailes de la zone, hors des murs
 *   (rayon compris) et des empreintes d'objets.
 */
import { inRect, segRect, spawnGrid, type Portal, type Rect, type TagMap, type Zone } from "../world.ts";

export type CarteObject = { readonly asset: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly footW: number; readonly footH: number; readonly base: number; readonly inside: boolean; readonly zone?: string };
export type Carte = {
  readonly size: number;
  readonly player: number;
  readonly radius: number;
  readonly bounds: readonly number[];
  readonly wings: readonly (readonly [string, number, number, number, number])[];
  readonly walls: readonly (readonly number[])[];
  readonly doors: readonly { readonly id: string; readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly zone?: string; readonly width?: number }[];
  readonly rooms: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly n: string; readonly zone?: string }[];
  readonly objects: readonly CarteObject[];
};
export type BuildingsConfig = {
  id: string;
  name: { fr: string; en: string };
  outside: { id: string; name: { fr: string; en: string } };
  /** zones intérieures, dans l'ordre ; la première est l'intérieur par défaut */
  insides: { id: string; name: { fr: string; en: string }; building: string; wings: string[]; fallback: string }[];
  /** nom de zone dans carte.json → id de zone du jeu (ex. « exterieur » → dehors) */
  alias?: Record<string, string>;
  /** identifiants des pièces, dans l'ordre de carte.json (sinon piece-N) */
  roomIds?: string[];
  speed: number;
  catSpeed: number;
  slow: number;
  reach: number;
};

/** empreinte au sol d'un objet (avant le rayon du joueur) */
export const footprint = (o: { x: number; base: number; footW: number; footH: number }): Rect => [o.x - o.footW / 2, o.base - o.footH, o.footW, o.footH];

export type BuildingsMap = TagMap & {
  /** zone de dessin d'un objet */
  objectZone(o: CarteObject): string;
  /** pièces (identification seulement) */
  rooms: { id: string; zone: string; rect: Rect; name: string }[];
  /** nom du lieu où sont les pieds (pièce, ou nom par défaut du bâtiment), null dehors */
  placeAt(z: string, x: number, y: number): string | null;
  /** murs d'une zone intérieure (pour la vue) */
  wallsOf(z: string): Rect[];
  /** ailes (pour le dessin) */
  wingRects: Rect[];
  outside: string;
};

export function buildingsMap(C: Carte, cfg: BuildingsConfig): BuildingsMap {
  const S = C.size,
    R = C.radius,
    OUT = cfg.outside.id;
  const alias = (z: string) => cfg.alias?.[z] ?? z;
  const wingZone = new Map<string, string>();
  for (const z of cfg.insides) for (const w of z.wings) wingZone.set(w, z.id);
  const wings = C.wings.map(([id, x, y, w, h]) => ({ zone: wingZone.get(id) ?? cfg.insides[0].id, rect: [x, y, w, h] as Rect }));
  const near = (r: Rect, w: Rect, pad = 10) => r[0] < w[0] + w[2] + pad && r[0] + r[2] > w[0] - pad && r[1] < w[1] + w[3] + pad && r[1] + r[3] > w[1] - pad;
  const zoneOfRect = (r: Rect) => wings.find((w) => near(r, w.rect))?.zone ?? cfg.insides[0].id;
  const byZone = <T>(list: T[], zone: (t: T) => string) => {
    const m = new Map<string, T[]>();
    for (const t of list) m.set(zone(t), [...(m.get(zone(t)) ?? []), t]);
    return (z: string) => m.get(z) ?? [];
  };
  const walls = byZone(
    C.walls.map(([x, y, w, h]) => [x, y, w, h] as Rect),
    (r) => zoneOfRect(r),
  );
  const wingsOf = byZone(wings, (w) => w.zone);
  const objectZone = (o: CarteObject) => (o.zone ? alias(o.zone) : o.inside ? zoneOfRect(footprint(o)) : OUT);
  const feet = byZone(C.objects as CarteObject[], objectZone);
  const feetRects = new Map<string, Rect[]>();
  const feetOf = (z: string) => {
    if (!feetRects.has(z)) feetRects.set(z, feet(z).map(footprint));
    return feetRects.get(z)!;
  };
  const insideIds = new Set(cfg.insides.map((z) => z.id));
  const allWings = wings.map((w) => w.rect);
  const lo = C.bounds[0] + R;

  const rooms = C.rooms.map((r, i) => {
    const rect = [r.x, r.y, r.w, r.h] as Rect;
    return { id: cfg.roomIds?.[i] ?? `piece-${i}`, zone: r.zone ? alias(r.zone) : zoneOfRect(rect), rect, name: r.n };
  });
  function placeAt(z: string, x: number, y: number): string | null {
    if (!insideIds.has(z)) return null;
    return rooms.find((r) => r.zone === z && inRect(r.rect, x, y))?.name ?? cfg.insides.find((q) => q.id === z)!.fallback;
  }

  function free(z: string, x: number, y: number) {
    if (x < lo || x > S - lo || y < lo || y > S - lo) return false;
    if (z === OUT) return !allWings.some((w) => inRect(w, x, y)) && !feetOf(OUT).some((f) => inRect(f, x, y, R));
    if (!insideIds.has(z)) return false;
    return wingsOf(z).some((w) => inRect(w.rect, x, y, 0.01)) && !walls(z).some((w) => inRect(w, x, y, R)) && !feetOf(z).some((f) => inRect(f, x, y, R));
  }

  const portals: Portal[] = C.doors.map((d) => ({
    id: d.id,
    kind: "door",
    half: d.width ? Math.round(d.width / 2 - R) : 17,
    a: { zone: OUT, x: d.x, y: d.y, dx: d.dx, dy: d.dy },
    b: { zone: d.zone ? alias(d.zone) : cfg.insides[0].id, x: d.x, y: d.y, dx: -d.dx, dy: -d.dy },
  }));

  const zones: Zone[] = [
    { id: OUT, kind: "outside", level: 0, name: cfg.outside.name },
    ...cfg.insides.map((z) => ({ id: z.id, kind: "inside" as const, level: 0, building: z.building, name: z.name })),
  ];
  const base: Omit<TagMap, "spawns"> = {
    id: cfg.id,
    name: cfg.name,
    W: S,
    H: S,
    R,
    speed: cfg.speed,
    catSpeed: cfg.catSpeed,
    slow: cfg.slow,
    reach: cfg.reach,
    zones,
    portals,
    free,
    wall: (z, x0, y0, x1, y1) => insideIds.has(z) && walls(z).some((w) => segRect(x0, y0, x1, y1, w)),
    solid: (z, x0, y0, x1, y1) =>
      z === OUT
        ? allWings.some((w) => segRect(x0, y0, x1, y1, w)) || feetOf(OUT).some((f) => segRect(x0, y0, x1, y1, f))
        : walls(z).some((w) => segRect(x0, y0, x1, y1, w)) || feetOf(z).some((f) => segRect(x0, y0, x1, y1, f)),
    hidden: true,
    playable: true,
  };
  return { ...base, spawns: spawnGrid(base, OUT, 24, 12), objectZone, rooms, placeAt, wallsOf: walls, wingRects: allWings, outside: OUT };
}
