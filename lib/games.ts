/** Catalogue des jeux de la plateforme. Ajouter les nouveaux jeux ici. */
/** Rayons du menu ; image : public/games/cat-<clé>.webp (scripts/categories-images.cjs) (accueil des élèves et espace formateur). */
export type Category = "cartes" | "plateau" | "ambiance" | "action";
export const CATEGORIES: { key: Category; emoji: string; fr: string; en: string }[] = [
  { key: "cartes", emoji: "🃏", fr: "Cartes", en: "Cards" },
  { key: "plateau", emoji: "🎲", fr: "Plateau", en: "Board" },
  { key: "ambiance", emoji: "🎭", fr: "Ambiance", en: "Party" },
  { key: "action", emoji: "🏃", fr: "Action", en: "Action" },
];

/** sessionStorage : dernière catégorie ouverte sur l'accueil des élèves */
export const LAST_CAT = "jeux-menu:cat";

export type GameInfo = {
  slug: string;
  name: string;
  subject: string;
  description: string;
  /** phrase courte affichée sur le panneau du chalet */
  short: string;
  emoji: string;
  /** image PNG facultative (dans /public), affichée à la place de l'emoji */
  image?: string;
  /** jeu solo sans salles (Dog Shepherd) : l'espace formateur montre son classement au lieu des salles */
  solo?: boolean;
  /** rayon du menu */
  category: Category;
  /** nombre de joueurs, à plusieurs */
  players: [number, number];
  /** un élève peut y jouer sans les autres (robots, ou jeu solo) */
  alone?: boolean;
  /** textes anglais (l'interface élève est en anglais par défaut) */
  en: { name: string; subject: string; description: string; short: string };
};

/** Illustration de la boîte d'un jeu : public/games/boites/<slug>.webp (tous les jeux en ont une ; un nouveau jeu sans la sienne montre son médaillon). */
const BOXED = ["affreux", "alerte", "alpage", "animalerie", "chess", "codes", "dog-shepherd", "gribouille", "imposter", "kart", "petitbac", "president", "rummy", "rural", "sillons", "tag-tag", "tarot", "toboggan", "train", "veilleurs", "werewolf"];
export const coverOf = (g: GameInfo): { src: string; full: boolean } | null =>
  BOXED.includes(g.slug) ? { src: `/games/boites/${g.slug}.webp`, full: true } : g.image ? { src: g.image, full: false } : null;

