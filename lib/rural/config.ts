/**
 * Rural Empire : configuration centralisée du jeu (valeurs de game design, à équilibrer
 * après une partie pilote). Tous les montants sont en euros.
 *
 * Version simplifiée : 4 jauges, 3 territoires (montagne, campagne, bord de mer) avec leurs
 * avantages, inconvénients et bâtiments exclusifs, 12 types d'habitants.
 */

/** Jauges d'une commune, sur 100. */
export type Ind = "Q" | "E" | "N" | "T";
export const INDICATORS: Ind[] = ["Q", "E", "N", "T"];
export const IND_INFO: Record<Ind, { name: string; emoji: string }> = {
  Q: { name: "Bien-être", emoji: "😊" },
  E: { name: "Emplois", emoji: "💼" },
  N: { name: "Nature", emoji: "🌿" },
  T: { name: "Tourisme", emoji: "🧳" },
};

const k = 1000;

/* ------------------------------ territoires ------------------------------ */

export type Territory = "montagne" | "campagne" | "plage";
export const TERRITORY_IDS: Territory[] = ["campagne", "montagne", "plage"];
export const TERRITORIES: Record<Territory, {
  name: string;
  emoji: string;
  /** avantage et inconvénient, en une phrase chacun */
  plus: string;
  minus: string;
  /** jauges de départ */
  start: Record<Ind, number>;
  /** revenu de base versé chaque année */
  baseIncome: number;
  /** places d'habitants au départ (100 habitants au départ) */
  capacity: number;
}> = {
  campagne: {
    name: "Campagne", emoji: "🌾",
    plus: "Des terres agricoles : beaucoup d'emplois et de la place pour loger (130 places).",
    minus: "Peu de touristes au départ.",
    start: { Q: 35, E: 40, N: 35, T: 15 }, baseIncome: 5 * k, capacity: 130,
  },
  montagne: {
    name: "Montagne", emoji: "⛰️",
    plus: "Des paysages magnifiques : nature et tourisme forts au départ.",
    minus: "L'hiver coûte cher : 3 000 € de revenu par an au lieu de 5 000 €, et peu d'emplois.",
    start: { Q: 30, E: 20, N: 45, T: 40 }, baseIncome: 3 * k, capacity: 120,
  },
  plage: {
    name: "Bord de mer", emoji: "🏖️",
    plus: "Les vacanciers adorent la mer : tourisme très fort et 6 000 € de revenu par an.",
    minus: "Une nature fragile et peu de terrain pour loger (110 places).",
    start: { Q: 30, E: 30, N: 20, T: 50 }, baseIncome: 6 * k, capacity: 110,
  },
};

/* ------------------------------ bâtiments ------------------------------ */

export type BuildingId =
  // communs à tous les territoires
  | "ferme" | "gite" | "boulangerie" | "veto" | "parc" | "coworking" | "ecole" | "toilettage"
  | "eolienne" | "logements" | "sante" | "transport" | "fibre" | "marche" | "sentier"
  // montagne
  | "ski" | "refuge" | "fromagerie" | "barrage"
  // campagne
  | "cooperative" | "methaniseur" | "pedagogique" | "equestre"
  // bord de mer
  | "port" | "camping" | "nautique" | "dunes";

export type Building = {
  name: string;
  emoji: string;
  /** coût de construction */
  cost: number;
  /** revenu versé chaque année */
  income: number;
  /** effets sur les jauges, ajoutés une fois à la construction */
  effects: Partial<Record<Ind, number>>;
  /** un seul par commune */
  unique?: boolean;
  /** places d'habitants supplémentaires */
  capacity?: number;
  /** bâtiment réservé à un territoire */
  land?: Territory;
  /** courte explication (atout rural illustré) */
  hint: string;
  /** illustration disponible dans /public/games/rural/batiments */
  art?: boolean;
};

