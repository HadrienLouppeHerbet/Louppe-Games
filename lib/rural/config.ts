/**
 * Rural Empire V2 : TOUS les paramètres de jeu sont ici (valeurs fictives, à équilibrer après une partie pilote).
 *
 *  - 5 indicateurs entiers (0 à 20) : mobilité, santé, tourisme, technologie, qualité de vie ;
 *  - 3 territoires (campagne, montagne, littoral), chacun avec sa carte 7 × 7 de parcelles typées ;
 *  - des bâtiments communs et exclusifs, sur 1 ou 2 parcelles, avec leurs terrains autorisés
 *    et 1 à 3 règles de voisinage (parcelles directement voisines) ;
 *  - des événements communs ou propres à un territoire ;
 *  - des profils d'habitants avec des conditions simples ;
 *  - le calcul du score.
 * Tous les montants sont en euros.
 */

const k = 1000;

/* ------------------------------ indicateurs ------------------------------ */

export type Ind = "mob" | "san" | "tou" | "tec" | "vie";
export const INDICATORS: Ind[] = ["mob", "san", "tou", "tec", "vie"];
export const IND_INFO: Record<Ind, { name: string; emoji: string; hint: string }> = {
  mob: { name: "Mobilité", emoji: "🚌", hint: "Se déplacer : transports, routes, accès." },
  san: { name: "Santé", emoji: "🩺", hint: "Se soigner près de chez soi." },
  tou: { name: "Tourisme", emoji: "📸", hint: "Attirer des visiteurs." },
  tec: { name: "Technologie", emoji: "📶", hint: "Internet, numérique, modernisation." },
  vie: { name: "Qualité de vie", emoji: "😊", hint: "Confort des habitants, peu de nuisances." },
};
/** valeur maximale d'un indicateur */
export const IND_MAX = 20;

/** Ressources principales (affichage) */
/* ------------------------------ terrains ------------------------------ */

export type Terrain = "constructible" | "agricole" | "foret" | "riviere" | "pente" | "rocher" | "plage" | "mer" | "protege";
export const TERRAINS: Record<Terrain, { name: string; emoji: string; color: string; side: string; hint: string }> = {
  constructible: { name: "Prairie (à bâtir)", emoji: "🟫", color: "#cdbb8a", side: "#9c8a5c", hint: "On peut y construire presque tout." },
  agricole: { name: "Champ", emoji: "🌾", color: "#d9c35a", side: "#a8902e", hint: "Champs et prés : fermes, élevage, éoliennes…" },
  foret: { name: "Forêt", emoji: "🌲", color: "#4f8a45", side: "#335f2d", hint: "On ne construit pas en forêt, mais la nature toute proche plaît." },
  riviere: { name: "Lac", emoji: "💧", color: "#5aa9dc", side: "#3a7aa8", hint: "On ne construit pas dans l'eau. Attention aux crues à côté." },
  pente: { name: "Neige", emoji: "❄️", color: "#e3edf2", side: "#aab8c0", hint: "Pente enneigée : station de ski, remontée, refuge…" },
  rocher: { name: "Relief", emoji: "🏔️", color: "#a39a8f", side: "#756d64", hint: "Montagne : on ne construit pas dessus. Risque d'éboulement à côté." },
  plage: { name: "Sable", emoji: "🏖️", color: "#f0dd9c", side: "#c9b26a", hint: "Activités de plage et de mer." },
  mer: { name: "Mer", emoji: "🌊", color: "#3f8fcf", side: "#2a6597", hint: "On ne construit pas en mer. Tempêtes sur les parcelles voisines." },
  protege: { name: "Espace naturel protégé", emoji: "🦋", color: "#7fbf7a", side: "#58904f", hint: "Protégé : seulement un sentier." },
};

/** Terrains « à risque » : une parcelle voisine est exposée (affiché en orange au placement). */
export const RISKS: Partial<Record<Terrain, string>> = {
  riviere: "zone inondable (crue)",
  mer: "exposé aux tempêtes",
  rocher: "risque d'éboulement",
};

/* ------------------------------ territoires ------------------------------ */

export type Territory = "campagne" | "montagne" | "littoral";
export const TERRITORY_IDS: Territory[] = ["campagne", "montagne", "littoral"];

/** Taille de la carte : GRID × GRID parcelles. */
export const GRID = 7;

/**
 * Cartes : 3 configurations par territoire (une ligne = une rangée y, de l'arrière vers l'avant ; x de gauche à droite).
 * À l'écran, x avance vers le bas à droite et y vers le bas à gauche. Lettres :
 * c terrain à bâtir · a agricole · f forêt · r rivière · m montagne (pente) · o rocher · p plage · e mer · n protégé
 *
 * Règles de cohérence (vérifiées par les tests) : une rivière est un seul cours d'eau sans fourche, qui sort de la carte
 * ou se jette dans la mer ; la mer ne touche que la plage, la mer ou une embouchure ; les rochers forment des massifs
 * (2 × 2), des crêtes (2 parcelles) ou des pics isolés ; d'une configuration à l'autre, le terrain à bâtir est à ±1 près.
 */
/**
 * Les neuf cartes illustrées de la V2 (3 par territoire), une image par carte : public/games/rural/cartes/<file>.webp.
 * Lettres : c prairie (à bâtir), a champ, m neige, p sable ; f forêt, o relief, r lac, e mer (on n'y construit pas).
 */
/**
 * `lift` : parcelles surélevées dans l'image (index de parcelle → hauteur en px, vers le haut). Elles comptent
 * comme les autres pour le voisinage ; seul l'affichage monte, et un bâtiment de 2 parcelles ne peut pas être à cheval sur deux hauteurs.
 */
