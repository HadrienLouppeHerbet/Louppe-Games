/**
 * Cartes de Dog Shepherd (pack d'assets « dog-shipper », images dans public/dog-shepherd/cartes/<id>/).
 *
 * Coordonnées normalisées entre 0 et 1 (origine en haut à gauche) : x × largeur, y × hauteur du fond.
 * Les rayons (`r`) sont en fraction de la LARGEUR de la carte.
 * Données reprises de carte.json, puis complétées à la main en superposant les collisions au visuel :
 * limites resserrées sur les haies et les murets, obstacles peints sur le fond (troncs, rochers, maison),
 * clôtures des enclos arrondis (alpage, berge, clairière) suivies segment par segment.
 */
export type Pt = [number, number];
export type MapDef = {
  id: string;
  name: { fr: string; en: string };
  /** taille du fond en pixels */
  w: number;
  h: number;
  /** zone jouable [gauche, haut, droite, bas] */
  bounds: [number, number, number, number];
  /** dossier des images (public/dog-shepherd/cartes/<image>/), si ce n'est pas `id` */
  image?: string;
  /** enclos (absent sur les cartes du mode Concours) */
  pen?: {
    /** clôture : ligne brisée d'un poteau de l'entrée à l'autre, en faisant le tour de l'enclos */
    fence: Pt[];
  };
  /**
   * Cartes du Duel : un enclos par équipe (à la place de `pen`). `drawn` : clôture absente de l'image,
   * dessinée par le jeu (carte provisoire).
   */
  pens?: { fence: Pt[]; team: number; drawn?: boolean }[];
  /** parcours du mode Concours (barrières et berger à contourner dans l'ordre) */
  course?: Course;
  /** eau ou falaise : polygones infranchissables */
  water: Pt[][];
  /** obstacles peints sur le fond : cercles [x, y, r] */
  blocks: [number, number, number][];
  /** arbres ajoutés par-dessus le fond (calques) : dessinés triés avec les animaux */
  trees: { layer: string; px: Pt; foot: Pt; r: number }[];
};

