/**
 * Thèmes de pièces d'échecs, au choix de chaque élève (page profil).
 * Chacun voit ses pièces dans son thème ; l'adversaire voit les siennes dans le sien.
 * Images : public/chess/pieces (chiens et chats, thème par défaut) et public/chess/sets/<thème>/<couleur><pièce>.webp.
 */
export const CHESS_SETS = [
  { id: "animaux", fr: "Chiens et chats", en: "Dogs and cats" },
  { id: "classique", fr: "Classique", en: "Classic" },
  { id: "minimaliste", fr: "Minimaliste", en: "Minimalist" },
  { id: "statues", fr: "Statues de pierre", en: "Stone statues" },
] as const;

export type ChessSet = (typeof CHESS_SETS)[number]["id"];
export const DEFAULT_SET: ChessSet = "animaux";

/** Invités (sans compte, donc sans choix sur un profil) : les pièces classiques. */
export const GUEST_SET: ChessSet = "classique";
/** Thème d'une personne connectée : celui de son compte, ou les pièces classiques pour un invité. */
export const setFor = (student: { id?: string; chessSet?: unknown }): ChessSet => (student.id ? savedSet(student.chessSet) : GUEST_SET);

export const isChessSet = (v: unknown): v is ChessSet => CHESS_SETS.some((s) => s.id === v);

/** Thème enregistré, à jour : l'ancien « sorciers » est devenu « statues » ; inconnu ou absent : le thème par défaut. */
export const savedSet = (v: unknown): ChessSet => (v === "sorciers" ? "statues" : isChessSet(v) ? v : DEFAULT_SET);

/** Image d'une pièce : couleur « w » ou « b », pièce « k q r b n p ». */
export const pieceSrc = (set: ChessSet, color: string, type: string) =>
  set === "animaux" ? `/chess/pieces/${color}${type}.webp` : `/chess/sets/${set}/${color}${type}.webp`;
