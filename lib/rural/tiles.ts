/**
 * Rural Empire : choix du dessin de chaque parcelle selon ses voisines (tuiles « raccordées »).
 * Le terrain de jeu ne change pas : seul l'aspect s'adapte pour que les rivières se suivent, que la côte
 * soit continue et que les rochers forment des montagnes sur plusieurs parcelles.
 *
 * Côtés d'une parcelle, tels qu'on les voit à l'écran (losange) :
 *   ne = haut droit (voisine y − 1) · se = bas droit (x + 1) · sw = bas gauche (y + 1) · nw = haut gauche (x − 1)
 * Noms de fichiers : public/games/rural/terrains/v2/<nom>.webp, côtés toujours dans l'ordre ne, se, sw, nw.
 */
import type { Terrain } from "./config.ts";
import { at, xy } from "./board.ts";

export type Edge = "ne" | "se" | "sw" | "nw";
export const EDGES: Edge[] = ["ne", "se", "sw", "nw"];
const OPPOSITE: Record<Edge, Edge> = { ne: "sw", sw: "ne", se: "nw", nw: "se" };

/** La parcelle voisine d'un côté (-1 : hors de la carte). */
export function neighbor(i: number, e: Edge) {
  const { x, y } = xy(i);
  return e === "ne" ? at(x, y - 1) : e === "se" ? at(x + 1, y) : e === "sw" ? at(x, y + 1) : at(x - 1, y);
}

const key = (edges: Edge[]) => EDGES.filter((e) => edges.includes(e)).join("-");

export type BaseTile = { cell: number; terrain: Terrain; file: string };
export type Sprite = { kind: "massif" | "crete_x" | "crete_y" | "pic"; cells: number[]; file: string };

/** Variante d'aspect stable (1 ou 2) pour éviter la répétition des forêts, champs, pentes… */
const alt = (i: number, variant: number) => (((i * 7 + variant * 13 + (i >> 2)) % 5) < 2 ? 2 : 1);

/** Côtés d'une rivière : ses voisines d'eau ; à une extrémité au bord de la carte, elle continue hors de la carte. */
export function riverEdges(land: Terrain[], i: number): Edge[] {
  const water = (n: number) => n >= 0 && (land[n] === "riviere" || land[n] === "mer");
  const edges = EDGES.filter((e) => water(neighbor(i, e)));
  if (edges.length === 1) {
    const out = EDGES.filter((e) => neighbor(i, e) < 0);
    const go = out.includes(OPPOSITE[edges[0]]) ? OPPOSITE[edges[0]] : out[0];
    if (go) edges.push(go);
  }
  return EDGES.filter((e) => edges.includes(e));
}

/** Le dessin de chaque parcelle (fond) et les grands éléments sur plusieurs parcelles (montagnes). */
export function mapTiles(land: Terrain[], variant = 0): { base: BaseTile[]; sprites: Sprite[] } {
  const base: BaseTile[] = [];
  const sprites: Sprite[] = [];
  // rochers : massifs 2 × 2, puis crêtes de 2 parcelles, puis pics isolés
  const rock = new Set(land.map((t, i) => (t === "rocher" ? i : -1)).filter((i) => i >= 0));
  const taken = new Set<number>();
  const free = (i: number) => i >= 0 && rock.has(i) && !taken.has(i);
  for (let i = 0; i < land.length; i++) {
    const { x, y } = xy(i);
    const block = [i, at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)];
    if (block.every(free)) {
      block.forEach((c) => taken.add(c));
      sprites.push({ kind: "massif", cells: block, file: `massif_2x2_${alt(i, variant) === 1 ? "a" : "b"}` });
    }
  }
  for (let i = 0; i < land.length; i++) {
    if (!free(i)) continue;
    const { x, y } = xy(i);
    const right = at(x + 1, y), down = at(x, y + 1);
    if (free(right)) {
      [i, right].forEach((c) => taken.add(c));
      sprites.push({ kind: "crete_x", cells: [i, right], file: "crete_x" });
    } else if (free(down)) {
      [i, down].forEach((c) => taken.add(c));
      sprites.push({ kind: "crete_y", cells: [i, down], file: "crete_y" });
    } else {
      taken.add(i);
      sprites.push({ kind: "pic", cells: [i], file: "pic" });
    }
  }

  land.forEach((t, i) => {
    let file: string;
    if (t === "riviere") {
      const edges = riverEdges(land, i);
      const sea = edges.filter((e) => land[neighbor(i, e)] === "mer");
      const banks = EDGES.filter((e) => !edges.includes(e)).map((e) => neighbor(i, e)).filter((n) => n >= 0);
      const sandy = banks.length > 0 && banks.every((n) => land[n] === "plage" || land[n] === "mer");
      const straight = edges.length === 2 && OPPOSITE[edges[0]] === edges[1];
      if (sea.length === 1 && straight) file = `embouchure_mer-${sea[0]}`;
      else if (sandy && straight) file = `riviere_sable_${key(edges)}`;
      else file = `riviere_${key(edges)}`;
    } else if (t === "plage") {
      const sea = EDGES.filter((e) => land[neighbor(i, e)] === "mer");
      file = sea.length ? `plage_${key(sea)}` : "plage_0";
    } else if (t === "rocher") file = "pente_1"; // sous la montagne dessinée par-dessus
    else if (t === "mer" || t === "protege") file = t; // tuile actuelle conservée
    else file = `${t}_${alt(i, variant)}`;
    base.push({ cell: i, terrain: t, file });
  });
  return { base, sprites };
}

/** Toutes les illustrations « v2 » que le jeu peut demander (pour la livraison graphique). */
export const V2_FILES = [
  // rivières : 6 tronçons à deux côtés, 4 sources
  ...["ne-sw", "se-nw", "ne-se", "se-sw", "sw-nw", "ne-nw"].map((k) => `riviere_${k}`),
  ...EDGES.map((e) => `riviere_${e}`),
  // rivière sur la plage, embouchures (la mer est toujours devant : côté bas gauche ou bas droit)
  "riviere_sable_ne-sw", "riviere_sable_se-nw", "embouchure_mer-sw", "embouchure_mer-se",
  // plages : sans mer, mer d'un côté, mer sur deux côtés voisins
  "plage_0", ...EDGES.map((e) => `plage_${e}`), "plage_ne-se", "plage_se-sw", "plage_sw-nw", "plage_ne-nw",
  // montagnes sur plusieurs parcelles
  "massif_2x2_a", "massif_2x2_b", "crete_x", "crete_y", "pic",
  // deuxièmes versions des fonds (et pente sans sommet)
  "pente_1", "pente_2", "foret_1", "foret_2", "agricole_1", "agricole_2", "constructible_1", "constructible_2",
] as const;

const V2 = new Set<string>(V2_FILES);
/** Chemin de l'illustration d'une parcelle : nouvelle tuile si elle est livrée (`v2` vrai), sinon la tuile actuelle du terrain. */
export const tilePath = (b: BaseTile, v2: boolean) => (v2 && V2.has(b.file) ? `terrains/v2/${b.file}` : `terrains/${b.terrain}`);
