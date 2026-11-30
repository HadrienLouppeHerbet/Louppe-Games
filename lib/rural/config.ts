/**
 * Rural Empire : configuration centralisée du jeu (valeurs de game design fictives, à équilibrer
 * après une partie pilote). Tous les montants sont en euros.
 */

/** Indicateurs d'une commune, sur 100. */
export type Ind = "Q" | "E" | "N" | "S" | "A" | "T";
export const INDICATORS: Ind[] = ["Q", "E", "N", "S", "A", "T"];
export const IND_INFO: Record<Ind, { name: string; emoji: string }> = {
  Q: { name: "Qualité de vie", emoji: "😊" },
  E: { name: "Économie", emoji: "💼" },
  N: { name: "Environnement", emoji: "🌿" },
  S: { name: "Services", emoji: "🏥" },
  A: { name: "Accessibilité", emoji: "🚌" },
  T: { name: "Tourisme", emoji: "🧳" },
};

export type BuildingId =
  | "ferme" | "gite" | "boulangerie" | "veto" | "parc" | "coworking" | "ecole" | "toilettage"
  | "eolienne" | "logements" | "sante" | "transport" | "fibre" | "marche" | "sentier";

export type Building = {
  name: string;
  emoji: string;
  /** coût de construction */
  cost: number;
  /** revenu versé à chaque manche */
  income: number;
  /** effets permanents, ajoutés une fois à la construction */
  effects: Partial<Record<Ind, number>>;
  /** un seul par commune */
  unique?: boolean;
  /** places d'habitants supplémentaires */
  capacity?: number;
  /** courte explication pédagogique (atout rural illustré) */
  hint: string;
};

const k = 1000;
export const BUILDINGS: Record<BuildingId, Building> = {
  ferme: { name: "Ferme", emoji: "🐄", cost: 15 * k, income: 4 * k, effects: { E: 8, N: -2 }, hint: "Agriculture : emplois et production, mais pression sur l'environnement." },
  gite: { name: "Gîte rural", emoji: "🏡", cost: 20 * k, income: 4 * k, effects: { T: 12, E: 3 }, hint: "Tourisme vert : accueillir des visiteurs." },
  boulangerie: { name: "Boulangerie", emoji: "🥖", cost: 10 * k, income: 2 * k, effects: { Q: 6, E: 4 }, hint: "Commerce de proximité : garder la vie dans le bourg." },
  veto: { name: "Clinique vétérinaire", emoji: "🐾", cost: 25 * k, income: 3 * k, effects: { S: 10, E: 5 }, hint: "Service indispensable aux éleveurs et aux habitants." },
  parc: { name: "Parc naturel", emoji: "🌳", cost: 10 * k, income: 0, effects: { N: 12, Q: 5, T: 4 }, hint: "Protéger la biodiversité et le cadre de vie." },
  coworking: { name: "Coworking", emoji: "💻", cost: 20 * k, income: 3 * k, effects: { E: 8, A: 3 }, hint: "Télétravail : travailler à la campagne." },
  ecole: { name: "École", emoji: "🏫", cost: 30 * k, income: 0, effects: { S: 15, Q: 8 }, unique: true, hint: "Service essentiel pour attirer les familles." },
  toilettage: { name: "Salon de toilettage", emoji: "✂️", cost: 10 * k, income: 2 * k, effects: { E: 5, S: 3 }, hint: "Artisanat et petit commerce local." },
  eolienne: { name: "Éolienne", emoji: "🌬️", cost: 25 * k, income: 5 * k, effects: { E: 5, N: 5 }, hint: "Énergie renouvelable produite sur le territoire." },
  logements: { name: "Logements (20 places)", emoji: "🏘️", cost: 15 * k, income: 1 * k, effects: { Q: 4 }, capacity: 20, hint: "Foncier disponible : loger de nouveaux habitants." },
  sante: { name: "Maison de santé", emoji: "⚕️", cost: 30 * k, income: 0, effects: { S: 18, Q: 6 }, unique: true, hint: "Lutter contre les déserts médicaux." },
  transport: { name: "Transport collectif", emoji: "🚌", cost: 20 * k, income: 0, effects: { A: 15, Q: 4 }, unique: true, hint: "Réduire la dépendance à la voiture." },
  fibre: { name: "Fibre optique", emoji: "📶", cost: 15 * k, income: 0, effects: { A: 12, E: 4 }, unique: true, hint: "Couverture numérique : télétravail et services en ligne." },
  marche: { name: "Marché local", emoji: "🧺", cost: 12 * k, income: 2 * k, effects: { E: 5, Q: 5 }, hint: "Circuits courts : vendre les produits du territoire." },
  sentier: { name: "Sentier de randonnée", emoji: "🥾", cost: 8 * k, income: 1 * k, effects: { T: 8, N: 3 }, hint: "Valoriser les paysages et le patrimoine." },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

export type EventId =
  | "exode" | "fibre" | "tourisme" | "commerce" | "secheresse"
  | "producteurs" | "mobilite" | "patrimoine" | "transition" | "soins";

export const EVENTS: Record<EventId, { name: string; emoji: string; text: string }> = {
  exode: { name: "Exode urbain", emoji: "🚚", text: "Des citadins s'installent : +20 habitants dans chaque commune, dans la limite des places libres." },
  fibre: { name: "Arrivée de la fibre", emoji: "📶", text: "Accessibilité +8 pour les communes qui ont construit la fibre optique." },
  tourisme: { name: "Saison touristique", emoji: "☀️", text: "+5 000 € par gîte rural cette manche." },
  commerce: { name: "Commerce menacé", emoji: "🏚️", text: "Qualité de vie -10 pour les communes sans boulangerie ni marché local." },
  secheresse: { name: "Sécheresse", emoji: "🌵", text: "Le revenu des fermes est réduit de moitié cette manche." },
  producteurs: { name: "Marché de producteurs", emoji: "🍎", text: "+3 000 € par ferme cette manche." },
  mobilite: { name: "Mobilité difficile", emoji: "🚗", text: "Qualité de vie -5 pour les communes sans transport collectif." },
  patrimoine: { name: "Patrimoine valorisé", emoji: "🏰", text: "Tourisme +8 pour les communes avec un parc naturel ou un sentier." },
  transition: { name: "Aide à la transition", emoji: "♻️", text: "+5 000 € pour les communes avec une éolienne ou un parc naturel." },
  soins: { name: "Besoin de soins", emoji: "🩺", text: "Qualité de vie -5 pour les communes sans maison de santé." },
};
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];