export const MAPS: Record<Territory, { name: string; file: string; rows: string[]; lift?: Record<number, number> }[]> = {
  campagne: [
    { name: "Les Deux Bosquets", file: "campagne-01", rows: ["f f c c c c c", "f c c c a a c", "c c c a a a c", "c c c c a a c", "c a a c c c c", "c a a c c c f", "c c c c c f f"] },
    { name: "L’Îlot boisé", file: "campagne-02", rows: ["c c c c c c c", "c a a f c c c", "c a f f f c c", "c c f f f c c", "c c f f f c c", "c c c c a a c", "c c c c a a c"] },
    { name: "La Lisière du bocage", file: "campagne-03", rows: ["c c c c c c c", "f c c c c a a", "f f c c c a a", "f f c c c c c", "f c c c c a c", "f f c c a a c", "c c c c a a c"] },
  ],
  montagne: [
    { name: "La Corniche", file: "montagne-01", rows: ["o o c o o o o", "c c c m c c c", "c c c c r r c", "c c c c m m c", "f f c c c c c", "c c c c c c c", "c c c c c c c"] },
    { name: "Le Col des Alpages", file: "montagne-02", rows: ["c o o c c m c", "c o o c c c o", "c c c c c c o", "c c c c c o o", "c c c c c m c", "c c c c c c c", "c c c c c c c"] },
    { name: "La Vallée des Mélèzes", file: "montagne-03", rows: ["m c c o o o c", "m f c c c c c", "f f c c c c c", "f c c c c r m", "f c c c c r r", "c c c c m m c", "c c c c c c c"] },
  ],
  littoral: [
    // sommet (0,0) à 32 px, palier en L (1,0), (0,1), (1,1) à 20 px
    { name: "La Pointe sableuse", file: "littoral-01", rows: ["c c c c c c c", "c c c c c c c", "c c c c c c c", "c c c c c p p", "c c c c p p e", "c p p p p p e", "e e e e e e e"], lift: { 0: 32, 1: 20, 7: 20, 8: 20 } },
    { name: "L’Anse du Cap", file: "littoral-02", rows: ["c e e e e p c", "c p e p p o c", "c c p p p o c", "c c p p c c c", "c c c c c c c", "c c c c c c c", "c c c c c c c"] },
    { name: "La Lagune des Dunes", file: "littoral-03", rows: ["c c c c c c c", "c c p p c c c", "p p e p p c c", "e e e p c c c", "p e e p p c c", "p p p p c c c", "c c c c c c c"] },
  ],
};
/** Nombre de configurations de carte par territoire. */
export const MAP_VARIANTS = 3;
const LETTERS: Record<string, Terrain> = {
  c: "constructible", a: "agricole", f: "foret", r: "riviere", m: "pente", o: "rocher", p: "plage", e: "mer", n: "protege",
};
/** Carte d'un territoire : GRID × GRID terrains (index = y * GRID + x). */
export const mapOf = (land: Territory, variant = 0): Terrain[] =>
  MAPS[land][((variant % MAP_VARIANTS) + MAP_VARIANTS) % MAP_VARIANTS].rows.flatMap((row) => row.replace(/\s/g, "").toLowerCase().slice(0, GRID).split("").map((ch) => LETTERS[ch] ?? "constructible"));
/** Hauteurs d'affichage d'une carte (px, une valeur par parcelle, 0 pour le terrain ordinaire). */
export const liftOf = (land: Territory, variant = 0): number[] => {
  const lift = MAPS[land][((variant % MAP_VARIANTS) + MAP_VARIANTS) % MAP_VARIANTS].lift ?? {};
  return Array.from({ length: GRID * GRID }, (_, i) => lift[i] ?? 0);
};
export const mapName = (land: Territory, variant = 0) => MAPS[land][((variant % MAP_VARIANTS) + MAP_VARIANTS) % MAP_VARIANTS].name;

export const TERRITORIES: Record<Territory, {
  name: string;
  emoji: string;
  /** avantages et contraintes (affichés tels quels) */
  plus: string[];
  minus: string[];
  /** indicateurs de départ */
  start: Record<Ind, number>;
  /** revenu de base versé chaque année */
  baseIncome: number;
  /** places de logement au départ (100 habitants au départ) */
  capacity: number;
}> = {
  campagne: {
    name: "Campagne", emoji: "🌾",
    plus: ["Beaucoup de terrain à bâtir et de terres agricoles", "Élevage, circuits courts, tourisme vert"],
    minus: ["Services éloignés : peu de mobilité et de soins", "Risques de sécheresse et de crue"],
    start: { mob: 2, san: 2, tou: 3, tec: 3, vie: 6 }, baseIncome: 5 * k, capacity: 120,
  },
  montagne: {
    name: "Montagne", emoji: "⛰️",
    plus: ["Tourisme l'hiver et l'été, beaux paysages", "Sports et produits locaux"],
    minus: ["Le relief laisse peu de terrain à bâtir", "Accès difficile, activités qui dépendent de la neige"],
    start: { mob: 1, san: 2, tou: 5, tec: 2, vie: 5 }, baseIncome: 5 * k, capacity: 110,
  },
  littoral: {
    name: "Littoral", emoji: "🏖️",
    plus: ["Tourisme balnéaire, activités nautiques, pêche", "Les gens aiment vivre près de la mer"],
    minus: ["Tempêtes et submersion près de la mer", "Peu de terrain libre et espaces protégés"],
    start: { mob: 2, san: 3, tou: 5, tec: 3, vie: 4 }, baseIncome: 5 * k, capacity: 100,
  },
};

/* ------------------------------ bâtiments ------------------------------ */

export type BuildingId =
  // communs
  | "logements" | "ecole" | "boulangerie" | "sante" | "pharmacie" | "retraite" | "commerce" | "transport" | "gare"
  | "fibre" | "coworking" | "amphi" | "parc" | "sentier" | "usine" | "eolienne"
  // campagne
  | "exploitation" | "ferme" | "cooperative" | "marche" | "equestre" | "gite"
  // montagne
  | "ski" | "remontee" | "refuge" | "fromagerie" | "sports"
  // littoral
  | "port" | "voile" | "camping" | "poissons" | "nautique" | "surveillance"
  // formation et animaux (partout, 2 parcelles ; l'un de leurs événements tombe toujours la 1re année)
  | "mfr" | "toilettage" | "animalerie" | "elevage";

/** Ce qu'une règle de voisinage cherche sur les parcelles voisines : un bâtiment ou un terrain. */
export type Near = BuildingId | Terrain;

export type Neighbor = {
  /** il suffit qu'UNE parcelle voisine contienne l'un de ces bâtiments ou terrains */
  near: Near[];
  ind?: Partial<Record<Ind, number>>;
  /** revenu annuel en plus (ou en moins) */
  money?: number;
  /** explication courte, affichée telle quelle (« Près des logements ») */
  text: string;
};

export type Building = {
  name: string;
  emoji: string;
  cost: number;
  /** revenu versé chaque année */
  income: number;
  /** nombre de parcelles (1, ou 2 parcelles voisines) */
  size: 1 | 2;
  /** terrains autorisés (toutes les parcelles du bâtiment) */
  on: Terrain[];
  /** le bâtiment doit toucher l'un de ces terrains (ex. le port doit toucher la mer) */
  touch?: Terrain[];
  /** effets sur les indicateurs (1 ou 2), comptés une fois tant que le bâtiment existe */
  effects: Partial<Record<Ind, number>>;
  /** places de logement en plus */
  capacity?: number;
  /** règles de voisinage (2 ou 3 au maximum), chacune comptée une seule fois par bâtiment */
  neighbors?: Neighbor[];
  /** un seul par commune */
  unique?: boolean;
  /** réservé à un ou deux territoires (absent : partout) */
  land?: Territory[];
  /** année à partir de laquelle on peut l'acheter (découverte progressive) */
  from: number;
  /** courte explication */
  hint: string;
  /** illustration disponible dans /public/games/rural/batiments */
  art?: boolean;
};

const C: Terrain[] = ["constructible"];
const CA: Terrain[] = ["constructible", "agricole"];

