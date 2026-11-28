/** Catalogue des jeux de la plateforme. Ajouter les nouveaux jeux ici. */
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
    name: "L'Imposteur",
    subject: "Anglais",
    description:
      "Tout le monde reçoit le même mot secret en anglais… sauf un joueur. Donnez des indices en anglais, puis votez pour démasquer l'imposteur !",
    emoji: "🕵️",
  },
];
