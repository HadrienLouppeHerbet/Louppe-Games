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
  },
];
