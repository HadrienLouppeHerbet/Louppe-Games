/** « Alerte au Val » : la carte, les métiers, les cartes et les niveaux. Univers et textes à nous. */
export type Txt = [string, string];
export type Kind = "feu" | "eau" | "plante" | "bete";
export const KINDS: Kind[] = ["feu", "eau", "plante", "bete"];

/** Un danger par quartier du Val ; `gear` : la carte qui sert à le combattre ; `plan` : la solution durable à trouver. */
export const DANGERS: Record<Kind, { e: string; color: string; name: Txt; gear: Txt; ge: string; plan: Txt }> = {
  feu: { e: "🔥", color: "#e2552d", name: ["Incendie", "Fire"], gear: ["Lance à eau", "Fire hose"], ge: "🧯", plan: ["Coupe-feu", "Firebreak"] },
  eau: { e: "🌊", color: "#2f86d6", name: ["Inondation", "Flood"], gear: ["Sacs de sable", "Sandbags"], ge: "🧱", plan: ["Digue", "Dyke"] },
  plante: { e: "🐛", color: "#7a9a1e", name: ["Maladie des cultures", "Crop disease"], gear: ["Coccinelles", "Ladybirds"], ge: "🐞", plan: ["Haies vivantes", "Living hedges"] },
  bete: { e: "🐄", color: "#a8652c", name: ["Troupeau échappé", "Runaway herd"], gear: ["Clôture", "Fencing"], ge: "🚧", plan: ["Grand enclos", "Big paddock"] },
};

/** Les lieux : position en % sur le dessin du plateau (public/alerte/val.webp). Le village (sans danger) est au centre. */
export const PLACES: Record<string, { kind: Kind | null; x: number; y: number; name: Txt }> = {
  village: { kind: null, x: 50, y: 47, name: ["Le Village", "The Village"] },
  belvedere: { kind: "feu", x: 26, y: 8, name: ["Belvédère", "Lookout"] },
  pinede: { kind: "feu", x: 41, y: 15, name: ["Pinède", "Pinewood"] },
  clairiere: { kind: "feu", x: 10, y: 39, name: ["Clairière", "Clearing"] },
  scierie: { kind: "feu", x: 13, y: 22, name: ["Scierie", "Sawmill"] },
  barrage: { kind: "eau", x: 70, y: 10, name: ["Barrage", "Dam"] },
  moulin: { kind: "eau", x: 89, y: 21, name: ["Moulin", "Mill"] },
  pont: { kind: "eau", x: 75, y: 28, name: ["Vieux Pont", "Old Bridge"] },
  berges: { kind: "eau", x: 91, y: 38, name: ["Berges", "Riverbank"] },
  vignes: { kind: "plante", x: 23, y: 65, name: ["Vignes", "Vineyard"] },
  verger: { kind: "plante", x: 10, y: 55, name: ["Verger", "Orchard"] },
  serres: { kind: "plante", x: 11, y: 74, name: ["Serres", "Greenhouses"] },
  ble: { kind: "plante", x: 24, y: 87, name: ["Champ de blé", "Wheat field"] },
  bergerie: { kind: "bete", x: 73, y: 69, name: ["Bergerie", "Sheepfold"] },
  etable: { kind: "bete", x: 90, y: 60, name: ["Étable", "Cowshed"] },
  alpage: { kind: "bete", x: 89, y: 78, name: ["Alpage", "Pasture"] },
  foire: { kind: "bete", x: 62, y: 86, name: ["Foire", "Livestock fair"] },
};
export const ROADS: [string, string][] = [
  ["belvedere", "pinede"], ["belvedere", "scierie"], ["scierie", "clairiere"], ["scierie", "village"], ["pinede", "village"], ["pinede", "barrage"], ["barrage", "moulin"], ["barrage", "pont"],
  ["moulin", "berges"], ["pont", "berges"], ["pont", "village"], ["clairiere", "verger"], ["berges", "etable"], ["verger", "vignes"], ["verger", "serres"], ["serres", "ble"],
  ["vignes", "ble"], ["vignes", "village"], ["bergerie", "village"], ["bergerie", "etable"], ["etable", "alpage"], ["alpage", "foire"], ["bergerie", "foire"], ["ble", "foire"],
];
export const NEAR: Record<string, string[]> = Object.fromEntries(Object.keys(PLACES).map((p) => [p, ROADS.flatMap(([a, b]) => (a === p ? [b] : b === p ? [a] : []))]));