export const BUILDINGS: Record<BuildingId, Building> = {
  /* ---------- communs ---------- */
  logements: {
    name: "Logements", emoji: "🏘️", cost: 15 * k, income: 1 * k, size: 1, on: C, effects: { vie: 1 }, capacity: 20, from: 1, art: true,
    neighbors: [{ near: ["parc", "foret", "protege"], ind: { vie: 1 }, text: "Près de la nature" }],
    hint: "20 places de plus pour accueillir des habitants.",
  },
  ecole: {
    name: "École", emoji: "🏫", cost: 25 * k, income: 0, size: 1, on: C, effects: { vie: 2 }, unique: true, from: 1, art: true,
    neighbors: [{ near: ["logements"], ind: { vie: 1 }, text: "Près des logements" }, { near: ["usine"], ind: { vie: -1 }, text: "Près de l'usine (bruit)" }],
    hint: "Indispensable pour attirer les familles.",
  },
  boulangerie: {
    name: "Boulangerie", emoji: "🥖", cost: 10 * k, income: 2 * k, size: 1, on: C, effects: { vie: 1 }, from: 1, art: true,
    neighbors: [{ near: ["logements"], money: 1 * k, text: "Près des logements : plus de clients" }],
    hint: "Le commerce qui fait vivre le village.",
  },
  sante: {
    name: "Maison de santé", emoji: "⚕️", cost: 30 * k, income: 0, size: 1, on: C, effects: { san: 3 }, unique: true, from: 2, art: true,
    neighbors: [{ near: ["retraite"], ind: { san: 1 }, text: "Près de la maison de retraite" }, { near: ["pharmacie"], ind: { san: 1 }, text: "Près de la pharmacie" }],
    hint: "Des médecins et des infirmiers au village.",
  },
  pharmacie: {
    name: "Pharmacie", emoji: "💊", cost: 12 * k, income: 1 * k, size: 1, on: C, effects: { san: 1 }, from: 1, art: true,
    neighbors: [{ near: ["logements", "retraite"], ind: { san: 1 }, text: "Près des habitants" }],
    hint: "Des médicaments sans faire 30 km.",
  },
  retraite: {
    name: "Maison de retraite", emoji: "👵", cost: 25 * k, income: 2 * k, size: 1, on: C, effects: { san: 1, vie: 1 }, capacity: 10, from: 2, art: true,
    neighbors: [{ near: ["parc", "foret"], ind: { vie: 1 }, text: "Près de la nature (calme)" }],
    hint: "10 places pour les personnes âgées du village.",
  },
  commerce: {
    name: "Supérette", emoji: "🛒", cost: 15 * k, income: 3 * k, size: 1, on: C, effects: { vie: 1 }, from: 2, art: true,
    neighbors: [{ near: ["logements"], ind: { vie: 1 }, text: "Près des logements" }, { near: ["gare", "transport"], money: 1 * k, text: "Près des transports : plus de clients" }],
    hint: "Faire ses courses sur place.",
  },
  transport: {
    name: "Ligne de bus", emoji: "🚌", cost: 15 * k, income: 0, size: 1, on: C, effects: { mob: 2 }, from: 1, art: true,
    neighbors: [{ near: ["ecole", "logements"], ind: { mob: 1 }, text: "Arrêt près des habitants" }],
    hint: "Se déplacer sans voiture.",
  },
  gare: {
    name: "Gare", emoji: "🚉", cost: 40 * k, income: 1 * k, size: 2, on: C, effects: { mob: 3, tou: 1 }, unique: true, from: 3, art: true,
    neighbors: [{ near: ["logements"], ind: { mob: 1 }, text: "Près des logements" }, { near: ["coworking"], ind: { tec: 1 }, text: "Près du coworking" }],
    hint: "Le train relie le village à la ville.",
  },
  fibre: {
    name: "Fibre optique", emoji: "📶", cost: 15 * k, income: 0, size: 1, on: CA, effects: { tec: 3 }, unique: true, from: 2, art: true,
    hint: "Internet très rapide pour tout le village.",
  },
  coworking: {
    name: "Coworking", emoji: "💻", cost: 20 * k, income: 3 * k, size: 1, on: C, effects: { tec: 2 }, from: 2, art: true,
    neighbors: [{ near: ["fibre"], ind: { tec: 1 }, text: "Près de la fibre" }, { near: ["boulangerie", "commerce"], ind: { vie: 1 }, text: "Près des commerces" }],
    hint: "Des bureaux pour travailler à distance.",
  },
  amphi: {
    name: "Amphithéâtre de concert", emoji: "🎵", cost: 30 * k, income: 4 * k, size: 2, on: ["constructible"], effects: { tou: 2, vie: 1 }, unique: true, from: 3, art: true,
    neighbors: [
      { near: ["retraite"], ind: { vie: -2 }, text: "Près de la maison de retraite (bruit)" },
      { near: ["logements"], ind: { vie: -1 }, text: "Près des logements (bruit)" },
      { near: ["foret", "protege"], ind: { tou: 1 }, text: "Concerts en pleine nature" },
    ],
    hint: "Des concerts qui attirent du monde… et du bruit.",
  },
  parc: {
    name: "Parc", emoji: "🌳", cost: 10 * k, income: 0, size: 1, on: ["constructible"], effects: { vie: 2 }, from: 1, art: true,
    hint: "Un espace vert pour se promener.",
  },
  sentier: {
    name: "Sentier de randonnée", emoji: "🥾", cost: 8 * k, income: 1 * k, size: 1, on: ["constructible", "agricole", "pente", "plage"], touch: ["foret", "rocher", "riviere", "mer", "pente"], effects: { tou: 1 }, from: 1, art: true,
    neighbors: [{ near: ["protege", "riviere", "mer"], ind: { tou: 1 }, text: "Beau paysage à côté" }],
    hint: "Faire découvrir les paysages, même dans les espaces protégés.",
  },
  usine: {
    name: "Petite usine", emoji: "🏭", cost: 25 * k, income: 6 * k, size: 1, on: C, effects: { tec: 1 }, from: 3, art: true,
    neighbors: [{ near: ["logements", "ecole", "retraite"], ind: { vie: -2 }, text: "Près des habitants (bruit, camions)" }, { near: ["gare"], money: 2 * k, text: "Près de la gare : transport des marchandises" }],
    hint: "Des emplois et de l'argent, mais des nuisances.",
  },
  eolienne: {
    name: "Éolienne", emoji: "🌬️", cost: 20 * k, income: 4 * k, size: 1, on: ["agricole", "pente", "constructible"], effects: { tec: 1 }, land: ["campagne", "littoral"], from: 2, art: true,
    neighbors: [{ near: ["logements", "retraite"], ind: { vie: -1 }, text: "Près des habitants (bruit)" }],
    hint: "De l'énergie propre qui rapporte, loin des maisons.",
  },

  /* ---------- campagne ---------- */
  exploitation: {
    name: "Exploitation agricole", emoji: "🚜", cost: 20 * k, income: 6 * k, size: 2, on: ["agricole"], effects: {}, land: ["campagne"], from: 1, art: true,
    neighbors: [{ near: ["cooperative"], money: 2 * k, text: "Près de la coopérative" }, { near: ["logements"], ind: { vie: -1 }, text: "Près des logements (engins, odeurs)" }],
    hint: "Des cultures sur de grands champs : beaucoup de revenus.",
  },
  ferme: {
    name: "Ferme d'élevage", emoji: "🐄", cost: 15 * k, income: 4 * k, size: 1, on: ["agricole", "constructible"], effects: { tou: 1 }, land: ["campagne", "montagne"], from: 1, art: true,
    neighbors: [{ near: ["marche"], money: 2 * k, text: "Près du marché : vente directe" }, { near: ["logements"], ind: { vie: -1 }, text: "Près des logements (odeurs)" }],
    hint: "Vaches, chèvres et produits locaux.",
  },
  cooperative: {
    name: "Coopérative agricole", emoji: "🏚️", cost: 20 * k, income: 3 * k, size: 1, on: CA, effects: { tec: 1 }, unique: true, land: ["campagne"], from: 2, art: true,
    neighbors: [{ near: ["exploitation", "ferme"], money: 2 * k, text: "Près des fermes" }],
    hint: "Les agriculteurs partagent machines et ventes.",
  },
  marche: {
    name: "Marché de producteurs", emoji: "🧺", cost: 10 * k, income: 2 * k, size: 1, on: C, effects: { vie: 1, tou: 1 }, unique: true, land: ["campagne"], from: 1, art: true,
    neighbors: [{ near: ["logements"], ind: { vie: 1 }, text: "Près des logements" }],
    hint: "Acheter directement aux producteurs (circuit court).",
  },
  equestre: {
    name: "Centre équestre", emoji: "🐎", cost: 20 * k, income: 3 * k, size: 2, on: [...CA, "plage"], effects: { tou: 2 }, land: ["campagne", "littoral"], from: 2, art: true,
    neighbors: [{ near: ["foret"], ind: { tou: 1 }, text: "Balades en forêt" }],
    hint: "Balades à cheval pour habitants et touristes.",
  },
  gite: {
    name: "Gîte rural", emoji: "🏡", cost: 15 * k, income: 3 * k, size: 1, on: [...CA, "pente"], effects: { tou: 1 }, land: ["campagne", "montagne"], from: 1, art: true,
    neighbors: [{ near: ["riviere", "foret"], ind: { tou: 1 }, text: "Vue sur la nature" }, { near: ["usine", "exploitation"], ind: { tou: -1 }, text: "Près d'une activité bruyante" }],
    hint: "Accueillir des touristes à la ferme (tourisme vert).",
  },

  /* ---------- montagne ---------- */
  ski: {
    name: "Station de ski", emoji: "🎿", cost: 40 * k, income: 8 * k, size: 2, on: ["pente", "constructible"], touch: ["rocher"], effects: { tou: 3 }, unique: true, land: ["montagne"], from: 2, art: true,
    neighbors: [{ near: ["remontee"], ind: { tou: 1 }, text: "Avec une remontée mécanique" }, { near: ["protege"], ind: { vie: -1 }, text: "Abîme un espace protégé" }],
    hint: "Beaucoup de touristes l'hiver… s'il neige.",
  },
  remontee: {
    name: "Remontée mécanique", emoji: "🚡", cost: 25 * k, income: 2 * k, size: 1, on: ["pente", "constructible"], touch: ["rocher", "pente"], effects: { mob: 1, tou: 1 }, land: ["montagne"], from: 2, art: true,
    neighbors: [{ near: ["refuge"], ind: { tou: 1 }, text: "Monte jusqu'au refuge" }],
    hint: "Monter en haut des pistes et des sentiers.",
  },
  refuge: {
    name: "Refuge de montagne", emoji: "🛖", cost: 12 * k, income: 2 * k, size: 1, on: ["pente", "constructible"], touch: ["foret", "rocher", "pente"], effects: { tou: 1 }, land: ["montagne"], from: 1, art: true,
    neighbors: [{ near: ["sentier"], ind: { tou: 2 }, text: "Au bout d'un sentier" }],
    hint: "Un abri pour les randonneurs, l'été comme l'hiver.",
  },
  fromagerie: {
    name: "Fromagerie de montagne", emoji: "🧀", cost: 18 * k, income: 4 * k, size: 1, on: ["constructible", "agricole", "pente"], effects: { tou: 1 }, land: ["montagne"], from: 1, art: true,
    neighbors: [{ near: ["agricole"], money: 1 * k, text: "Près des alpages" }],
    hint: "Le fromage des troupeaux d'alpage.",
  },
  sports: {
    name: "Centre de sports de montagne", emoji: "🧗", cost: 22 * k, income: 3 * k, size: 1, on: ["constructible", "pente"], effects: { tou: 1, vie: 1 }, land: ["montagne"], from: 1, art: true,
    neighbors: [{ near: ["rocher"], ind: { tou: 1 }, text: "Escalade sur les rochers" }, { near: ["riviere"], ind: { tou: 1 }, text: "Rafting sur la rivière" }],
    hint: "Escalade, rafting, parapente : des activités toute l'année.",
  },

  /* ---------- littoral ---------- */
  port: {
    name: "Port de pêche", emoji: "⚓", cost: 35 * k, income: 7 * k, size: 2, on: ["plage", "constructible"], touch: ["mer"], effects: { mob: 1 }, unique: true, land: ["littoral"], from: 2, art: true,
    neighbors: [{ near: ["poissons"], money: 3 * k, text: "Près du marché aux poissons" }],
    hint: "Les bateaux de pêche : des emplois et des revenus.",
  },
  voile: {
    name: "École de voile", emoji: "⛵", cost: 15 * k, income: 2 * k, size: 1, on: ["plage"], effects: { tou: 1, vie: 1 }, land: ["littoral"], from: 1, art: true,
    neighbors: [{ near: ["surveillance"], ind: { tou: 1 }, text: "Plage surveillée" }],
    hint: "Apprendre la voile aux enfants et aux vacanciers.",
  },
  camping: {
    name: "Camping", emoji: "⛺", cost: 18 * k, income: 3 * k, size: 1, on: ["constructible", "agricole", "plage"], effects: { tou: 1 }, land: ["campagne", "littoral"], from: 1, art: true,
    neighbors: [{ near: ["plage"], ind: { tou: 1 }, text: "Près de la plage" }, { near: ["logements"], ind: { vie: -1 }, text: "Près des logements (bruit l'été)" }],
    hint: "Beaucoup de vacanciers l'été.",
  },
  poissons: {
    name: "Marché aux poissons", emoji: "🐟", cost: 10 * k, income: 2 * k, size: 1, on: ["constructible", "plage"], effects: { vie: 1 }, land: ["littoral"], from: 1, art: true,
    neighbors: [{ near: ["logements"], ind: { vie: 1 }, text: "Près des logements" }],
    hint: "La pêche du jour vendue sur place.",
  },
  nautique: {
    name: "Base nautique", emoji: "🏄", cost: 20 * k, income: 3 * k, size: 1, on: ["plage", "constructible", "pente"], touch: ["mer", "riviere"], effects: { tou: 2 }, land: ["montagne", "littoral"], from: 2, art: true,
    neighbors: [{ near: ["voile"], ind: { tou: 1 }, text: "Près de l'école de voile" }, { near: ["protege"], ind: { vie: -1 }, text: "Dérange un espace protégé" }],
    hint: "Kayak et paddle : au bord de la mer, ou d'un lac en montagne.",
  },
  surveillance: {
    name: "Poste de secours de plage", emoji: "🛟", cost: 12 * k, income: 0, size: 1, on: ["plage"], effects: { san: 1, vie: 1 }, unique: true, land: ["littoral"], from: 1, art: true,
    neighbors: [{ near: ["camping", "nautique"], ind: { tou: 1 }, text: "Près des activités de plage" }],
    hint: "Des sauveteurs pour surveiller la baignade et donner l'alerte.",
  },

  /* ---------- formation et animaux : partout, 2 parcelles, achetables dès la 1re année ----------
     Prix et revenus pensés pour la 1re année (100 k€, 2 achats) : l'événement de l'année (FIRST_YEAR_EVENTS)
     récompense la commune qui en construit un, et la Qualité de vie qu'ils donnent aide à accueillir les premiers habitants. */
  mfr: {
    name: "Maison familiale rurale (MFR)", emoji: "🎓", cost: 25 * k, income: 2 * k, size: 2, on: C, effects: { vie: 1, tec: 1 }, unique: true, from: 1, art: true,
    neighbors: [{ near: ["exploitation", "ferme", "elevage"], ind: { tec: 1 }, text: "Stages chez les agriculteurs et éleveurs" }, { near: ["logements"], ind: { vie: 1 }, text: "Les apprentis logent au village" }],
    hint: "Des jeunes formés en alternance, qui restent vivre au village.",
  },
  toilettage: {
    name: "Salon de toilettage", emoji: "✂️", cost: 15 * k, income: 3 * k, size: 2, on: C, effects: { vie: 1 }, from: 1, art: true,
    neighbors: [{ near: ["logements"], money: 1 * k, text: "Près des logements : plus de clients" }, { near: ["animalerie"], money: 1 * k, text: "À côté de l'animalerie : clients en commun" }],
    hint: "Bain, coupe et brushing pour les chiens et les chats du village.",
  },
  animalerie: {
    name: "Animalerie", emoji: "🐠", cost: 15 * k, income: 3 * k, size: 2, on: C, effects: { vie: 1 }, from: 1, art: true,
    neighbors: [{ near: ["elevage"], money: 2 * k, text: "Près de l'élevage : chiots vendus sur place" }, { near: ["logements"], ind: { vie: 1 }, text: "Près des familles" }],
    hint: "Nourriture, accessoires et conseils pour les animaux de compagnie.",
  },
  elevage: {
    name: "Élevage canin", emoji: "🐕", cost: 20 * k, income: 4 * k, size: 2, on: CA, effects: { san: 1 }, from: 1, art: true,
    neighbors: [{ near: ["logements"], ind: { vie: -1 }, text: "Près des logements (aboiements)" }, { near: ["foret", "parc"], ind: { san: 1 }, text: "Grandes promenades pour les chiens" }],
    hint: "Des chiots bien élevés, et des chiens d'assistance pour les personnes handicapées.",
  },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];
