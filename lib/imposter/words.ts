/**
 * Built-in vocabulary for "The Imposter".
 * word  : the secret word given to the players
 * decoy : a close word given to the imposter in "decoy" mode
 * category : shown to the imposter in "category" mode
 */
export type WordEntry = { word: string; decoy?: string; category?: string };

const raw: Record<string, [string, string][]> = {
  Animals: [
    ["dog", "wolf"], ["cat", "tiger"], ["horse", "donkey"], ["rabbit", "hamster"],
    ["shark", "dolphin"], ["eagle", "owl"], ["cow", "sheep"], ["snake", "lizard"],
    ["bee", "butterfly"], ["monkey", "gorilla"], ["penguin", "duck"], ["elephant", "rhino"],
  ],
  Food: [
    ["pizza", "burger"], ["apple", "pear"], ["chocolate", "candy"], ["bread", "cake"],
    ["cheese", "butter"], ["pasta", "rice"], ["strawberry", "cherry"], ["ice cream", "yogurt"],
    ["soup", "salad"], ["orange juice", "lemonade"], ["egg", "potato"], ["sandwich", "hot dog"],
  ],
  School: [
    ["teacher", "headmaster"], ["pencil", "pen"], ["homework", "exam"], ["library", "classroom"],
    ["backpack", "pencil case"], ["ruler", "eraser"], ["blackboard", "screen"], ["playground", "canteen"],
    ["timetable", "calendar"], ["notebook", "textbook"], ["calculator", "compass"], ["school bus", "taxi"],
    ["report card", "diploma"], ["glue", "scissors"], ["classmate", "best friend"],
  ],
  House: [
    ["kitchen", "bathroom"], ["bed", "sofa"], ["window", "door"], ["fridge", "oven"],
    ["garden", "balcony"], ["lamp", "candle"], ["stairs", "elevator"], ["mirror", "picture"],
  ],
  Clothes: [
    ["jeans", "shorts"], ["hat", "cap"], ["sneakers", "boots"], ["jacket", "coat"],
    ["scarf", "gloves"], ["dress", "skirt"], ["sunglasses", "glasses"], ["pyjamas", "tracksuit"],
  ],
  Sports: [
    ["football", "rugby"], ["tennis", "badminton"], ["swimming", "diving"], ["basketball", "volleyball"],
    ["skiing", "snowboarding"], ["boxing", "karate"], ["cycling", "running"], ["golf", "bowling"],
    ["handball", "dodgeball"], ["judo", "wrestling"], ["horse riding", "rodeo"], ["surfing", "sailing"],
    ["climbing", "hiking"], ["table tennis", "squash"], ["ice hockey", "figure skating"],
  ],
  Jobs: [
    ["doctor", "nurse"], ["firefighter", "police officer"], ["cook", "baker"], ["pilot", "astronaut"],
    ["farmer", "gardener"], ["singer", "actor"], ["dentist", "vet"], ["journalist", "writer"],
  ],
  Places: [
    ["beach", "swimming pool"], ["hospital", "pharmacy"], ["cinema", "theatre"], ["airport", "train station"],
    ["supermarket", "bakery"], ["museum", "castle"], ["zoo", "farm"], ["mountain", "forest"],
  ],
  Transport: [
    ["car", "taxi"], ["bike", "scooter"], ["plane", "helicopter"], ["train", "subway"],
    ["boat", "submarine"], ["bus", "truck"],
  ],
  "Nature & Weather": [
    ["rain", "snow"], ["sun", "moon"], ["river", "lake"], ["storm", "wind"],
    ["flower", "tree"], ["volcano", "island"],
  ],
  "Hobbies & Tech": [
    ["video game", "board game"], ["guitar", "piano"], ["smartphone", "computer"], ["painting", "photography"],
    ["reading", "writing"], ["dancing", "singing"], ["camping", "hiking"], ["television", "radio"],
  ],
  Movies: [
    ["Titanic", "Avatar"], ["Harry Potter", "The Hobbit"], ["Frozen", "Moana"], ["Spider-Man", "Batman"],
    ["Shrek", "Kung Fu Panda"], ["Star Wars", "Dune"], ["The Lion King", "The Jungle Book"], ["Toy Story", "Cars"],
    ["Jurassic Park", "King Kong"], ["Fast and Furious", "Mission Impossible"], ["Minions", "Ice Age"], ["Barbie", "Wonka"],
    ["Finding Nemo", "The Little Mermaid"], ["Iron Man", "Captain America"], ["James Bond", "Indiana Jones"],
  ],
  TikTok: [
    ["like", "share"], ["follower", "subscriber"], ["influencer", "youtuber"], ["filter", "emoji"],
    ["live", "story"], ["hashtag", "username"], ["trend", "meme"], ["dance challenge", "prank"],
    ["comment", "message"], ["selfie", "photo"], ["ring light", "camera"], ["sound", "song"],
    ["notification", "alarm"], ["scroll", "swipe"], ["viral", "famous"],
  ],
  "Car brands": [
    ["Renault", "Peugeot"], ["Citroen", "Dacia"], ["Ferrari", "Lamborghini"], ["Porsche", "Audi"],
    ["BMW", "Mercedes"], ["Volkswagen", "Opel"], ["Toyota", "Honda"], ["Fiat", "Alfa Romeo"],
    ["Ford", "Chevrolet"], ["Jeep", "Land Rover"], ["Mini", "Smart"], ["Kia", "Hyundai"],
    ["Tesla", "BYD"], ["Bugatti", "McLaren"], ["Suzuki", "Mazda"],
  ],
  "Clothing brands": [
    ["Nike", "Adidas"], ["Puma", "Reebok"], ["Lacoste", "Ralph Lauren"], ["Zara", "H&M"],
    ["Gucci", "Louis Vuitton"], ["Levi's", "Diesel"], ["The North Face", "Columbia"], ["Vans", "Converse"],
    ["Supreme", "Stussy"], ["Shein", "Primark"], ["Uniqlo", "Gap"], ["Jordan", "Under Armour"],
    ["Kappa", "Fila"], ["Dior", "Chanel"], ["Timberland", "Dr. Martens"],
  ],
  Dishes: [
    ["lasagna", "spaghetti bolognese"], ["sushi", "ramen"], ["tacos", "burrito"], ["couscous", "tajine"],
    ["paella", "risotto"], ["fish and chips", "fried chicken"], ["kebab", "wrap"], ["quiche", "omelette"],
    ["raclette", "fondue"], ["curry", "chili con carne"], ["steak and fries", "roast chicken"], ["ratatouille", "vegetable soup"],
    ["mashed potatoes", "french fries"], ["pancakes", "waffles"], ["nuggets", "fish sticks"],
  ],
};