export const BUILDINGS: Record<BuildingId, Building> = {
  ferme: { name: "Ferme", emoji: "🐄", cost: 15 * k, income: 4 * k, effects: { E: 8, N: -2 }, hint: "Des emplois et des produits locaux, mais un peu de pollution.", art: true },
  gite: { name: "Gîte rural", emoji: "🏡", cost: 20 * k, income: 4 * k, effects: { T: 10, E: 2 }, hint: "Accueillir des touristes.", art: true },
  boulangerie: { name: "Boulangerie", emoji: "🥖", cost: 10 * k, income: 2 * k, effects: { Q: 6, E: 3 }, hint: "Un commerce qui fait vivre le village.", art: true },
  veto: { name: "Vétérinaire", emoji: "🐾", cost: 20 * k, income: 3 * k, effects: { Q: 4, E: 5 }, hint: "Soigner les animaux des éleveurs et des habitants.", art: true },
  parc: { name: "Parc naturel", emoji: "🌳", cost: 10 * k, income: 0, effects: { N: 12, Q: 4, T: 3 }, hint: "Protéger la nature.", art: true },
  coworking: { name: "Coworking", emoji: "💻", cost: 20 * k, income: 3 * k, effects: { E: 8 }, hint: "Des bureaux pour travailler à distance.", art: true },
  ecole: { name: "École", emoji: "🏫", cost: 30 * k, income: 0, effects: { Q: 12 }, unique: true, hint: "Indispensable pour attirer les familles.", art: true },
  toilettage: { name: "Salon de toilettage", emoji: "✂️", cost: 10 * k, income: 2 * k, effects: { E: 5, Q: 2 }, hint: "Un petit artisan local.", art: true },
  eolienne: { name: "Éolienne", emoji: "🌬️", cost: 25 * k, income: 5 * k, effects: { E: 3, N: 4 }, hint: "De l'énergie propre produite sur place.", art: true },
  logements: { name: "Logements", emoji: "🏘️", cost: 15 * k, income: 1 * k, effects: { Q: 2 }, capacity: 20, hint: "20 places de plus pour de nouveaux habitants.", art: true },
  sante: { name: "Maison de santé", emoji: "⚕️", cost: 30 * k, income: 0, effects: { Q: 15 }, unique: true, hint: "Des médecins au village.", art: true },
  transport: { name: "Bus", emoji: "🚌", cost: 20 * k, income: 0, effects: { Q: 8, N: 2 }, unique: true, hint: "Se déplacer sans voiture.", art: true },
  fibre: { name: "Fibre internet", emoji: "📶", cost: 15 * k, income: 0, effects: { E: 6, Q: 3 }, unique: true, hint: "Internet rapide pour travailler et étudier.", art: true },
  marche: { name: "Marché local", emoji: "🧺", cost: 12 * k, income: 2 * k, effects: { E: 4, Q: 5 }, hint: "Vendre les produits du coin.", art: true },
  sentier: { name: "Sentier de randonnée", emoji: "🥾", cost: 8 * k, income: 1 * k, effects: { T: 6, N: 3 }, hint: "Faire découvrir les paysages.", art: true },

  ski: { name: "Station de ski", emoji: "🎿", cost: 35 * k, income: 7 * k, effects: { T: 15, E: 6, N: -6 }, unique: true, land: "montagne", hint: "Beaucoup de touristes l'hiver, mais elle abîme la montagne." },
  refuge: { name: "Refuge", emoji: "🛖", cost: 15 * k, income: 3 * k, effects: { T: 8, N: 2 }, land: "montagne", hint: "Un abri pour les randonneurs." },
  fromagerie: { name: "Fromagerie d'alpage", emoji: "🧀", cost: 18 * k, income: 4 * k, effects: { E: 7, T: 3 }, land: "montagne", hint: "Le fromage des troupeaux de montagne." },
  barrage: { name: "Petit barrage", emoji: "💧", cost: 30 * k, income: 6 * k, effects: { E: 4, N: 3 }, unique: true, land: "montagne", hint: "De l'électricité grâce à l'eau des torrents." },

  cooperative: { name: "Coopérative agricole", emoji: "🚜", cost: 20 * k, income: 5 * k, effects: { E: 10 }, unique: true, land: "campagne", hint: "Les agriculteurs s'unissent pour vendre et partager les machines." },
  methaniseur: { name: "Méthaniseur", emoji: "♻️", cost: 25 * k, income: 5 * k, effects: { E: 3, N: 5 }, land: "campagne", hint: "Du gaz fabriqué avec les déchets des fermes." },
  pedagogique: { name: "Ferme pédagogique", emoji: "🐑", cost: 15 * k, income: 2 * k, effects: { T: 6, Q: 4 }, land: "campagne", hint: "Les écoles viennent découvrir les animaux." },
  equestre: { name: "Centre équestre", emoji: "🐎", cost: 18 * k, income: 3 * k, effects: { T: 7, Q: 3 }, land: "campagne", hint: "Balades à cheval pour habitants et touristes." },

  port: { name: "Port de pêche", emoji: "⚓", cost: 30 * k, income: 6 * k, effects: { E: 10 }, unique: true, land: "plage", hint: "Des emplois grâce à la pêche." },
  camping: { name: "Camping", emoji: "⛺", cost: 15 * k, income: 4 * k, effects: { T: 10, N: -3 }, land: "plage", hint: "Beaucoup de vacanciers, mais du monde sur la côte." },
  nautique: { name: "Centre nautique", emoji: "🏄", cost: 20 * k, income: 3 * k, effects: { T: 8, Q: 4 }, land: "plage", hint: "Surf, voile et kayak." },
  dunes: { name: "Protection des dunes", emoji: "🏝️", cost: 12 * k, income: 0, effects: { N: 10 }, land: "plage", hint: "Les dunes protègent la côte des tempêtes." },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];
/** Bâtiments qu'une commune de ce territoire peut construire. */
export const buildingsFor = (land: Territory) => BUILDING_IDS.filter((b) => !BUILDINGS[b].land || BUILDINGS[b].land === land);

/* ------------------------------ événements ------------------------------ */

export type EventId =
  | "exode" | "fibre" | "tourisme" | "commerce" | "secheresse" | "producteurs"
  | "mobilite" | "patrimoine" | "transition" | "soins" | "tempete" | "neige";