export const GAMES: GameInfo[] = [
  {
    slug: "imposter",
    category: "ambiance", players: [3, 8],
    name: "L'Imposteur",
    subject: "Anglais",
    description:
      "Tout le monde reçoit le même mot secret en anglais… sauf un joueur. Donnez des indices en anglais, puis votez pour démasquer l'imposteur !",
    short: "Un mot secret… et un imposteur parmi vous !",
    emoji: "🕵️",
    image: "/games/imposter.webp",
    en: {
      name: "The Imposter",
      subject: "English",
      description: "Everyone gets the same secret word in English… except one player. Give clues in English, then vote to unmask the imposter!",
      short: "One secret word… and an imposter among you!",
    },
  },
  {
    slug: "werewolf",
    category: "ambiance", players: [5, 20],
    name: "Loup-Garou",
    subject: "Jeu de rôle",
    description:
      "La nuit, les loups-garous dévorent un villageois. Le jour, le village débat et vote pour les démasquer. Un élève est le maître du jeu.",
    short: "Le village contre la meute : qui survivra ?",
    emoji: "🐺",
    image: "/games/werewolf.webp",
    en: {
      name: "Werewolf",
      subject: "Role play",
      description: "At night, the werewolves eat a villager. During the day, the village debates and votes to unmask them. One student is the game master.",
      short: "The village against the pack: who will survive?",
    },
  },
  {
    slug: "gribouille",
    category: "ambiance", players: [3, 30],
    name: "Gribouille",
    subject: "Dessin",
    description: "Un joueur dessine un mot, les autres l'écrivent dès qu'ils ont trouvé. Plus tu trouves vite, plus tu marques !",
    short: "Dessine, devine… et sois le plus rapide !",
    emoji: "🎨",
    image: "/games/gribouille.webp",
    en: { name: "Doodle", subject: "Drawing", description: "One player draws a word, the others type it as soon as they get it. The faster you guess, the more you score!", short: "Draw, guess… and be the fastest!" },
  },
  {
    slug: "petitbac",
    category: "ambiance", players: [2, 30],
    name: "Petit Bac",
    subject: "Vocabulaire",
    description: "Une lettre, des catégories : trouve un mot pour chacune avant le « Stop ! ». La classe vote sur les réponses douteuses.",
    short: "Une lettre, des catégories… Stop !",
    emoji: "📝",
    image: "/games/petitbac.webp",
    en: { name: "Categories", subject: "Vocabulary", description: "One letter, several categories: find a word for each before someone shouts “Stop!”. The class votes on doubtful answers.", short: "One letter, many categories… Stop!" },
  },
  {
    slug: "codes",
    category: "ambiance", players: [4, 30],
    name: "Mission Codée",
    subject: "Équipes",
    description: "Renards contre Hiboux : le chef donne un seul indice pour faire deviner plusieurs mots à son équipe. Attention au mot piégé !",
    short: "Un indice, plusieurs mots… et un piège !",
    emoji: "🦊",
    image: "/games/codes.webp",
    en: { name: "Code Mission", subject: "Teams", description: "Foxes against Owls: the chief gives a single clue to make the team guess several words. Watch out for the trap word!", short: "One clue, several words… and a trap!" },
  },
  {
    slug: "train",
    category: "plateau", players: [3, 20], alone: true,
    name: "Le Dernier Wagon",
    subject: "Stratégie",
    description:
      "Western ferroviaire : programme 3 actions en secret, tire sur les autres bandits et reste à bord d'un train qui perd un wagon à chaque manche.",
    short: "Reste à bord… le dernier wagon se détache !",
    emoji: "🤠",
    image: "/games/train.webp",
    en: {
      name: "The Last Car",
      subject: "Strategy",
      description: "A railway western: secretly program 3 actions, shoot the other bandits and stay on board a train that loses a car every round.",
      short: "Stay on board… the last car comes loose!",
    },
  },
  {
    slug: "rummy",
    category: "cartes", players: [2, 7], alone: true,
    name: "Five Crowns",
    subject: "Calcul",
    description:
      "Jeu de rami en 11 manches : forme des groupes et des suites avec un joker qui change à chaque manche, et termine avec le moins de points.",
    short: "Combine tes cartes, le joker change à chaque manche !",
    emoji: "👑",
    image: "/games/rummy.webp",
    en: {
      name: "Five Crowns",
      subject: "Maths",
      description: "Rummy in 11 rounds: make sets and runs with a wild card that changes every round, and finish with the fewest points.",
      short: "Combine your cards, the wild card changes every round!",
    },
  },
  {
    slug: "president",
    category: "cartes", players: [3, 7], alone: true,
    name: "Président",
    subject: "Stratégie",
    description:
      "Débarrasse-toi de toutes tes cartes avant les autres pour devenir président. À la manche suivante, le trou du cul te donne ses deux meilleures cartes… sauf si une révolution renverse tout !",
    short: "Vide ta main le premier et deviens président !",
    emoji: "🎩",
    image: "/games/president.webp",
    en: {
      name: "President",
      subject: "Strategy",
      description: "Get rid of all your cards before the others to become president. Next round, the last player gives you their two best cards… unless a revolution turns everything upside down!",
      short: "Empty your hand first and become president!",
    },
  },
  {
    slug: "sillons",
    category: "cartes", players: [2, 6], alone: true,
    name: "Mille Sillons",
    subject: "Stratégie",
    description:
      "Une course de tracteurs : avance jusqu'à l'arrivée, bloque les autres avec un troupeau, une panne ou un pneu crevé, répare ton tracteur et garde tes atouts pour une riposte éclair !",
    short: "La course de tracteurs : avance, bloque, répare !",
    emoji: "🚜",
    image: "/games/sillons.webp",
    en: {
      name: "Thousand Furrows",
      subject: "Strategy",
      description: "A tractor race: drive to the finish, block the others with a herd, a breakdown or a flat tyre, repair your tractor and keep your trumps for a lightning counter!",
      short: "The tractor race: drive, block, repair!",
    },
  },
  {
    slug: "affreux",
    category: "plateau", players: [2, 3], alone: true,
    name: "Les Affreux",
    subject: "Stratégie",
    description:
      "Joue le méchant ! 6 affreux au choix : sorcière, baron loup, savant fou, pirate, vampire ou extraterrestre. Chacun a son but : réussis le tien et embête les autres !",
    short: "Joue le méchant, réussis ton but, embête les autres !",
    emoji: "😈",
    image: "/games/affreux.webp",
    en: {
      name: "The Nasties",
      subject: "Strategy",
      description: "Play the villain! 6 to choose from: witch, wolf baron, mad scientist, pirate, vampire or alien. Everyone has their own goal: reach yours and pester the others!",
      short: "Play the villain, reach your goal, pester the others!",
    },
  },
  {
    slug: "veilleurs",
    category: "plateau", players: [2, 4], alone: true,
    name: "Les Veilleurs du Val",
    subject: "Coopération",
    description:
      "Tous ensemble contre la brume ! Choisis ton héros, améliore ton paquet de cartes, aide tes camarades et disperse les créatures avant que les lanternes du village s'éteignent.",
    short: "Tous ensemble, protégez les lanternes du village !",
    emoji: "🏮",
    image: "/games/veilleurs.webp",
    en: {
      name: "Watchers of the Vale",
      subject: "Teamwork",
      description: "All together against the mist! Pick your hero, improve your deck of cards, help your teammates and dispel the creatures before the village lanterns go out.",
      short: "All together, protect the village lanterns!",
    },
  },
  {
    slug: "alerte",
    category: "plateau", players: [2, 4], alone: true,
    name: "Alerte au Val",
    subject: "Coopération",
    description:
      "Incendies, inondations, troupeaux échappés… Le Val a besoin de vous ! Choisis ton métier, interviens avec ton équipe et trouvez les 4 solutions avant que tout déborde.",
    short: "Tous ensemble, sauvez la vallée avant que tout déborde !",
    emoji: "📻",
    image: "/games/alerte.webp",
    en: {
      name: "Valley Alert",
      subject: "Teamwork",
      description: "Fires, floods, runaway herds… The valley needs you! Pick your job, step in with your team and find the 4 solutions before everything overflows.",
      short: "All together, save the valley before it overflows!",
    },
  },
  {
    slug: "tarot",
    category: "cartes", players: [2, 7], alone: true,
    name: "Tarot africain",
    subject: "Calcul",
    description:
      "Annonce combien de plis tu vas faire… et fais-les exactement ! Chaque erreur coûte une vie, et à la dernière carte tu vois celle des autres, mais pas la tienne.",
    short: "Annonce tes plis, garde tes vies !",
    emoji: "🃏",
    image: "/games/tarot.webp",
    en: {
      name: "African Tarot",
      subject: "Maths",
      description: "Say how many tricks you will win… and win exactly that many! Every mistake costs a life, and with one card left you see everyone's card but your own.",
      short: "Call your tricks, keep your lives!",
    },
  },
  {
    slug: "alpage",
    category: "plateau", players: [2, 4], alone: true,
    name: "Terres d'Alpage",
    subject: "Stratégie",
    description:
      "Récolte bois, argile, laine, blé et fer, échange avec les autres et construis chemins, hameaux et villages. Le premier à 10 points gagne… si le loup le laisse faire !",
    short: "Récolte, échange, construis… et gare au loup !",
    emoji: "🏔️",
    image: "/games/alpage.webp",
    en: {
      name: "Alpine Lands",
      subject: "Strategy",
      description: "Gather wood, clay, wool, wheat and iron, trade with the others and build paths, hamlets and villages. First to 10 points wins… if the wolf lets you!",
      short: "Gather, trade, build… and beware of the wolf!",
    },
  },
  {
    slug: "rural",
    category: "plateau", players: [2, 30],
    name: "Rural Empire",
    subject: "Histoire-Géo",
    description:
      "Chaque équipe dirige une commune rurale : construisez, attirez des habitants, développez l'économie et protégez l'environnement, en votant ensemble chaque année.",
    short: "Fais prospérer ta commune rurale en 10 ans !",
    emoji: "🚜",
    image: "/games/rural.webp",
    en: {
      name: "Rural Empire",
      subject: "History-Geography",
      description: "Each team runs a rural village: build, attract new residents, grow the economy and protect the environment, voting together every year.",
      short: "Make your rural village thrive in 10 years!",
    },
  },
  {
    slug: "chess",
    category: "plateau", players: [2, 2], alone: true,
    name: "Échecs", subject: "Stratégie", emoji: "♟️", image: "/games/chess.webp",
    short: "Protège ton roi lion et fais échec et mat !",
    description: "Défie un camarade ou affronte un robot sur un échiquier peuplé d’animaux.",
    en: { name: "Chess", subject: "Strategy", short: "Protect your lion king and deliver checkmate!",
      description: "Challenge a friend or a computer opponent on an animal chessboard." },
  },
  {
    slug: "kart",
    category: "action", players: [1, 6], alone: true,
    name: "Grand Prix de la ferme",
    subject: "Course",
    description:
      "Une course en 3D au volant d'un crayon géant, d'un sac à dos, d'un minibus scolaire, d'un kart en forme de chien ou d'un traîneau de huskies : 8 engins, chacun ses points forts ! 4 circuits, seul contre les robots ou jusqu'à 6 joueurs en ligne, avec des dérapages, des sauts et des bonus.",
    short: "Course en 3D : dérape, saute, bats le record !",
    emoji: "🏁",
    image: "/games/kart.webp",
    solo: true,
    en: {
      name: "Farm Grand Prix",
      subject: "Racing",
      description: "A 3D race driving a giant pencil, a backpack, a school minibus, a dog-shaped kart or a husky sled: 8 vehicles, each with its strengths! 4 tracks, alone against robots or up to 6 players online, with drifts, jumps and items.",
      short: "3D racing: drift, jump and beat the record!",
    },
  },
  {
    slug: "animalerie",
    category: "action", players: [1, 1], alone: true,
    name: "La rue des animaux",
    subject: "Gestion",
    description:
      "Animalerie, salon de toilettage ou élevage : choisis ton premier lieu, soigne les animaux, sers les clients, embauche, ajoute des étages et développe toute la rue en 3D. Un jeu solo, avec 3 parties à reprendre quand tu veux.",
    short: "Soigne, vends, embauche : fais grandir ta rue !",
    emoji: "🐾",
    image: "/games/animalerie.webp",
    solo: true,
    en: {
      name: "Animal Street",
      subject: "Management",
      description: "Pet shop, grooming salon or breeding farm: choose your first place, care for the animals, serve customers, hire staff, add floors and grow the whole street in 3D. A solo game with 3 saved games to resume whenever you like.",
      short: "Care, sell, hire: grow your street!",
    },
  },
  {
    slug: "dog-shepherd",
    category: "action", players: [2, 4], alone: true,
    name: "Dog Shepherd",
    subject: "Adresse",
    description:
      "Tu es un chien de berger : ramène toutes les brebis dans l'enclos le plus vite possible, en évitant les mines… et les loups en mode difficile !",
    short: "Rassemble le troupeau le plus vite possible !",
    emoji: "🐕",
    image: "/games/dogshepper.webp",
    solo: true,
    en: {
      name: "Dog Shepherd",
      subject: "Skill",
      description: "You are a sheepdog: bring every sheep back to the pen as fast as you can, avoiding the mines… and the wolves in hard mode!",
      short: "Round up the flock as fast as you can!",
    },
  },
];