/** Bâtiments qu'une commune de ce territoire peut construire (toutes années confondues). */
export const buildingsFor = (land: Territory) => BUILDING_IDS.filter((b) => !BUILDINGS[b].land || BUILDINGS[b].land!.includes(land));
export const isBuilding = (x: string): x is BuildingId => x in BUILDINGS;
export const nearName = (n: Near) => (isBuilding(n) ? BUILDINGS[n].name : TERRAINS[n].name);

/* ------------------------------ événements ------------------------------ */

export type EventId =
  | "fibre" | "tourisme" | "commerce" | "soins" | "mobilite" | "exode" | "transition" | "producteurs" | "patrimoine"
  | "secheresse" | "crue" | "neige" | "eboulement" | "tempete" | "saturation"
  | "austerite" | "inflation" | "panne" | "canicule" | "pollution" | "europe" | "prime_ecole"
  | "portes_ouvertes" | "toilettage" | "adoption" | "chiens_guides";

/**
 * Effet d'un événement (appliqué à la fin de l'année, à l'installation des habitants).
 * Les indicateurs ne changent que POUR CETTE ANNÉE ; l'argent est gagné ou perdu pour de bon.
 */
export type EventDef = {
  name: string;
  emoji: string;
  /** conséquence en une phrase */
  text: string;
  /** événement propre à un territoire (les autres ne sont pas concernés) */
  land?: Territory;
  /** l'effet s'applique aux communes qui ONT l'un de ces bâtiments… */
  with?: BuildingId[];
  /** … ou à celles qui n'en ont AUCUN */
  without?: BuildingId[];
  ind?: Partial<Record<Ind, number>>;
  money?: number;
  /** argent par bâtiment de la liste `with` */
  moneyPer?: number;
  /** revenus de ces bâtiments multipliés cette année */
  income?: { b: BuildingId[]; factor: number };
  /** réparations : argent par bâtiment qui touche ce terrain */
  exposed?: { terrain: Terrain; money: number };
  /** prix de ces bâtiments multiplié cette année */
  discount?: { b: BuildingId[]; factor: number };
  /** prix de TOUS les bâtiments multiplié cette année */
  priceAll?: number;
  /** pas de dotation de l'État cette année */
  noGrant?: boolean;
  /** impôt : part du budget de la commune prélevée à la fin de l'année (0.2 = 20 %) */
  tax?: number;
  /** habitants en plus (s'il reste des places) */
  people?: number;
  art?: boolean;
};