export const EVENTS: Record<EventId, { name: string; emoji: string; text: string; art?: boolean }> = {
  exode: { name: "Des citadins arrivent", emoji: "🚚", text: "+15 habitants dans chaque commune, s'il reste des places.", art: true },
  fibre: { name: "Internet partout", emoji: "📶", text: "Communes avec la fibre : Emplois +6.", art: true },
  tourisme: { name: "Belle saison", emoji: "☀️", text: "+4 000 € par gîte, refuge, camping, centre nautique ou centre équestre.", art: true },
  commerce: { name: "Commerces en danger", emoji: "🏚️", text: "Sans boulangerie ni marché : Bien-être −8.", art: true },
  secheresse: { name: "Sécheresse", emoji: "🌵", text: "Les fermes et la coopérative rapportent moitié moins cette année.", art: true },
  producteurs: { name: "Fête des produits locaux", emoji: "🍎", text: "+3 000 € par ferme, coopérative ou fromagerie.", art: true },
  mobilite: { name: "Plus d'essence", emoji: "🚗", text: "Sans bus : Bien-être −5.", art: true },
  patrimoine: { name: "Journée de la nature", emoji: "🏰", text: "Avec un parc ou un sentier : Tourisme +6.", art: true },
  transition: { name: "Aide pour l'énergie verte", emoji: "♻️", text: "+5 000 € avec une éolienne, un barrage ou un méthaniseur.", art: true },
  soins: { name: "Épidémie de grippe", emoji: "🩺", text: "Sans maison de santé : Bien-être −6.", art: true },
  tempete: { name: "Tempête sur la côte", emoji: "🌊", text: "Bord de mer sans protection des dunes : Nature −8 et −5 000 €." },
  neige: { name: "Hiver sans neige", emoji: "🫠", text: "La station de ski ne rapporte rien. En montagne sans refuge ni sentier : Tourisme −6." },
};
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];

/* ------------------------------ habitants ------------------------------ */

export type ProfileId =
  | "famille" | "teletravail" | "artisan" | "retraites" | "agriculteur" | "moniteur"
  | "pecheur" | "saisonniers" | "etudiants" | "medecin" | "artiste" | "commercant";

/** `needs` : chaque groupe doit être présent (un des bâtiments du groupe suffit). */
export const PROFILES: Record<ProfileId, { name: string; emoji: string; people: number; needs: BuildingId[][]; art?: boolean }> = {
  famille: { name: "Une famille", emoji: "👨‍👩‍👧‍👦", people: 4, needs: [["ecole"]], art: true },
  teletravail: { name: "Une télétravailleuse", emoji: "🧑‍💻", people: 1, needs: [["fibre"], ["coworking"]], art: true },
  artisan: { name: "Des artisans", emoji: "🐕", people: 2, needs: [["veto", "toilettage"]], art: true },
  retraites: { name: "Un couple de retraités", emoji: "👵👴", people: 2, needs: [["sante"], ["boulangerie", "marche"]], art: true },
  agriculteur: { name: "Une jeune agricultrice", emoji: "👩‍🌾", people: 2, needs: [["ferme", "cooperative"], ["marche"]] },
  moniteur: { name: "Un moniteur de ski", emoji: "⛷️", people: 1, needs: [["ski"]] },
  pecheur: { name: "Une famille de pêcheurs", emoji: "🎣", people: 3, needs: [["port"]] },
  saisonniers: { name: "Des saisonniers", emoji: "🏄", people: 3, needs: [["camping", "nautique", "gite"]] },
  etudiants: { name: "Des étudiants", emoji: "🎒", people: 2, needs: [["transport"], ["fibre"]] },
  medecin: { name: "Une médecin et son fils", emoji: "🩺", people: 2, needs: [["sante"], ["ecole"]] },
  artiste: { name: "Un artiste", emoji: "🎨", people: 1, needs: [["parc", "sentier"]] },
  commercant: { name: "Des commerçants", emoji: "🛍️", people: 2, needs: [["boulangerie", "marche"], ["transport", "logements"]] },
};
export const PROFILE_IDS = Object.keys(PROFILES) as ProfileId[];
/** Nombre de profils qui cherchent une commune chaque année. */
export const PROFILES_PER_YEAR = 2;

/** « École + (Boulangerie ou Marché) » */
export const needsText = (needs: BuildingId[][]) =>
  needs.map((g) => (g.length > 1 ? `(${g.map((b) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}`).join(" ou ")})` : `${BUILDINGS[g[0]].emoji} ${BUILDINGS[g[0]].name}`)).join(" + ");

/* ------------------------------ règles ------------------------------ */

export const RULES = {
  startBudget: 100 * k,
  startPopulation: 100,
  slots: 12,
  maxPurchases: 2,
  /** score : moyenne des 4 jauges + 1 point tous les `perPoint` nouveaux habitants */
  newcomersPerPoint: 5,
};

export type Durations = { event: number; discussion: number; vote: number; build: number; summary: number };
/** Durée des phases, en secondes. */
export const DEFAULT_DURATIONS: Durations = { event: 25, discussion: 90, vote: 40, build: 20, summary: 30 };
export const DEFAULT_ROUNDS = 10;
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 6;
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
];
