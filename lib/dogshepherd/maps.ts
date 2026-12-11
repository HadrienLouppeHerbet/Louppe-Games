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
  pen: {
    /** clôture : ligne brisée d'un poteau de l'entrée à l'autre, en faisant le tour de l'enclos */
    fence: Pt[];
  };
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

export const mapById = (id: string) => MAPS.find((m) => m.id === id) ?? null;