export const EVENTS: Record<EventId, EventDef> = {
  fibre: { name: "La fibre arrive", emoji: "📶", text: "La fibre optique coûte moitié prix cette année.", discount: { b: ["fibre"], factor: 0.5 }, art: true },
  tourisme: { name: "Afflux de touristes", emoji: "☀️", text: "+3 000 € par gîte, refuge, camping, base nautique ou centre équestre.", with: ["gite", "refuge", "camping", "nautique", "equestre", "voile"], moneyPer: 3 * k, art: true },
  commerce: { name: "Un commerce ferme", emoji: "🏚️", text: "Sans boulangerie ni supérette : Qualité de vie −2 cette année.", without: ["boulangerie", "commerce"], ind: { vie: -2 }, art: true },
  soins: { name: "Le médecin part à la retraite", emoji: "🩺", text: "Sans maison de santé : Santé −2 cette année.", without: ["sante"], ind: { san: -2 }, art: true },
  mobilite: { name: "Le prix de l'essence explose", emoji: "⛽", text: "Sans bus ni gare : Mobilité −2 cette année.", without: ["transport", "gare"], ind: { mob: -2 }, art: true },
  exode: { name: "Des citadins arrivent", emoji: "🚚", text: "+6 habitants dans chaque commune qui a des logements libres.", people: 6, art: true },
  transition: { name: "Aide à l'énergie verte", emoji: "♻️", text: "Les éoliennes coûtent moitié prix cette année.", discount: { b: ["eolienne"], factor: 0.5 }, art: true },
  producteurs: { name: "Fête des produits locaux", emoji: "🍎", text: "+3 000 € par ferme, fromagerie ou marché.", with: ["ferme", "exploitation", "fromagerie", "marche", "poissons"], moneyPer: 3 * k, art: true },
  patrimoine: { name: "Journée de la nature", emoji: "🏰", text: "Avec un sentier ou un parc : Tourisme +2 cette année.", with: ["sentier", "parc"], ind: { tou: 2 }, art: true },
  secheresse: { name: "Sécheresse", emoji: "🌵", text: "Campagne : les fermes et exploitations rapportent moitié moins.", land: "campagne", income: { b: ["ferme", "exploitation"], factor: 0.5 }, art: true },
  crue: { name: "Crue de la rivière", emoji: "🌧️", text: "Campagne : −3 000 € de réparations par bâtiment au bord de la rivière.", land: "campagne", exposed: { terrain: "riviere", money: -3 * k }, art: true },
  neige: { name: "Hiver sans neige", emoji: "🫠", text: "Montagne : la station de ski ne rapporte rien cette année.", land: "montagne", income: { b: ["ski"], factor: 0 }, art: true },
  eboulement: { name: "Éboulement", emoji: "🪨", text: "Montagne : −3 000 € de réparations par bâtiment à côté des rochers.", land: "montagne", exposed: { terrain: "rocher", money: -3 * k }, art: true },
  tempete: { name: "Tempête et submersion", emoji: "🌊", text: "Littoral : −3 000 € de réparations par bâtiment au bord de la mer.", land: "littoral", exposed: { terrain: "mer", money: -3 * k }, art: true },
  saturation: { name: "Plages bondées", emoji: "🏝️", text: "Littoral, sans poste de secours : Santé −2 et Qualité de vie −1 cette année.", land: "littoral", without: ["surveillance"], ind: { san: -2, vie: -1 }, art: true },
  austerite: { name: "Macron supprime les aides de l'État", emoji: "🇫🇷", text: "Pas de dotation de l'État cette année, et un impôt de 20 % sur le budget de la commune.", noGrant: true, tax: 0.2, art: true },
  inflation: { name: "Inflation", emoji: "💸", text: "Tous les bâtiments coûtent 25 % plus cher cette année.", priceAll: 1.25, art: true },
  panne: { name: "Panne d'internet géante", emoji: "🔌", text: "Sans fibre optique : Technologie −3 cette année.", without: ["fibre"], ind: { tec: -3 }, art: true },
  canicule: { name: "Canicule", emoji: "🥵", text: "Sans maison de santé ni pharmacie : Santé −2 et Qualité de vie −1 cette année.", without: ["sante", "pharmacie"], ind: { san: -2, vie: -1 }, art: true },
  pollution: { name: "Scandale de pollution", emoji: "☣️", text: "Avec une usine : Qualité de vie −3 cette année et 5 000 € d'amende.", with: ["usine"], ind: { vie: -3 }, money: -5 * k, art: true },
  europe: { name: "Fonds européens pour le numérique", emoji: "🇪🇺", text: "+4 000 € par fibre optique, coworking ou amphithéâtre.", with: ["fibre", "coworking", "amphi"], moneyPer: 4 * k, art: true },
  prime_ecole: { name: "Le département aide les écoles", emoji: "🏫", text: "Avec une école : +10 000 €.", with: ["ecole"], money: 10 * k, art: true },
  portes_ouvertes: { name: "Portes ouvertes de la MFR", emoji: "🎓", text: "Avec une MFR : Qualité de vie +2 cette année.", with: ["mfr"], ind: { vie: 2 }, art: true },
  toilettage: { name: "Concours de toilettage", emoji: "🐩", text: "Avec un salon de toilettage : +10 000 €.", with: ["toilettage"], money: 10 * k, art: true },
  adoption: { name: "Journée de l'adoption", emoji: "🐶", text: "Avec une animalerie : Qualité de vie +1 cette année et +5 000 €.", with: ["animalerie"], ind: { vie: 1 }, money: 5 * k, art: true },
  chiens_guides: { name: "Formation de chiens guides d'aveugle", emoji: "🦮", text: "Avec un élevage canin : +10 000 €.", with: ["elevage"], money: 10 * k, art: true },
};
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];
/** L'un de ces événements tombe toujours la 1re année (il récompense un bâtiment qu'on peut acheter dès cette année-là). */
export const FIRST_YEAR_EVENTS: EventId[] = ["portes_ouvertes", "toilettage", "adoption", "chiens_guides"];