export type ProfileId = "famille" | "teletravail" | "artisan" | "retraites";
export const PROFILES: Record<ProfileId, { name: string; emoji: string; people: number; text: string; ind: Ind }> = {
  famille: { name: "Une famille", emoji: "👨‍👩‍👧‍👦", people: 4, text: "École et qualité de vie ≥ 40", ind: "Q" },
  teletravail: { name: "Un télétravailleur", emoji: "🧑‍💻", people: 1, text: "Fibre et coworking, accessibilité ≥ 40", ind: "A" },
  artisan: { name: "Des artisans animaliers", emoji: "🐕", people: 2, text: "Salon de toilettage ou clinique vétérinaire, économie ≥ 40", ind: "E" },
  retraites: { name: "Un couple de retraités", emoji: "👵👴", people: 2, text: "Maison de santé et boulangerie ou marché, services ≥ 40", ind: "S" },
};
/** Cycle fixe des profils, répété jusqu'à la dernière manche. */
export const PROFILE_CYCLE: ProfileId[] = ["famille", "teletravail", "artisan", "retraites"];

/** Valeurs de départ et règles chiffrées. */
export const RULES = {
  startBudget: 100 * k,
  startPopulation: 100,
  startIndicator: 30,
  startCapacity: 120,
  baseIncome: 5 * k,
  slots: 12,
  maxPurchases: 2,
  /** score = somme des poids × composantes (sur 100) */
  weights: { Q: 0.25, E: 0.2, N: 0.2, SA: 0.15, D: 0.15, B: 0.05 },
};

export type Durations = { event: number; discussion: number; vote: number; build: number; summary: number };
/** Durée des phases, en secondes. */
export const DEFAULT_DURATIONS: Durations = { event: 15, discussion: 60, vote: 30, build: 15, summary: 15 };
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
