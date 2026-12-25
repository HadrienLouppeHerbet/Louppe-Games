/** « Les Veilleurs du Val » : héros, cartes, créatures et nuits. Univers, textes et règles à nous.
 *  Emojis simples et anciens seulement : les emojis composés ou récents s'affichent mal sous Windows 10. */
export type Txt = [string, string];
/** n : noisettes, l : lumière, c : courage pour soi, all : courage pour tous, draw : cartes, lamp : lanternes rallumées, push : la créature la plus proche recule, perFriend : lumière par autre ami déjà joué ce tour-ci */
export type Fx = { n?: number; l?: number; c?: number; all?: number; draw?: number; lamp?: number; push?: number; perFriend?: number };
export type CardType = "start" | "ami" | "objet" | "ruse";
/** `or` : on choisit entre `fx` et `or` */
export type Card = { name: Txt; e: string; type: CardType; cost: number; fx: Fx; or?: Fx; copies?: number };

export const CARDS: Record<string, Card> = {
  // paquets de départ
  nut: { name: ["Noisette", "Hazelnut"], e: "🌰", type: "start", cost: 0, fx: { n: 1 } },
  match: { name: ["Allumette", "Match"], e: "🕯️", type: "start", cost: 0, fx: { l: 1 } },
  hammer: { name: ["Marteau rougi", "Glowing Hammer"], e: "🔨", type: "start", cost: 0, fx: { l: 2 } },
  tisane: { name: ["Tisane", "Herbal Tea"], e: "🍵", type: "start", cost: 0, fx: { n: 1 }, or: { c: 2 } },
  crook: { name: ["Houlette", "Crook"], e: "🦯", type: "start", cost: 0, fx: { l: 1, c: 1 } },
  honey: { name: ["Pot de miel", "Honey Jar"], e: "🍯", type: "start", cost: 0, fx: { n: 2 } },
  gear: { name: ["Engrenage", "Cogwheel"], e: "⚙️", type: "start", cost: 0, fx: { n: 1 }, or: { l: 1 } },
  tale: { name: ["Petit conte", "Short Tale"], e: "📖", type: "start", cost: 0, fx: { n: 1, all: 1 } },
  // marché
  torch: { name: ["Torche", "Torch"], e: "🔦", type: "objet", cost: 3, fx: { l: 2 }, copies: 4 },
  basket: { name: ["Panier plein", "Full Basket"], e: "🧺", type: "objet", cost: 3, fx: { n: 2 }, copies: 4 },
  soup: { name: ["Soupe chaude", "Hot Soup"], e: "🥣", type: "objet", cost: 2, fx: { n: 1, c: 2 }, copies: 3 },
  boots: { name: ["Bottes de marche", "Walking Boots"], e: "🥾", type: "objet", cost: 3, fx: { n: 1, draw: 1 }, copies: 3 },
  mirror: { name: ["Miroir de lune", "Moon Mirror"], e: "🌙", type: "objet", cost: 5, fx: { l: 3 }, or: { n: 3 }, copies: 3 },
  lamp: { name: ["Huile de lampe", "Lamp Oil"], e: "🏮", type: "objet", cost: 5, fx: { l: 1, lamp: 1 }, copies: 3 },
  bell: { name: ["Grande cloche", "Great Bell"], e: "🔔", type: "objet", cost: 5, fx: { l: 2, push: 1 }, copies: 2 },
  beacon: { name: ["Phare du col", "Mountain Beacon"], e: "🗼", type: "objet", cost: 7, fx: { l: 5 }, copies: 2 },
  hen: { name: ["Poule bavarde", "Chatty Hen"], e: "🐔", type: "ami", cost: 2, fx: { n: 1, l: 1 }, copies: 3 },
  hedgehog: { name: ["Hérisson hardi", "Bold Hedgehog"], e: "🦔", type: "ami", cost: 4, fx: { l: 2, c: 1 }, copies: 3 },
  goat: { name: ["Chèvre têtue", "Stubborn Goat"], e: "🐐", type: "ami", cost: 4, fx: { l: 1, push: 1 }, copies: 3 },
  donkey: { name: ["Âne porteur", "Pack Donkey"], e: "🐴", type: "ami", cost: 5, fx: { n: 2, draw: 1 }, copies: 2 },
  fireflies: { name: ["Nuée de lucioles", "Firefly Swarm"], e: "✨", type: "ami", cost: 6, fx: { l: 2, perFriend: 1, draw: 1 }, copies: 2 },
  hearten: { name: ["Mot gentil", "Kind Word"], e: "💬", type: "ruse", cost: 3, fx: { n: 1, all: 1 }, copies: 3 },
  plan: { name: ["Bonne idée", "Bright Idea"], e: "💡", type: "ruse", cost: 4, fx: { draw: 2 }, copies: 3 },
  feast: { name: ["Fête au village", "Village Feast"], e: "🎉", type: "ruse", cost: 6, fx: { n: 2, all: 2, draw: 1 }, copies: 2 },
  dawn: { name: ["Lueur d'aube", "First Light"], e: "🌅", type: "ruse", cost: 8, fx: { l: 4, lamp: 1, draw: 1 }, copies: 1 },
};
export const marketCards = () => Object.entries(CARDS).flatMap(([k, c]) => Array.from({ length: c.copies ?? 0 }, (_, i) => `${k}.${i}`));
export const kind = (id: string) => id.split(".")[0];
export const cardOf = (id: string) => CARDS[kind(id)];