export const MAPS: MapDef[] = [
  {
    id: "01-prairie-normande",
    name: { fr: "Prairie normande", en: "Normandy meadow" },
    w: 825,
    h: 460,
    bounds: [0.06, 0.1, 0.94, 0.86],
    pen: { fence: [[0.8193, 0.35], [0.764, 0.35], [0.764, 0.12], [0.922, 0.12], [0.922, 0.35], [0.8667, 0.35]] },
    water: [
      // maison, jardin et muret en haut à gauche
      [[0, 0], [0.36, 0], [0.36, 0.13], [0.3, 0.2], [0.27, 0.23], [0.1, 0.33], [0.05, 0.37], [0, 0.37]],
    ],
    blocks: [[0.1, 0.8, 0.05], [0.3, 0.665, 0.025], [0.335, 0.67, 0.015], [0.47, 0.235, 0.012], [0.885, 0.835, 0.06], [0.82, 0.885, 0.03], [0.9, 0.655, 0.015], [0.1, 0.47, 0.012], [0.72, 0.74, 0.01]],
    trees: [
      { layer: "arbre-01.webp", px: [203, 110], foot: [0.3, 0.42], r: 0.014 },
      { layer: "arbre-02.webp", px: [401, 216], foot: [0.54, 0.65], r: 0.014 },
      { layer: "arbre-03.webp", px: [128, 267], foot: [0.21, 0.76], r: 0.014 },
    ],
  },
  {
    id: "02-alpage",
    name: { fr: "Alpage", en: "Alpine pasture" },
    w: 953,
    h: 533,
    bounds: [0.02, 0.19, 0.98, 0.93],
    pen: { fence: [[0.812, 0.745], [0.765, 0.67], [0.758, 0.57], [0.79, 0.51], [0.915, 0.505], [0.962, 0.56], [0.962, 0.68], [0.882, 0.75]] },
    water: [
      [[0, 0.35], [0.11, 0.29], [0.24, 0.34], [0.4, 0.39], [0.438, 0.38], [0.438, 0.47], [0.35, 0.47], [0.19, 0.42], [0.04, 0.44], [0, 0.48]],
      [[0.524, 0.37], [0.64, 0.33], [0.76, 0.33], [0.86, 0.23], [1, 0.19], [1, 0.34], [0.86, 0.35], [0.73, 0.41], [0.58, 0.42], [0.524, 0.47]],
      // montagnes et sapins du haut
      [[0, 0], [1, 0], [1, 0.19], [0.86, 0.2], [0.72, 0.2], [0.6, 0.22], [0.45, 0.2], [0.3, 0.23], [0.12, 0.25], [0, 0.29]],
    ],
    blocks: [[0.405, 0.215, 0.022], [0.106, 0.645, 0.025], [0.572, 0.86, 0.025], [0.04, 0.87, 0.05], [0.965, 0.9, 0.04], [0.97, 0.46, 0.04], [0.935, 0.8, 0.035], [0.14, 0.96, 0.03], [0.155, 0.69, 0.012], [0.86, 0.85, 0.015]],
    trees: [
      { layer: "arbre-01.webp", px: [217, 250], foot: [0.27, 0.65], r: 0.014 },
      { layer: "arbre-02.webp", px: [599, 208], foot: [0.67, 0.57], r: 0.014 },
    ],
  },
  {
    id: "03-berge",
    name: { fr: "Berge", en: "Riverbank" },
    w: 953,
    h: 530,
    bounds: [0.02, 0.05, 0.975, 0.94],
    pen: { fence: [[0.83, 0.29], [0.772, 0.24], [0.765, 0.1], [0.8, 0.055], [0.93, 0.055], [0.962, 0.1], [0.962, 0.24], [0.9, 0.29]] },
    // rivière : la rive droite suit l'eau de l'image (relevée pixel par pixel, quelques pixels de marge)
    water: [[[0, 0.19], [0.17, 0], [0.329, 0], [0.285, 0.113], [0.271, 0.151], [0.244, 0.189], [0.235, 0.226], [0.258, 0.264], [0.276, 0.302], [0.247, 0.34], [0.23, 0.377], [0.216, 0.415], [0.207, 0.453], [0.216, 0.491], [0.216, 0.528], [0.2, 0.566], [0.196, 0.604], [0.199, 0.642], [0.219, 0.679], [0.242, 0.717], [0.237, 0.755], [0.237, 0.792], [0.267, 0.83], [0.28, 0.868], [0.283, 0.906], [0.288, 0.943], [0.303, 0.981], [0.3, 1], [0, 1]]],
    blocks: [[0.535, 0.255, 0.025], [0.39, 0.735, 0.025], [0.862, 0.805, 0.025], [0.29, 0.22, 0.02], [0.25, 0.5, 0.018], [0.235, 0.58, 0.018], [0.25, 0.8, 0.022], [0.73, 0.04, 0.035], [0.965, 0.33, 0.03], [0.98, 0.96, 0.03], [0.67, 0.09, 0.015]],
    trees: [
      { layer: "arbre-01.webp", px: [510, 255], foot: [0.59, 0.66], r: 0.014 },
      { layer: "arbre-02.webp", px: [729, 159], foot: [0.82, 0.48], r: 0.014 },
    ],
  },
  {
    id: "04-littoral",
    name: { fr: "Littoral", en: "Seaside cliffs" },
    w: 825,
    h: 460,
    bounds: [0.03, 0.07, 0.97, 0.95],
    pen: { fence: [[0.098, 0.44], [0.05, 0.44], [0.05, 0.24], [0.198, 0.24], [0.198, 0.44], [0.148, 0.44]] },
    water: [[[0, 0.72], [0.17, 0.7], [0.35, 0.68], [0.52, 0.67], [0.7, 0.62], [0.83, 0.56], [1, 0.52], [1, 1], [0, 1]]],
    blocks: [[0.855, 0.075, 0.035], [0.27, 0.54, 0.02], [0.87, 0.48, 0.025], [0.61, 0.1, 0.015], [0.025, 0.15, 0.025], [0.5, 0.34, 0.012], [0.97, 0.26, 0.02]],
    trees: [
      { layer: "arbre-01.webp", px: [252, 92], foot: [0.36, 0.38], r: 0.014 },
      { layer: "arbre-02.webp", px: [549, 142], foot: [0.72, 0.49], r: 0.014 },
      { layer: "arbre-03.webp", px: [458, 18], foot: [0.61, 0.22], r: 0.014 },
    ],
  },
  {
    id: "05-verger",
    name: { fr: "Verger", en: "Orchard" },
    w: 953,
    h: 531,
    // en bas : jusqu'au pied du muret (les pieds des animaux), pour garder un couloir devant l'entrée de l'enclos
    bounds: [0.04, 0.07, 0.955, 0.965],
    pen: { fence: [[0.84, 0.915], [0.79, 0.915], [0.79, 0.68], [0.955, 0.68], [0.955, 0.915], [0.9, 0.915]] },
    water: [],
    blocks: [[0.12, 0.16, 0.05], [0.645, 0.245, 0.02], [0.725, 0.34, 0.02], [0.8, 0.28, 0.02], [0.14, 0.665, 0.02], [0.23, 0.77, 0.02], [0.605, 0.295, 0.015], [0.81, 0.355, 0.015], [0.1, 0.73, 0.02], [0.28, 0.815, 0.015], [0.565, 0.92, 0.015], [0.07, 0.245, 0.012]],
    trees: [
      { layer: "arbre-01.webp", px: [340, 239], foot: [0.41, 0.63], r: 0.014 },
      { layer: "arbre-02.webp", px: [368, 85], foot: [0.44, 0.34], r: 0.014 },
    ],
  },
  {
    id: "06-clairiere-automne",
    name: { fr: "Clairière d'automne", en: "Autumn clearing" },
    w: 953,
    h: 533,
    bounds: [0.04, 0.05, 0.96, 0.95],
    pen: { fence: [[0.165, 0.3], [0.105, 0.25], [0.105, 0.12], [0.14, 0.08], [0.26, 0.08], [0.285, 0.13], [0.285, 0.25], [0.23, 0.29]] },
    water: [
      [[0, 0.57], [0.14, 0.66], [0.29, 0.77], [0.423, 0.77], [0.423, 0.85], [0.32, 0.85], [0.18, 0.8], [0, 0.67]],
      [[0.564, 0.77], [0.65, 0.82], [0.78, 0.83], [0.9, 0.77], [1, 0.72], [1, 0.81], [0.89, 0.88], [0.77, 0.92], [0.65, 0.91], [0.564, 0.86]],
    ],
    blocks: [[0.41, 0.46, 0.025], [0.69, 0.21, 0.025], [0.85, 0.6, 0.025], [0.03, 0.33, 0.07], [0.955, 0.24, 0.06], [0.355, 0.13, 0.03], [0.975, 0.385, 0.03], [0.07, 0.92, 0.09], [0.93, 0.97, 0.08], [0.78, 1, 0.06], [0.28, 0.93, 0.025], [0.5, 0.0, 0.05]],
    trees: [
      { layer: "arbre-01.webp", px: [398, 69], foot: [0.47, 0.31], r: 0.014 },
      { layer: "arbre-02.webp", px: [636, 165], foot: [0.72, 0.49], r: 0.014 },
    ],
  },
  {
    id: "07-lande",
    name: { fr: "Lande", en: "Moorland" },
    w: 953,
    h: 531,
    bounds: [0.035, 0.06, 0.965, 0.92],
    pen: { fence: [[0.828, 0.545], [0.775, 0.545], [0.775, 0.28], [0.94, 0.28], [0.94, 0.545], [0.88, 0.545]] },
    water: [],
    blocks: [[0.1, 0.08, 0.05], [0.585, 0.18, 0.03], [0.21, 0.72, 0.035], [0.12, 0.62, 0.02], [0.28, 0.665, 0.02], [0.895, 0.86, 0.05], [0.85, 0.885, 0.03], [0.44, 0.27, 0.015], [0.13, 0.42, 0.02], [0.92, 0.19, 0.015], [0.32, 0.79, 0.015], [0.87, 0.11, 0.02]],
    trees: [
      { layer: "arbre-01.webp", px: [204, 42], foot: [0.27, 0.26], r: 0.014 },
      { layer: "arbre-02.webp", px: [462, 201], foot: [0.54, 0.56], r: 0.014 },
    ],
  },
];