/** Catégories proposées aux élèves qui créent leur salle (nom de la catégorie → libellés). */
export const STUDENT_CATEGORIES: { id: string; fr: string; en: string }[] = [
  { id: "Movies", fr: "🎬 Films", en: "🎬 Movies" },
  { id: "School", fr: "🏫 École", en: "🏫 School" },
  { id: "TikTok", fr: "📱 TikTok", en: "📱 TikTok" },
  { id: "Car brands", fr: "🚗 Marques de voiture", en: "🚗 Car brands" },
  { id: "Sports", fr: "⚽ Sport", en: "⚽ Sports" },
  { id: "Clothing brands", fr: "👕 Marques de vêtements", en: "👕 Clothing brands" },
  { id: "Dishes", fr: "🍝 Plats de cuisine", en: "🍝 Dishes" },
];

export const BUILTIN_WORDS: WordEntry[] = Object.entries(raw).flatMap(([category, pairs]) =>
  pairs.map(([word, decoy]) => ({ word, decoy, category })),
);

export const CATEGORIES = Object.keys(raw);

/**
 * Mots en français des salles créées par les élèves (ils jouent entre eux, sans le formateur) :
 * les mots anglais sont réservés aux salles du formateur. Clé : id de STUDENT_CATEGORIES.
 */
