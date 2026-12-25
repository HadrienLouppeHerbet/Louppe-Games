/**
 * Thèmes du site (ludothèque), au choix de chaque joueur sur son profil.
 * Images : public/themes/<thème>/ ; couleurs et mises en page : app/themes.css et app/library.css (html[data-theme]).
 * Rien d'enregistré = le thème par défaut : ces joueurs ne comptent pas dans les statistiques de l'espace admin.
 */
export const THEMES = [
  { id: "boutique", fr: "Vieille boutique", en: "Old toy shop" },
  { id: "cabane", fr: "Cabane dans les arbres", en: "Tree house" },
  { id: "repaire", fr: "Repaire de joueurs", en: "Gamers' den" },
  { id: "jouets", fr: "Jouets en bois", en: "Wooden toys" },
  { id: "bibliotheque", fr: "Bibliothèque enchantée", en: "Enchanted library" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export const DEFAULT_THEME: ThemeId = "boutique";

export const isTheme = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);
/** Thème à afficher : celui choisi, ou celui par défaut. */
export const savedTheme = (v: unknown): ThemeId => (isTheme(v) ? v : DEFAULT_THEME);
