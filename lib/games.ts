/** Catalogue des jeux de la plateforme. Ajouter les nouveaux jeux ici. */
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
  /** textes anglais (l'interface élève est en anglais par défaut) */
  en: { name: string; subject: string; description: string; short: string };
};

export const GAMES: GameInfo[] = [
  {
    slug: "imposter",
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
    slug: "train",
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
    name: "Rami Royal",
    subject: "Calcul",
    description:
      "Rami en 11 manches : forme des groupes et des suites avec un joker qui change à chaque manche, et termine avec le moins de points.",
    short: "Combine tes cartes, le joker change à chaque manche !",
    emoji: "👑",
    image: "/games/rummy.webp",
    en: {
      name: "Royal Rummy",
      subject: "Maths",
      description: "Rummy in 11 rounds: make sets and runs with a wild card that changes every round, and finish with the fewest points.",
      short: "Combine your cards, the wild card changes every round!",
    },
  },
  {
    slug: "rural",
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
    slug: "rural2",
    name: "Rural Empire V2",
    subject: "Histoire-Géo",
    description:
      "Nouvelle version graphique (en préparation) : chaque équipe dirige une commune rurale sur l'une des neuf nouvelles cartes illustrées.",
    short: "Fais prospérer ta commune rurale en 10 ans !",
    emoji: "🚜",
    image: "/games/rural.webp",
    en: {
      name: "Rural Empire V2",
      subject: "History-Geography",
      description: "Each team runs a rural village: build, attract new residents, grow the economy and protect the environment, voting together every year.",
      short: "Make your rural village thrive in 10 years!",
    },
  },
];