export type HeroId = "smith" | "healer" | "shepherd" | "bee" | "inventor" | "teller";
export const HEROES: Record<HeroId, { name: Txt; job: Txt; e: string; color: string; own: string; power: Txt }> = {
  smith: { name: ["Basile", "Basile"], job: ["le forgeron", "the blacksmith"], e: "⚒️", color: "#c2532d", own: "hammer", power: ["À chaque tour, ta première carte qui donne de la lumière en donne 1 de plus.", "Each turn, your first card that gives light gives 1 more."] },
  healer: { name: ["Inès", "Inès"], job: ["l'herboriste", "the herbalist"], e: "🌿", color: "#2f8f5b", own: "tisane", power: ["À la fin de ton tour, le veilleur le moins courageux gagne 2 courages.", "At the end of your turn, the least brave watcher gains 2 courage."] },
  shepherd: { name: ["Théo", "Théo"], job: ["le berger", "the shepherd"], e: "🐑", color: "#4c78b8", own: "crook", power: ["Une fois par tour, éclairer une créature avec 3 lumières ou plus d'un coup la fait reculer d'un pas.", "Once per turn, lighting a creature with 3 or more light at once pushes it back one step."] },
  bee: { name: ["Maëlle", "Maëlle"], job: ["l'apicultrice", "the beekeeper"], e: "🐝", color: "#c99700", own: "honey", power: ["À chaque tour, ton premier achat coûte 1 noisette de moins.", "Each turn, your first purchase costs 1 hazelnut less."] },
  inventor: { name: ["Zélie", "Zélie"], job: ["l'inventrice", "the inventor"], e: "🔧", color: "#7a55b5", own: "gear", power: ["À chaque tour, ta première carte achetée va sur le dessus de ta pioche.", "Each turn, your first bought card goes on top of your deck."] },
  teller: { name: ["Oscar", "Oscar"], job: ["le conteur", "the storyteller"], e: "🎭", color: "#b0487f", own: "tale", power: ["Quand tu laisses une carte au coin du feu, pioche 1 carte.", "When you leave a card by the fire, draw 1 card."] },
};
export const HERO_IDS = Object.keys(HEROES) as HeroId[];
export const starter = (h: HeroId) => [...Array(6).fill("nut"), ...Array(2).fill("match"), ...Array(2).fill(HEROES[h].own)].map((k, i) => `${k}.${h}${i}`);

