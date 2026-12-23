/** Les Affreux : les 3 méchants, leurs lieux et leurs cartes (personnages, noms et dessins à nous). */
export type VillainId = "witch" | "baron" | "prof";
export const VILLAINS: VillainId[] = ["witch", "baron", "prof"];
type T = [string, string];

/** Actions d'un lieu : pièces, jouer une carte, embêter, chasser, jeter, déplacer. Les deux premières sont cachées par un gêneur. */
export type Slot = "c1" | "c2" | "c3" | "play" | "pest" | "fight" | "throw" | "move";
export const COVERED = 2;

export type CardType = "ally" | "goal" | "trick" | "hero" | "mess";
export type Card = { type: CardType; name: T; e: string; cost: number; str: number; n: number; /** lieu imposé */ spot?: number; text?: T };

const ally = (fr: string, en: string, e: string, cost: number, str: number, n: number): Card => ({ type: "ally", name: [fr, en], e, cost, str, n });
const goal = (fr: string, en: string, e: string, cost: number, spot: number, n = 2): Card => ({ type: "goal", name: [fr, en], e, cost, str: 0, n, spot });
const hero = (fr: string, en: string, e: string, str: number, n: number): Card => ({ type: "hero", name: [fr, en], e, cost: 0, str, n });

/** Cartes que chaque méchant a dans son paquet. */
const TRICKS: Record<string, Card> = {
  gold: { type: "trick", name: ["Trésor caché", "Hidden treasure"], e: "💰", cost: 0, str: 0, n: 3, text: ["Prends 3 pièces.", "Take 3 coins."] },
  idea: { type: "trick", name: ["Idée tordue", "Twisted idea"], e: "💡", cost: 1, str: 0, n: 3, text: ["Pioche 2 cartes.", "Draw 2 cards."] },
  broom: { type: "trick", name: ["Coup de balai", "Clean sweep"], e: "🧹", cost: 2, str: 0, n: 2, text: ["Chasse un gêneur de force 3 ou moins, où qu'il soit chez toi.", "Drive away a pest of strength 3 or less, anywhere in your domain."] },
};
/** Mauvais tours que chaque méchant a dans son paquet de gêneurs. */
const MESSES: Record<string, Card> = {
  tax: { type: "mess", name: ["Taxe surprise", "Surprise tax"], e: "🧾", cost: 0, str: 0, n: 1, text: ["Il perd 3 pièces.", "They lose 3 coins."] },
  panic: { type: "mess", name: ["Grosse panique", "Big panic"], e: "😱", cost: 0, str: 0, n: 1, text: ["Le sbire le plus fort d'un lieu s'enfuit.", "The strongest minion of a place runs away."] },
};

export type Villain = { name: T; e: string; aim: T; /** le but en 3 lignes */ steps: [T, T, T]; spots: { name: T; e: string; slots: [Slot, Slot, Slot, Slot] }[]; cards: Record<string, Card>; pests: Record<string, Card> };