const rawFr: Record<string, [string, string][]> = {
  Movies: [
    ["Titanic", "Avatar"], ["Harry Potter", "Le Hobbit"], ["La Reine des neiges", "Vaiana"], ["Spider-Man", "Batman"],
    ["Shrek", "Kung Fu Panda"], ["Star Wars", "Dune"], ["Le Roi lion", "Le Livre de la jungle"], ["Toy Story", "Cars"],
    ["Jurassic Park", "King Kong"], ["Fast and Furious", "Mission impossible"], ["Les Minions", "L'Âge de glace"], ["Astérix et Obélix", "Les Visiteurs"],
    ["Le Monde de Nemo", "La Petite Sirène"], ["Iron Man", "Captain America"], ["James Bond", "Indiana Jones"],
  ],
  School: [
    ["formateur", "directeur"], ["crayon", "stylo"], ["devoirs", "contrôle"], ["salle informatique", "salle de classe"],
    ["sac à dos", "trousse"], ["règle", "gomme"], ["tableau", "écran"], ["cour de récré", "cantine"],
    ["emploi du temps", "calendrier"], ["cahier", "manuel"], ["calculatrice", "compas"], ["bus scolaire", "taxi"],
    ["bulletin", "diplôme"], ["colle", "ciseaux"], ["camarade", "meilleur ami"],
  ],
  TikTok: [
    ["like", "partage"], ["abonné", "fan"], ["influenceur", "youtubeur"], ["filtre", "emoji"],
    ["live", "story"], ["hashtag", "pseudo"], ["tendance", "mème"], ["challenge danse", "blague"],
    ["commentaire", "message"], ["selfie", "photo"], ["ring light", "caméra"], ["son", "chanson"],
    ["notification", "alarme"], ["scroller", "swiper"], ["viral", "célèbre"],
  ],
  "Car brands": [
    ["Renault", "Peugeot"], ["Citroën", "Dacia"], ["Ferrari", "Lamborghini"], ["Porsche", "Audi"],
    ["BMW", "Mercedes"], ["Volkswagen", "Opel"], ["Toyota", "Honda"], ["Fiat", "Alfa Romeo"],
    ["Ford", "Chevrolet"], ["Jeep", "Land Rover"], ["Mini", "Smart"], ["Kia", "Hyundai"],
    ["Tesla", "BYD"], ["Bugatti", "McLaren"], ["Suzuki", "Mazda"],
  ],
  Sports: [
    ["football", "rugby"], ["tennis", "badminton"], ["natation", "plongée"], ["basket", "volley"],
    ["ski", "snowboard"], ["boxe", "karaté"], ["vélo", "course à pied"], ["golf", "bowling"],
    ["handball", "balle aux prisonniers"], ["judo", "lutte"], ["équitation", "rodéo"], ["surf", "voile"],
    ["escalade", "randonnée"], ["ping-pong", "squash"], ["hockey sur glace", "patinage artistique"],
  ],
  "Clothing brands": [
    ["Nike", "Adidas"], ["Puma", "Reebok"], ["Lacoste", "Ralph Lauren"], ["Zara", "H&M"],
    ["Gucci", "Louis Vuitton"], ["Levi's", "Diesel"], ["The North Face", "Columbia"], ["Vans", "Converse"],
    ["Supreme", "Stussy"], ["Shein", "Primark"], ["Uniqlo", "Gap"], ["Jordan", "Under Armour"],
    ["Kappa", "Fila"], ["Dior", "Chanel"], ["Timberland", "Dr. Martens"],
  ],
  Dishes: [
    ["lasagnes", "spaghettis bolognaise"], ["sushis", "ramen"], ["tacos", "burrito"], ["couscous", "tajine"],
    ["paella", "risotto"], ["fish and chips", "poulet frit"], ["kebab", "wrap"], ["quiche", "omelette"],
    ["raclette", "fondue"], ["curry", "chili con carne"], ["steak frites", "poulet rôti"], ["ratatouille", "soupe de légumes"],
    ["purée", "frites"], ["crêpes", "gaufres"], ["nuggets", "poisson pané"],
  ],
};

/** Mots français des salles d'élèves ; la catégorie (montrée à l'imposteur) est le libellé français sans l'emoji. */
export const STUDENT_WORDS_FR: (WordEntry & { id: string })[] = STUDENT_CATEGORIES.flatMap((c) =>
  (rawFr[c.id] ?? []).map(([word, decoy]) => ({ word, decoy, category: c.fr.replace(/^\S+\s+/, ""), id: c.id })),
);

/** Garde seulement les catégories proposées (STUDENT_CATEGORIES), sans doublon. */
export const cleanCategories = (cats: unknown): string[] =>
  Array.isArray(cats) ? [...new Set(cats.filter((c): c is string => STUDENT_CATEGORIES.some((x) => x.id === c)))] : [];

/** Mots du jeu des catégories choisies (aucune : liste vide = toute la liste intégrée). */
export const wordsForCategories = (cats: string[]): WordEntry[] =>
  cats.length ? BUILTIN_WORDS.filter((w) => cats.includes(w.category ?? "")) : [];

/** Salle d'élève : mots français des catégories choisies (aucune : toutes). */
export const frenchWordsForCategories = (cats: string[]): WordEntry[] =>
  STUDENT_WORDS_FR.filter((w) => !cats.length || cats.includes(w.id)).map(({ word, decoy, category }) => ({ word, decoy, category }));

/**
 * Parse the teacher's custom list. One entry per line:
 *   word
 *   word ; decoy
 *   word ; decoy ; category
 */
export function parseWordList(text: string): WordEntry[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [word, decoy, category] = line.split(/[;|]/).map((s) => s.trim());
      return {
        word: word.slice(0, 40),
        decoy: decoy ? decoy.slice(0, 40) : undefined,
        category: category ? category.slice(0, 40) : undefined,
      };
    })
    .filter((e) => e.word)
    .slice(0, 300);
}