/** scare : −1 courage au joueur dont le tour commence ; fast : avance de 2 pas ; veil : le marché coûte 1 de plus ; hush : aucune carte ne fait piocher ; dark : pas de coin du feu */
export type Trait = "scare" | "fast" | "veil" | "hush" | "dark";
export const TRAITS: Record<Trait, { e: string; text: Txt }> = {
  scare: { e: "😱", text: ["Au début de chaque tour, le joueur perd 1 courage.", "At the start of each turn, the player loses 1 courage."] },
  fast: { e: "💨", text: ["Avance de 2 pas à la fois.", "Moves 2 steps at a time."] },
  veil: { e: "💸", text: ["Les cartes du marché coûtent 1 noisette de plus.", "Market cards cost 1 hazelnut more."] },
  hush: { e: "🤐", text: ["Les cartes ne font plus piocher.", "Cards no longer make you draw."] },
  dark: { e: "🚫", text: ["Le coin du feu est fermé.", "The fireside is closed."] },
};
/** hp : lumière pour la disperser ; bite : lanternes éteintes en arrivant au village */
export type Beast = { name: Txt; e: string; wave: 1 | 2 | 3 | 4; hp: number; bite: number; trait?: Trait; gift: Fx };
export const BEASTS: Record<string, Beast> = {
  puff: { name: ["Fumerolle", "Puffling"], e: "💨", wave: 1, hp: 4, bite: 1, gift: { n: 2 } },
  soot: { name: ["Corbeau de suie", "Soot Crow"], e: "🐦", wave: 1, hp: 4, bite: 1, trait: "veil", gift: { all: 1 } },
  whisper: { name: ["Chuchoteur", "Whisperer"], e: "👻", wave: 1, hp: 5, bite: 1, trait: "scare", gift: { all: 2 } },
  jingle: { name: ["Grelot gris", "Grey Jingle"], e: "🎐", wave: 1, hp: 5, bite: 1, trait: "hush", gift: { draw: 1 } },
  creeper: { name: ["Rampe-brume", "Mist Creeper"], e: "🐍", wave: 1, hp: 5, bite: 1, gift: { lamp: 1 } },
  wolf: { name: ["Loup de fumée", "Smoke Wolf"], e: "🐺", wave: 2, hp: 8, bite: 1, trait: "fast", gift: { all: 2 } },
  bog: { name: ["Crapaud des marais", "Bog Toad"], e: "🐸", wave: 2, hp: 9, bite: 1, trait: "dark", gift: { n: 3 } },
  scarecrow: { name: ["Épouvantail vide", "Hollow Scarecrow"], e: "🎃", wave: 2, hp: 9, bite: 2, trait: "scare", gift: { lamp: 1 } },
  owl: { name: ["Hibou sans yeux", "Eyeless Owl"], e: "🦉", wave: 2, hp: 8, bite: 1, trait: "hush", gift: { draw: 2 } },
  stag: { name: ["Cerf de givre", "Frost Stag"], e: "🦌", wave: 2, hp: 10, bite: 2, gift: { lamp: 1, all: 1 } },
  bear: { name: ["Ours d'orage", "Storm Bear"], e: "🐻", wave: 3, hp: 13, bite: 2, gift: { lamp: 1, all: 2 } },
  giant: { name: ["Géant de brouillard", "Fog Giant"], e: "🗿", wave: 3, hp: 15, bite: 3, gift: { lamp: 2 } },
  moon: { name: ["Lune creuse", "Hollow Moon"], e: "🌑", wave: 3, hp: 12, bite: 2, trait: "veil", gift: { all: 3 } },
  boss: { name: ["La Grande Brume", "The Great Mist"], e: "🌫️", wave: 4, hp: 22, bite: 3, trait: "scare", gift: {} },
};

export const PATHS: { name: Txt; e: string }[] = [
  { name: ["Bois", "Woods"], e: "🌲" },
  { name: ["Rivière", "River"], e: "🌊" },
  { name: ["Colline", "Hill"], e: "⛰️" },
];
export const NIGHTS: Record<string, { name: Txt; e: string; text: Txt; copies: number }> = {
  path0: { name: ["Craquements au bois", "Creaking Woods"], e: "🌲", text: ["La créature du bois avance.", "The woods creature moves closer."], copies: 4 },
  path1: { name: ["Remous à la rivière", "Swirling River"], e: "🌊", text: ["La créature de la rivière avance.", "The river creature moves closer."], copies: 4 },
  path2: { name: ["Ombres sur la colline", "Shadows on the Hill"], e: "⛰️", text: ["La créature de la colline avance.", "The hill creature moves closer."], copies: 4 },
  surge: { name: ["La brume monte", "Rising Mist"], e: "🌫️", text: ["Toutes les créatures avancent.", "Every creature moves closer."], copies: 4 },
  fright: { name: ["Bruit dans le noir", "Noise in the Dark"], e: "😨", text: ["Le joueur perd 2 courages.", "The player loses 2 courage."], copies: 2 },
  chill: { name: ["Courant d'air", "Cold Draught"], e: "🥶", text: ["Tout le monde perd 1 courage.", "Everyone loses 1 courage."], copies: 2 },
  gust: { name: ["Bourrasque", "Gust of Wind"], e: "🍃", text: ["Le joueur perd une carte de sa main, au hasard.", "The player discards a random card."], copies: 2 },
  calm: { name: ["Ciel étoilé", "Starry Sky"], e: "🌟", text: ["Répit : tout le monde gagne 1 courage.", "A break: everyone gains 1 courage."], copies: 2 },
};

export type LevelId = "douce" | "longue" | "noire";
/** waves : créatures tirées dans chaque vague, avant la Grande Brume ; paths : créatures en même temps ; hp : force des créatures à 2, 3 et 4 joueurs */
export const LEVELS: Record<LevelId, { name: Txt; e: string; waves: [number, number, number]; paths: number; lamps: number; hp: [number, number, number] }> = {
  douce: { name: ["Nuit douce", "Mild Night"], e: "🌙", waves: [3, 2, 0], paths: 2, lamps: 6, hp: [1.6, 1.5, 1.4] },
  longue: { name: ["Longue nuit", "Long Night"], e: "🌘", waves: [3, 3, 1], paths: 3, lamps: 8, hp: [2.4, 1.8, 1.5] },
  noire: { name: ["Nuit noire", "Black Night"], e: "🌑", waves: [3, 4, 3], paths: 3, lamps: 7, hp: [2.5, 1.6, 1.25] },
};
export const LEVEL_IDS = Object.keys(LEVELS) as LevelId[];