/* ------------------------------- mode Concours ------------------------------- */

/** Sprites du parcours (pack « dog-shepherd-parcours ») : taille et ancrage au sol, en pixels de l'image d'origine. */
export const COURSE_SPRITES = {
  "barriere-verticale": { size: [15, 129], anchor: [7, 77] },
  "barriere-diagonale-descendante": { size: [97, 79], anchor: [48, 51] },
  "barriere-diagonale-montante": { size: [97, 81], anchor: [49, 53] },
  berger: { size: [40, 76], anchor: [12, 76] },
} as const;
export type CourseSprite = keyof typeof COURSE_SPRITES;

export type Course = {
  /** largeur du fond d'origine en pixels (les sprites du parcours sont à cette échelle) */
  srcW: number;
  /** départ du chien, et zone d'apparition des brebis [gauche, haut, droite, bas] */
  dog: Pt;
  sheep: [number, number, number, number];
  /** éléments dessinés : sprite, position au sol, numéro de l'obstacle (bleu une fois l'obstacle terminé) */
  items: { sprite: CourseSprite; at: Pt; gate: number }[];
  /** obstacles dans l'ordre : ligne à franchir (entre deux barrières, ou derrière le berger) */
  gates: [Pt, Pt][];
  /** barrières : segments infranchissables (d'un poteau d'extrémité à l'autre) */
  walls: [Pt, Pt][];
};