/** Jeux en cours de développement : « Bientôt » sur l'accueil (bouton Jouer grisé), « En développement » dans l'espace formateur, pas de classement. */
export const SOON_GAMES: GameInfo[] = [
  {
    slug: "toboggan",
    category: "action", players: [1, 1], alone: true,
    name: "Splash Toboggan",
    subject: "Adresse",
    description:
      "Dévale un toboggan aquatique sans fin : penche ton nageur à gauche ou à droite pour rester dans le tube, évite les obstacles et ramasse les pièces. Avec ta cagnotte, débloque 24 nageurs rigolos et 7 cartes, de la piscine municipale à l'espace.",
    short: "Penche-toi, glisse… et reste dans le tube !",
    emoji: "🛝",
    image: "/games/toboggan.webp",
    solo: true,
    en: {
      name: "Splash Slide",
      subject: "Skill",
      description: "Race down an endless water slide: lean your swimmer left or right to stay in the tube, avoid the obstacles and collect the coins. Spend them on 24 funny swimmers and 7 maps, from the city pool to outer space.",
      short: "Lean, slide… and stay in the tube!",
    },
  },
];
/** Jeu pas encore ouvert aux élèves : sa page et son API ne répondent qu'au formateur (et à tous en développement). */
export const isSoon = (slug: string) => SOON_GAMES.some((g) => g.slug === slug);

/* Jeux en direct (serveur ds-live) : salles créées par les élèves, sans gestion des salles par le formateur. */
export const LIVE_GAMES: GameInfo[] = [
  {
    slug: "tag-tag",
    category: "action", players: [2, 12], alone: true,
    name: "Tag-Tag",
    subject: "Poursuite",
    description: "Le jeu du chat : attrape les fuyards… ou échappe au chat !",
    short: "Le jeu du chat : attrape les fuyards… ou échappe au chat !",
    emoji: "🐈",
    image: "/games/tagtag.webp",
    en: { name: "Tag-Tag", subject: "Chase", description: "The tag game: catch the runners… or escape the cat!", short: "The tag game: catch the runners… or escape the cat!" },
  },
];

/** Tous les jeux qui comptent au classement et dans l'historique (salles gérées par le site, puis jeux en direct). */
export const PLAYED_GAMES: GameInfo[] = [...GAMES, ...LIVE_GAMES];