/* ------------------------------ habitants ------------------------------ */

export type ProfileId =
  // niveau 1 : premières années
  | "teletravail" | "commercant" | "agricultrice" | "pecheur" | "jeunes" | "apprenti" | "randonneurs"
  // niveau 2 : milieu de partie
  | "famille" | "retraites" | "guide" | "moniteur" | "saisonniers" | "etudiants" | "medecin" | "artiste" | "infirmiere"
  // niveau 3 : fin de partie, très exigeants
  | "startup" | "nombreuse" | "chef" | "seniors" | "ingenieurs" | "ecolos" | "specialiste" | "hoteliers";

/**
 * Conditions : indicateurs minimum, un bâtiment (l'un de la liste `needs`) et un autre (l'un de la liste `alsoNeeds`),
 * aucun des bâtiments `refuses`. Des logements libres sont toujours nécessaires.
 * `tier` : niveau d'exigence, qui décide des années où le profil se présente (voir `tiersFor`).
 */
export type Profile = {
  name: string; emoji: string; people: number; tier: 1 | 2 | 3;
  min: Partial<Record<Ind, number>>; needs?: BuildingId[]; alsoNeeds?: BuildingId[]; refuses?: BuildingId[]; art?: boolean;
};

export const PROFILES: Record<ProfileId, Profile> = {
  /* niveau 1 */
  teletravail: { name: "Une télétravailleuse", emoji: "🧑‍💻", people: 2, tier: 1, min: { tec: 5 }, art: true },
  commercant: { name: "Des commerçants", emoji: "🛍️", people: 3, tier: 1, min: { mob: 4, vie: 5 }, art: true },
  agricultrice: { name: "Une jeune agricultrice", emoji: "👩‍🌾", people: 3, tier: 1, min: { vie: 5 }, needs: ["exploitation", "ferme", "fromagerie", "cooperative"], art: true },
  pecheur: { name: "Une famille de pêcheurs", emoji: "🎣", people: 4, tier: 1, min: { vie: 4 }, needs: ["port", "poissons"], art: true },
  jeunes: { name: "Un jeune couple", emoji: "💑", people: 2, tier: 1, min: { vie: 6 }, art: true },
  apprenti: { name: "Un apprenti boulanger", emoji: "🥐", people: 1, tier: 1, min: {}, needs: ["boulangerie"], art: true },
  randonneurs: { name: "Un couple de randonneurs", emoji: "🥾", people: 2, tier: 1, min: { tou: 5 }, needs: ["sentier", "refuge"], art: true },
  /* niveau 2 */
  famille: { name: "Une famille", emoji: "👨‍👩‍👧‍👦", people: 4, tier: 2, min: { mob: 6, san: 5 }, needs: ["ecole"], art: true },
  retraites: { name: "Un couple de retraités", emoji: "👵👴", people: 2, tier: 2, min: { san: 7, vie: 8 }, refuses: ["usine"], art: true },
  guide: { name: "Une guide touristique", emoji: "🧭", people: 2, tier: 2, min: { tou: 9, mob: 4 }, art: true },
  moniteur: { name: "Un moniteur de sport", emoji: "⛷️", people: 2, tier: 2, min: { tou: 8 }, needs: ["ski", "sports", "nautique", "voile", "equestre"], art: true },
  saisonniers: { name: "Des saisonniers", emoji: "🧑‍🍳", people: 3, tier: 2, min: { tou: 10 }, art: true },
  etudiants: { name: "Des étudiants", emoji: "🎒", people: 2, tier: 2, min: { mob: 7, tec: 6 }, art: true },
  medecin: { name: "Une médecin et son fils", emoji: "👩‍⚕️", people: 2, tier: 2, min: { vie: 7, mob: 4 }, needs: ["sante"], art: true },
  artiste: { name: "Un artiste", emoji: "🎨", people: 1, tier: 2, min: { vie: 8, tou: 4 }, art: true },
  infirmiere: { name: "Une infirmière", emoji: "🧑‍⚕️", people: 2, tier: 2, min: { san: 6, vie: 6 }, needs: ["pharmacie", "sante"], art: true },
  /* niveau 3 */
  startup: { name: "Une start-up et ses salariés", emoji: "🚀", people: 5, tier: 3, min: { tec: 12, mob: 8 }, needs: ["coworking"], alsoNeeds: ["fibre"], art: true },
  nombreuse: { name: "Une famille nombreuse", emoji: "👪", people: 6, tier: 3, min: { san: 9, mob: 9, vie: 11 }, needs: ["ecole"], alsoNeeds: ["commerce", "boulangerie"], refuses: ["usine"], art: true },
  chef: { name: "Un chef cuisinier", emoji: "👨‍🍳", people: 3, tier: 3, min: { tou: 12, vie: 10 }, needs: ["marche", "fromagerie", "poissons", "ferme"], art: true },
  seniors: { name: "Des retraités exigeants", emoji: "🧓", people: 4, tier: 3, min: { san: 12, vie: 11 }, needs: ["retraite"], refuses: ["usine", "eolienne"], art: true },
  ingenieurs: { name: "Un couple d'ingénieurs", emoji: "👷", people: 2, tier: 3, min: { tec: 10, mob: 11 }, needs: ["gare"], art: true },
  ecolos: { name: "Une famille écolo", emoji: "🌱", people: 4, tier: 3, min: { vie: 12, tou: 7 }, needs: ["parc", "sentier"], refuses: ["usine"], art: true },
  specialiste: { name: "Une médecin spécialiste", emoji: "🩻", people: 3, tier: 3, min: { san: 13, mob: 8 }, needs: ["sante"], alsoNeeds: ["pharmacie"], art: true },
  hoteliers: { name: "Un couple d'hôteliers", emoji: "🏨", people: 3, tier: 3, min: { tou: 13, mob: 8 }, needs: ["gite", "refuge", "camping"], art: true },
};
export const PROFILE_IDS = Object.keys(PROFILES) as ProfileId[];
/** Nombre de profils présentés chaque année (chaque commune qui remplit les conditions accueille le sien). */
export const PROFILES_PER_YEAR = 3;
/** Habitants de plus en plus exigeants : niveaux présentés selon l'année (années 1-2, 3-5, puis 6 et plus). */
export const tiersFor = (round: number): (1 | 2 | 3)[] => (round <= 2 ? [1] : round <= 5 ? [2] : [3]);
/** Jusqu'à cette année incluse, chaque commune a au moins un habitant accessible (si l'argent suit) ; ensuite, plus d'aide. */
export const PROFILE_HELP_UNTIL = 3;