/** Parcours du berger : fond 1672 × 941 px ; positions relevées sur placement.json et les sprites. */
const SRC_W = 1672, SRC_H = 941;
const C = (x: number, y: number): Pt => [x / SRC_W, y / SRC_H];
/** extrémités (poteaux) d'une barrière posée au sol en (x, y) : demi-longueur relevée sur le sprite */
const HALF: Record<Exclude<CourseSprite, "berger">, [number, number]> = {
  "barriere-verticale": [0, 48],
  "barriere-diagonale-descendante": [44, 23.5],
  "barriere-diagonale-montante": [44, -24.5],
};
const ends = (s: Exclude<CourseSprite, "berger">, x: number, y: number): [Pt, Pt] => [C(x - HALF[s][0], y - HALF[s][1]), C(x + HALF[s][0], y + HALF[s][1])];
const PARCOURS: [Exclude<CourseSprite, "berger">, number, number, number][] = [
  ["barriere-verticale", 1162, 395, 1],
  ["barriere-verticale", 1163, 579, 1],
  ["barriere-diagonale-descendante", 479, 257, 3],
  ["barriere-diagonale-descendante", 628, 380, 3],
  ["barriere-diagonale-montante", 473, 810, 4],
  ["barriere-diagonale-montante", 603, 665, 4],
];
const BERGER = [289, 493] as const;

export const CONTEST_MAPS: MapDef[] = [
  {
    id: "c1-parcours-du-berger",
    name: { fr: "Parcours du berger", en: "Shepherd's course" },
    w: 953,
    h: 536,
    bounds: [0.065, 0.105, 0.935, 0.875],
    water: [],
    blocks: [
      // podium (caisses) et cerisier en haut à gauche, arbres des coins et des bords
      [230 / SRC_W, 155 / SRC_H, 50 / SRC_W], [320 / SRC_W, 150 / SRC_H, 45 / SRC_W], [490 / SRC_W, 150 / SRC_H, 32 / SRC_W],
      [165 / SRC_W, 785 / SRC_H, 32 / SRC_W], [1585 / SRC_W, 125 / SRC_H, 45 / SRC_W], [1605 / SRC_W, 240 / SRC_H, 45 / SRC_W],
      [1605 / SRC_W, 620 / SRC_H, 50 / SRC_W], [1290 / SRC_W, 830 / SRC_H, 40 / SRC_W],
      // le berger
      [BERGER[0] / SRC_W, (BERGER[1] - 4) / SRC_H, 11 / SRC_W],
    ],
    trees: [],
    course: {
      srcW: SRC_W,
      dog: C(380, 560),
      sheep: [1340 / SRC_W, 380 / SRC_H, 1500 / SRC_W, 570 / SRC_H],
      items: [...PARCOURS.map(([sprite, x, y, gate]) => ({ sprite, at: C(x, y), gate })), { sprite: "berger" as const, at: C(BERGER[0], BERGER[1]), gate: 2 }],
      gates: [
        // 1 : entre les deux barrières verticales, à droite
        [ends("barriere-verticale", 1162, 395)[1], ends("barriere-verticale", 1163, 579)[0]],
        // 2 : derrière le berger (entre lui et la haie de gauche)
        [C(BERGER[0] - 8, BERGER[1]), C(60, BERGER[1])],
        // 3 : entre les deux barrières du haut ; 4 : entre les deux du bas
        [ends("barriere-diagonale-descendante", 479, 257)[1], ends("barriere-diagonale-descendante", 628, 380)[0]],
        [ends("barriere-diagonale-montante", 473, 810)[1], ends("barriere-diagonale-montante", 603, 665)[0]],
      ],
      walls: PARCOURS.map(([sprite, x, y]) => ends(sprite, x, y)),
    },
  },
];

