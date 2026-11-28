/** Catalogue of the games available on the platform. Add new games here. */
export type GameInfo = {
  slug: string;
  name: string;
  subject: string;
  description: string;
  emoji: string;
};

export const GAMES: GameInfo[] = [
  {
    slug: "imposter",
    name: "The Imposter",
    subject: "Anglais",
    description:
      "Everyone gets the same secret word… except one. Give clues in English, then vote to find the imposter!",
    emoji: "🕵️",
  },
];