/* ------------------------------ règles et score ------------------------------ */

export const RULES = {
  startBudget: 100 * k,
  startPopulation: 100,
  /** bâtiments achetés au maximum par an */
  maxPurchases: 2,
  /** dotation de l'État versée à chaque commune à la fin de chaque année, un peu plus forte chaque année */
  grant: { first: 8 * k, step: 2 * k },
};

/** Dotation de l'État de l'année `round` (1re année : 8 k€, puis 2 k€ de plus chaque année). */
export const grantFor = (round: number) => RULES.grant.first + RULES.grant.step * Math.max(0, round - 1);

/** Score : la somme des indicateurs + 1 point tous les `perPeople` nouveaux habitants. L'argent ne compte pas. */
export const SCORE = { perIndicator: 1, perPeople: 2 };

/**
 * Difficulté des IA (plus c'est haut, plus elles se trompent) :
 *  - `noise` : hasard ajouté à la valeur de chaque achat (0 = toujours le meilleur choix) ;
 *  - `spotPool` : part des emplacements possibles, des meilleurs aux moins bons, parmi lesquels l'IA tire
 *    sa place au hasard (0 = toujours la meilleure place, 1 = n'importe quelle place) ;
 *  - `skipSecond` : probabilité de n'acheter qu'un bâtiment même quand elle pourrait en acheter plus.
 */
export const BOT = { noise: 4, spotPool: 0.5, skipSecond: 0.35 };

export const DEFAULT_ROUNDS = 8;
export const MIN_TEAMS = 2;
/** jusqu'à une commune par joueur (partie « chacun sa commune ») */
export const MAX_TEAMS = 30;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 30;