export type JobId = "pompier" | "meca" | "agro" | "veto" | "macon" | "facteur";
export const JOB_IDS: JobId[] = ["pompier", "meca", "agro", "veto", "macon", "facteur"];
export const JOBS: Record<JobId, { e: string; color: string; name: string; job: Txt; power: Txt }> = {
  pompier: { e: "👩‍🚒", color: "#d9482b", name: "Samia", job: ["pompière", "firefighter"], power: ["Quand elle intervient, elle règle tout le danger du lieu d'un coup.", "When she steps in, she clears all the danger of the place at once."] },
  meca: { e: "👨‍🔧", color: "#e09a1f", name: "Basile", job: ["mécanicien", "mechanic"], power: ["Son premier pas de chaque tour est gratuit.", "His first step each turn is free."] },
  agro: { e: "👩‍🌾", color: "#6f9a2a", name: "Inès", job: ["agronome", "agronomist"], power: ["Il lui faut une carte de moins pour trouver une solution.", "She needs one card less to find a solution."] },
  veto: { e: "👨‍⚕️", color: "#2b9c93", name: "Tom", job: ["vétérinaire", "vet"], power: ["Aucun danger n'arrive là où il est, ni dans les lieux voisins.", "No danger appears where he stands, nor in the places next to him."] },
  macon: { e: "👷‍♀️", color: "#8a5bb5", name: "Rose", job: ["maçonne", "builder"], power: ["Elle construit un poste sans dépenser de carte.", "She builds a station without spending a card."] },
  facteur: { e: "📯", color: "#3b6fc9", name: "Malik", job: ["facteur", "postman"], power: ["Il donne une carte à n'importe qui, même de loin.", "He can give a card to anyone, even from afar."] },
};

export type BoostId = "helico" | "repit" | "renfort" | "colis" | "chantier";
export const BOOSTS: Record<BoostId, { e: string; name: Txt; text: Txt }> = {
  helico: { e: "🚁", name: ["Hélicoptère", "Helicopter"], text: ["Va où tu veux.", "Go anywhere."] },
  repit: { e: "🌤️", name: ["Accalmie", "Calm spell"], text: ["Pas d'alerte à la fin de ce tour.", "No alerts at the end of this turn."] },
  renfort: { e: "🚒", name: ["Renforts", "Backup"], text: ["Règle tout le danger d'un lieu, où que tu sois.", "Clear all the danger of a place, wherever you are."] },
  colis: { e: "🎁", name: ["Colis surprise", "Surprise parcel"], text: ["Pioche 2 cartes.", "Draw 2 cards."] },
  chantier: { e: "🏗️", name: ["Chantier éclair", "Quick build"], text: ["Construis un poste là où tu es.", "Build a station where you are."] },
};
export const BOOST_IDS = Object.keys(BOOSTS) as BoostId[];
export const GEAR_COPIES = 9;

export type LevelId = "calme" | "agitee" | "extreme";
export const LEVEL_IDS: LevelId[] = ["calme", "agitee", "extreme"];
/** `storms` : tempêtes dans la pioche ; `hearts` : débordements supportés ; `start` : dangers au départ ; `rate` : alertes par tour, après chaque tempête. */
export const LEVELS: Record<LevelId, { e: string; name: Txt; storms: number; hearts: number; start: number[]; rate: number[] }> = {
  calme: { e: "🌤️", name: ["Saison calme", "Calm season"], storms: 3, hearts: 8, start: [2, 2, 1, 1], rate: [1, 2, 2, 2] },
  agitee: { e: "🌦️", name: ["Saison agitée", "Rough season"], storms: 4, hearts: 7, start: [3, 2, 2, 1, 1], rate: [2, 2, 2, 3, 3] },
  extreme: { e: "⛈️", name: ["Saison extrême", "Extreme season"], storms: 5, hearts: 6, start: [3, 3, 2, 2, 1, 1], rate: [2, 2, 3, 3, 3, 4] },
};