/* ------------------------------- cartes du Duel ------------------------------- */

/** Taille des cartes du Duel dans le jeu (images de 1254 px) : à cette taille, enclos et obstacles ont les mêmes proportions
 * par rapport aux animaux que sur les cartes actuelles (environ 1,7 fois leur largeur, 5 fois leur surface). */
export const DUEL_SIZE = 1400;
type Circle = [number, number, number];
/** miroir gauche / droite, et haut / bas */
const mx = (cs: Circle[]): Circle[] => [...cs, ...cs.map(([x, y, r]) => [1 - x, y, r] as Circle)];
const my = (cs: Circle[]): Circle[] => [...cs, ...cs.map(([x, y, r]) => [x, 1 - y, r] as Circle)];
const polyX = (p: Pt[]): Pt[] => p.map(([x, y]) => [1 - x, y]);
const polyY = (p: Pt[]): Pt[] => p.map(([x, y]) => [x, 1 - y]);
/** Ovale (étang, mare) en polygone de 12 côtés : centre et demi-axes en fractions de la carte. */
const oval = (cx: number, cy: number, rx: number, ry: number): Pt[] =>
  Array.from({ length: 12 }, (_, i) => [cx + rx * Math.cos((i * Math.PI) / 6), cy + ry * Math.sin((i * Math.PI) / 6)] as Pt);

/**
 * Carte du Duel : enclos à gauche (équipe 0, rouges) et son miroir à droite (équipe 1, bleus), entrée face au centre.
 * `pen` : enclos de gauche [gauche, droite, haut, bas] et entrée [haut, bas] sur son côté droit.
 */
function duelMap(o: { id: string; fr: string; en: string; bounds: MapDef["bounds"]; pen: [number, number, number, number]; gate: [number, number]; water: Pt[][]; blocks: Circle[] }): MapDef {
  const [x0, x1, y0, y1] = o.pen, [g0, g1] = o.gate;
  const left: Pt[] = [[x1, g0], [x1, y0], [x0, y0], [x0, y1], [x1, y1], [x1, g1]];
  return {
    id: o.id, name: { fr: o.fr, en: o.en }, w: DUEL_SIZE, h: DUEL_SIZE, bounds: o.bounds,
    pens: [{ fence: left, team: 0 }, { fence: polyX(left), team: 1 }],
    water: o.water, blocks: o.blocks, trees: [],
  };
}

/**
 * Cartes du Duel, une par saison (images faites avec ChatGPT, carrées et symétriques). Collisions tracées à la main
 * en superposant au visuel : bordure, enclos, eau, et un cercle par arbre, rocher ou obstacle (sur la moitié ou le
 * quart haut-gauche, le reste par miroir).
 */