export const DATA: Record<VillainId, Villain> = {
  witch: {
    name: ["Mère Vasouille", "Mother Muckle"], e: "🧙‍♀️",
    aim: ["Réunir les 4 ingrédients de sa potion", "Gather the 4 ingredients of her potion"],
    steps: [["Pose tes 4 ingrédients : les cartes jaunes.", "Place your 4 ingredients: the yellow cards."], ["Chasse tous les gêneurs de chez toi.", "Drive every pest out of your domain."], ["Si c'est encore vrai au début de ton tour : gagné !", "Still true when your turn starts? You win!"]],
    spots: [
      { name: ["Le chaudron", "The cauldron"], e: "🫕", slots: ["play", "fight", "c2", "throw"] },
      { name: ["Le marais", "The swamp"], e: "🐸", slots: ["play", "play", "c1", "pest"] },
      { name: ["La grotte", "The cave"], e: "🦇", slots: ["c3", "pest", "play", "move"] },
      { name: ["Le vieux cimetière", "The old graveyard"], e: "🪦", slots: ["play", "throw", "c2", "fight"] },
    ],
    cards: {
      onion: goal("Larmes d'oignon", "Onion tears", "🧅", 4, 0), slime: goal("Bave de crapaud", "Toad drool", "🐸", 4, 1),
      shroom: goal("Champignon qui pue", "Stinky mushroom", "🍄", 4, 2), sock: goal("Vieille chaussette", "Old sock", "🧦", 4, 3),
      toad: ally("Crapaud grognon", "Grumpy toad", "🐸", 1, 2, 4), bat: ally("Chauve-souris", "Bat", "🦇", 2, 3, 4), cat: ally("Chat de gouttière", "Alley cat", "🐈‍⬛", 2, 3, 3), ogre: ally("Ogre du marais", "Swamp ogre", "👹", 3, 5, 3),
      ...TRICKS,
    },
    pests: { scout: hero("Scout perdu", "Lost scout", "🧒", 2, 2), granny: hero("Mamie propre", "Tidy granny", "👵", 3, 2), knight: hero("Chevalier rouillé", "Rusty knight", "🛡️", 4, 1), fairy: hero("Fée du ménage", "Cleaning fairy", "🧚", 5, 1), ...MESSES },
  },
  baron: {
    name: ["Baron Croc", "Baron Fang"], e: "🐺",
    aim: ["Contrôler ses 4 lieux", "Control his 4 places"],
    steps: [["Pose des sbires (cartes bleues) dans tes 4 lieux.", "Place minions (blue cards) in your 4 places."], ["Il faut 3 de force 💪 dans chaque lieu, et aucun gêneur.", "You need 3 strength 💪 in each place, and no pest."], ["Si c'est encore vrai au début de ton tour : gagné !", "Still true when your turn starts? You win!"]],
    spots: [
      { name: ["Le château", "The castle"], e: "🏰", slots: ["play", "move", "c2", "fight"] },
      { name: ["Le village", "The village"], e: "🏘️", slots: ["c3", "throw", "play", "pest"] },
      { name: ["La forêt", "The forest"], e: "🌲", slots: ["play", "play", "c1", "fight"] },
      { name: ["Le moulin", "The mill"], e: "🌬️", slots: ["play", "pest", "c2", "throw"] },
    ],
    cards: {
      rat: ally("Rat espion", "Spy rat", "🐀", 1, 1, 3), crow: ally("Corbeau moqueur", "Mocking crow", "🐦‍⬛", 1, 1, 3), fox: ally("Renard filou", "Sly fox", "🦊", 2, 2, 4), badger: ally("Blaireau garde", "Guard badger", "🦡", 2, 2, 3),
      boar: ally("Sanglier têtu", "Stubborn boar", "🐗", 3, 3, 3), wolf: ally("Loup de meute", "Pack wolf", "🐺", 3, 3, 3), bear: ally("Ours cogneur", "Bruiser bear", "🐻", 4, 4, 2), bull: ally("Taureau furieux", "Raging bull", "🐂", 5, 5, 1),
      ...TRICKS,
    },
    pests: { pig: hero("Petit cochon", "Little pig", "🐷", 2, 2), red: hero("Fille au capuchon", "Hooded girl", "👧", 3, 2), shepherd: hero("Bergère", "Shepherdess", "🐑", 4, 1), hunter: hero("Garde-chasse", "Gamekeeper", "🏹", 4, 1), ...MESSES },
  },
  prof: {
    name: ["Professeur Boulon", "Professor Bolt"], e: "🧑‍🔬",
    aim: ["Construire et allumer son robot", "Build his robot and switch it on"],
    steps: [["Pose les 4 morceaux du robot : les cartes jaunes.", "Place the 4 robot parts: the yellow cards."], ["Garde 5 pièces.", "Keep 5 coins."], ["Va à la tour de l'orage, sans gêneur, et allume le robot : gagné !", "Go to the storm tower, with no pest there, and switch the robot on: you win!"]],
    spots: [
      { name: ["Le laboratoire", "The laboratory"], e: "🧪", slots: ["play", "throw", "c2", "play"] },
      { name: ["La tour de l'orage", "The storm tower"], e: "⚡", slots: ["c3", "pest", "play", "fight"] },
      { name: ["La décharge", "The scrapyard"], e: "🗑️", slots: ["play", "play", "c1", "throw"] },
      { name: ["Le garage", "The garage"], e: "🔧", slots: ["c2", "fight", "pest", "move"] },
    ],
    cards: {
      legs: goal("Jambes du robot", "Robot legs", "🦿", 4, 0), body: goal("Corps du robot", "Robot body", "🤖", 5, 0), arms: goal("Bras du robot", "Robot arms", "🦾", 4, 0), head: goal("Tête du robot", "Robot head", "🧠", 5, 0),
      drone: ally("Drone fouineur", "Nosy drone", "🛸", 1, 2, 4), toaster: ally("Grille-pain fou", "Mad toaster", "🍞", 2, 3, 4), vacuum: ally("Aspirateur glouton", "Greedy vacuum", "🧹", 2, 3, 3), clone: ally("Assistant cloné", "Cloned assistant", "🧟", 3, 5, 3),
      ...TRICKS,
    },
    pests: { kid: hero("Élève curieux", "Curious pupil", "🧒", 2, 2), neighbour: hero("Voisine en colère", "Angry neighbour", "😠", 3, 2), firefighter: hero("Pompier", "Firefighter", "🚒", 4, 1), inspector: hero("Inspectrice", "Inspector", "🕵️", 5, 1), ...MESSES },
  },
};
/** exemplaire « wolf.2 » → sorte « wolf » */
export const kind = (c: string) => c.split(".")[0];
export const cardOf = (v: VillainId, c: string): Card => DATA[v].cards[kind(c)] ?? DATA[v].pests[kind(c)];
export const copies = (set: Record<string, Card>) => Object.entries(set).flatMap(([k, c]) => Array.from({ length: c.n }, (_, i) => `${k}.${i}`));