/** Communes : nom, couleur et symbole (la couleur est toujours doublée du nom et du symbole). */
export const COMMUNES: { name: string; color: string; symbol: string }[] = [
  { name: "Saint-Pré-des-Blés", color: "#e8a33d", symbol: "🌾" },
  { name: "Les Aulnes", color: "#3f8fd2", symbol: "💧" },
  { name: "Val-Pommier", color: "#d2513f", symbol: "🍎" },
  { name: "Bois-Joli", color: "#3f9e5a", symbol: "🌲" },
  { name: "La Ruche", color: "#9b6bd2", symbol: "🐝" },
  { name: "Mont-Tournesol", color: "#c9b52c", symbol: "🌻" },
  { name: "Roche-Cerise", color: "#c2185b", symbol: "🍒" },
  { name: "Pré-aux-Vaches", color: "#6d4c41", symbol: "🐄" },
  { name: "Les Moulins", color: "#00897b", symbol: "🌀" },
  { name: "Champ-Fleuri", color: "#ec407a", symbol: "🌷" },
  { name: "Haute-Bergerie", color: "#78909c", symbol: "🐑" },
  { name: "Les Châtaigniers", color: "#8d6e63", symbol: "🌰" },
  { name: "Val-d'Avoine", color: "#d4a017", symbol: "🌿" },
  { name: "Fontaine-Claire", color: "#29b6f6", symbol: "⛲" },
  { name: "Les Vergers", color: "#7cb342", symbol: "🍐" },
  { name: "Saint-Fromage", color: "#ffb300", symbol: "🧀" },
  { name: "Mare-aux-Canards", color: "#26a69a", symbol: "🦆" },
  { name: "Les Ruisseaux", color: "#1e88e5", symbol: "🐟" },
  { name: "Clos-du-Raisin", color: "#7b1fa2", symbol: "🍇" },
  { name: "Bourg-Lavande", color: "#9575cd", symbol: "💜" },
  { name: "Les Granges", color: "#a1887f", symbol: "🛖" },
  { name: "Colline-Verte", color: "#43a047", symbol: "⛰️" },
  { name: "Le Hameau", color: "#5c6bc0", symbol: "🏡" },
  { name: "Pont-Vieux", color: "#546e7a", symbol: "🌉" },
  { name: "Les Ormes", color: "#2e7d32", symbol: "🌳" },
  { name: "Champ-Doré", color: "#f9a825", symbol: "🌽" },
  { name: "Les Ruchers", color: "#ef6c00", symbol: "🍯" },
  { name: "Petit-Étang", color: "#0097a7", symbol: "🐸" },
  { name: "Bois-aux-Cerfs", color: "#795548", symbol: "🦌" },
  { name: "Les Potagers", color: "#e53935", symbol: "🥕" },
];

/* ------------------------------ phases et consignes ------------------------------ */

export type Phase = "lobby" | "event" | "profiles" | "proposals" | "discussion" | "vote" | "placement" | "settle" | "summary" | "end";
export const YEAR_PHASES = ["event", "profiles", "proposals", "discussion", "vote", "placement", "settle", "summary"] as const;
export type YearPhase = (typeof YEAR_PHASES)[number];
/** Étapes de l'année jouées : sans concertation quand chaque élève a sa propre commune (personne avec qui se concerter). */
export const phasesFor = (oneEach?: boolean): readonly YearPhase[] => (oneEach ? YEAR_PHASES.filter((p) => p !== "discussion") : YEAR_PHASES);

/** Chrono : durée de chaque phase au rythme « normal », en secondes (×1,5 en lent, ×0,6 en rapide). */
export const PHASE_SECONDS: Record<YearPhase, number> = {
  event: 40, profiles: 60, proposals: 120, discussion: 90, vote: 60, placement: 120, settle: 30, summary: 45,
};

/** Bandeau de chaque phase : nom, consigne courte, et explication de la première année (tutoriel). */
export const PHASE_INFO: Record<YearPhase, { name: string; emoji: string; todo: string; tuto: string }> = {
  event: {
    name: "Événement", emoji: "📰", todo: "Écoutez : il se passe quelque chose cette année.",
    tuto: "Chaque année commence par un événement. Certains touchent toutes les communes, d'autres seulement la campagne, la montagne ou le littoral. Ses effets arrivent à la fin de l'année : vous avez le temps de vous préparer !",
  },
  profiles: {
    name: "Habitants", emoji: "👥", todo: "Regardez qui veut venir habiter chez vous, et ce qu'il vous manque.",
    tuto: "Ces personnes cherchent une commune. ✅ = condition remplie, ❌ = pas encore. Si à la fin de l'année tout est ✅ (et qu'il reste des logements), elles s'installent chez vous : c'est ce qui rapporte le plus de points.",
  },
  proposals: {
    name: "Mon idée", emoji: "💡", todo: "Choisis seul 1 ou 2 bâtiments que tu voudrais acheter… ou propose d'économiser.",
    tuto: "Touche un bâtiment pour voir sa fiche, puis + pour le choisir : c'est enregistré tout de suite, pas besoin de valider. Tu peux aussi proposer de ne rien acheter cette année pour garder l'argent. Personne ne voit encore ton idée. Rien n'est acheté ni placé pour l'instant : tu peux changer d'avis jusqu'à la fin du temps.",
  },
  discussion: {
    name: "Concertation", emoji: "💬", todo: "Comparez vos idées en équipe. Vous pouvez encore changer la vôtre.",
    tuto: "Tu vois maintenant les idées de ton équipe : leur prix, leurs effets et les habitants qu'elles pourraient attirer. Discutez à voix haute et mettez-vous d'accord avant le vote.",
  },
  vote: {
    name: "Vote", emoji: "🗳️", todo: "Vote pour l'idée que ta commune va acheter.",
    tuto: "Touche une idée pour voter : c'est enregistré tout de suite, et tu peux changer jusqu'à la fin de l'étape. L'idée qui a le plus de voix est achetée (à égalité : la moins chère). Vous pouvez aussi voter « Ne rien acheter » pour économiser : l'argent sera disponible les années suivantes. Le jeu vérifie tout seul le budget et la place. Les bâtiments achetés vont dans la réserve : ils ne sont pas encore sur la carte.",
  },
  placement: {
    name: "Placement", emoji: "📍", todo: "L'architecte de l'année place les bâtiments ; les autres le conseillent.",
    tuto: "Cette année, un seul élève de la commune place les bâtiments : l'architecte. Chaque année, c'est quelqu'un d'autre. Il touche un bâtiment de la réserve, puis une parcelle. 🟩 vert = bonus de voisinage, ⬜ neutre, 🟧 orange = nuisance ou risque, 🟥 rouge = impossible. Toute l'équipe voit la carte en direct et peut le conseiller à voix haute. Quand c'est bon, il appuie sur « Valider le placement ».",
  },
  settle: {
    name: "Installation", emoji: "🏠", todo: "Voyons qui s'installe dans votre commune.",
    tuto: "Le jeu recalcule vos indicateurs avec les nouveaux bâtiments et l'événement de l'année, puis vérifie les conditions de chaque habitant.",
  },
  summary: {
    name: "Bilan", emoji: "📊", todo: "Le bilan de l'année : revenus, habitants, indicateurs.",
    tuto: "Les revenus de vos bâtiments sont versés automatiquement, avec une dotation de l'État un peu plus forte chaque année. Le score = la somme de vos 5 indicateurs + 1 point tous les 2 nouveaux habitants. L'argent ne compte pas dans le score : il sert à construire !",
  },
};