export const DUEL_MAPS: MapDef[] = [
  duelMap({
    id: "d1-printemps", fr: "Printemps", en: "Spring",
    bounds: [0.055, 0.055, 0.945, 0.945],
    pen: [0.084, 0.1885, 0.437, 0.553], gate: [0.481, 0.513],
    // ruisseau au milieu, en haut jusqu'au pont et en bas à partir du pont
    water: [
      [[0.47, 0], [0.53, 0], [0.555, 0.1], [0.53, 0.16], [0.555, 0.22], [0.545, 0.29], [0.465, 0.29], [0.465, 0.22], [0.425, 0.16], [0.44, 0.1]],
      [[0.465, 0.71], [0.545, 0.71], [0.57, 0.78], [0.56, 0.86], [0.545, 0.95], [0.53, 1], [0.47, 1], [0.44, 0.9], [0.455, 0.8]],
    ],
    blocks: mx([
      // haut : cerisier blanc, cerisier rose, rochers
      [0.25, 0.145, 0.045], [0.3, 0.255, 0.045], [0.195, 0.26, 0.03], [0.255, 0.29, 0.022], [0.21, 0.38, 0.03], [0.105, 0.32, 0.025], [0.12, 0.175, 0.014],
      // bas : rochers, cerisier rose, rochers, cerisier blanc
      [0.195, 0.62, 0.028], [0.09, 0.69, 0.03], [0.255, 0.71, 0.045], [0.185, 0.755, 0.028], [0.26, 0.845, 0.045],
    ]),
  }),
  duelMap({
    id: "d2-ete", fr: "Été", en: "Summer",
    bounds: [0.05, 0.055, 0.95, 0.94],
    pen: [0.078, 0.186, 0.433, 0.544], gate: [0.479, 0.51],
    water: [oval(0.29, 0.28, 0.062, 0.035), polyX(oval(0.29, 0.28, 0.062, 0.035)), oval(0.29, 0.705, 0.062, 0.035), polyX(oval(0.29, 0.705, 0.062, 0.035))],
    blocks: [
      ...mx([
        // haut : blé, grand arbre jaune, rochers, foin, rochers
        [0.327, 0.1, 0.05], [0.18, 0.165, 0.065], [0.385, 0.205, 0.035], [0.15, 0.31, 0.03], [0.25, 0.365, 0.03], [0.11, 0.355, 0.015],
        // bas : rochers, foin, rochers, grand arbre jaune, blé
        [0.255, 0.618, 0.03], [0.165, 0.66, 0.03], [0.1, 0.62, 0.015], [0.38, 0.775, 0.035], [0.175, 0.775, 0.065], [0.315, 0.87, 0.05],
      ]),
      // rochers au milieu, en haut et en bas
      [0.5, 0.06, 0.045], [0.5, 0.935, 0.045],
    ],
  }),
  duelMap({
    id: "d3-automne", fr: "Automne", en: "Autumn",
    bounds: [0.06, 0.05, 0.94, 0.95],
    pen: [0.07, 0.179, 0.433, 0.554], gate: [0.474, 0.516],
    // ruisseau du haut (gué de pierres au milieu, praticable) et son miroir en bas
    water: (() => {
      const top: Pt[] = [[0.06, 0.075], [0.2, 0.07], [0.28, 0.11], [0.34, 0.15], [0.41, 0.18], [0.455, 0.195], [0.455, 0.235], [0.4, 0.225], [0.32, 0.2], [0.25, 0.155], [0.19, 0.13], [0.06, 0.135]];
      return [top, polyX(top), polyY(top), polyX(polyY(top))];
    })(),
    blocks: mx(my([
      // arbre rouge, rochers, arbre jaune et ses rochers, caisses et citrouilles, tronc couché, caillou
      [0.17, 0.205, 0.045], [0.265, 0.25, 0.035], [0.39, 0.3, 0.045], [0.33, 0.335, 0.022], [0.15, 0.33, 0.03], [0.29, 0.37, 0.03], [0.225, 0.415, 0.012],
      // entre le ruisseau et la bordure : arbre jaune, arbre rouge, rochers
      [0.315, 0.085, 0.035], [0.405, 0.05, 0.045], [0.38, 0.125, 0.025],
    ])),
  }),
  duelMap({
    id: "d4-hiver", fr: "Hiver", en: "Winter",
    bounds: [0.06, 0.05, 0.94, 0.95],
    pen: [0.062, 0.187, 0.423, 0.565], gate: [0.477, 0.51],
    // étangs gelés en haut et en bas, au milieu
    water: [oval(0.5, 0.115, 0.12, 0.065), oval(0.5, 0.885, 0.12, 0.065)],
    blocks: mx(my([
      // sapins et rochers enneigés du haut, sapins du bord, rochers
      [0.22, 0.165, 0.03], [0.29, 0.145, 0.035], [0.28, 0.205, 0.035], [0.085, 0.255, 0.035], [0.13, 0.25, 0.03], [0.22, 0.355, 0.035],
    ])),
  }),
];

export const mapById = (id: string) =>
  MAPS.find((m) => m.id === id) ?? CONTEST_MAPS.find((m) => m.id === id) ?? DUEL_MAPS.find((m) => m.id === id) ?? null;
