/**
 * « Quoi de neuf ? » : les nouveautés du site, montrées une fois à l'élève quand il revient (components/News.tsx).
 * À chaque nouveauté : ajouter une ligne À LA FIN, avec le numéro suivant et la date du jour. Une phrase courte suffit.
 */
export type NewsItem = {
  /** numéro, toujours croissant : c'est lui qu'on retient */
  n: number;
  /** jour de sortie (AAAA-MM-JJ) */
  day: string;
  /** jeu concerné : son nom et son image viennent de lib/games.ts */
  slug?: string;
  /** sans jeu : titre et emoji */
  emoji?: string; title?: { fr: string; en: string };
  fr: string; en: string;
  /** seulement pour les inscrits */
  account?: boolean;
  /** page à ouvrir (sinon celle du jeu) */
  href?: string;
};

export const NEWS: NewsItem[] = [
  { n: 1, day: "2026-12-23", slug: "affreux", fr: "Joue le méchant et gagne !", en: "Play the villain and win!" },
  { n: 2, day: "2026-12-23", slug: "sillons", fr: "La course en tracteur, avec des cartes.", en: "A tractor race with cards." },
  { n: 3, day: "2026-12-24", slug: "gribouille", fr: "Dessine, les autres devinent.", en: "Draw, the others guess." },
  { n: 4, day: "2026-12-24", slug: "petitbac", fr: "Trouve un mot par catégorie.", en: "Find one word per category." },
  { n: 5, day: "2026-12-24", slug: "codes", fr: "Fais deviner des mots à ton équipe.", en: "Help your team guess the words." },
  { n: 6, day: "2026-12-24", slug: "kart", fr: "Une course en 3D : dérape et saute !", en: "A 3D race: drift and jump!" },
  { n: 7, day: "2026-12-25", slug: "veilleurs", fr: "Un jeu où on gagne tous ensemble.", en: "A game you win all together." },
  { n: 8, day: "2026-12-25", slug: "alerte", fr: "Sauvez le val, en équipe.", en: "Save the valley as a team." },
  { n: 9, day: "2026-12-25", emoji: "🎨", title: { fr: "5 décors au choix", en: "5 themes to choose from" }, fr: "Choisis le tien sur ton profil.", en: "Pick yours on your profile.", href: "/profil" },
  { n: 10, day: "2026-12-27", slug: "animalerie", fr: "Ouvre ton magasin et fais grandir ta rue.", en: "Open your shop and grow your street." },
  { n: 11, day: "2026-12-30", slug: "toboggan", fr: "Un toboggan géant : il arrive bientôt !", en: "A giant water slide: coming soon!" },
  { n: 12, day: "2026-12-30", account: true, emoji: "💬", title: { fr: "Donne ton avis", en: "Tell us what you think" }, fr: "Touche « Avis » en haut ou en bas de l'écran.", en: "Tap “Review” at the top or bottom of the screen." },
  { n: 13, day: "2026-12-30", slug: "toboggan", fr: "Le toboggan géant est ouvert : à toi de glisser !", en: "The giant water slide is open: your turn!" },
];
export const LAST_NEWS = NEWS[NEWS.length - 1].n;
/** au plus, dans la fenêtre (les plus récentes) */
export const NEWS_MAX = 5;

/**
 * Les nouveautés à montrer, la plus récente d'abord. `seen` : dernier numéro déjà vu ;
 * jamais rien vu (null) : seulement ce qui est sorti après l'inscription (`since`, AAAA-MM-JJ). Un nouveau n'a donc rien à lire.
 * Un jeu annoncé deux fois (« bientôt » puis « ouvert ») : seulement la dernière ligne.
 */
export const freshNews = (seen: number | null, since: string | null, all = NEWS) =>
  all.filter((x) => (seen !== null ? x.n > seen : since !== null && x.day > since))
    .filter((x, i, l) => !x.slug || !l.slice(i + 1).some((y) => y.slug === x.slug)).slice(-NEWS_MAX).reverse();
