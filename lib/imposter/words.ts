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
};

export const BUILTIN_WORDS: WordEntry[] = Object.entries(raw).flatMap(([category, pairs]) =>
  pairs.map(([word, decoy]) => ({ word, decoy, category })),
);

export const CATEGORIES = Object.keys(raw);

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
