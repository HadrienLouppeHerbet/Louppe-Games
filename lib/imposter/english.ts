/** Indices « en anglais uniquement » (salles admin) : chaque mot doit être anglais, à une faute de frappe près. */
import { COMMON, REST } from "./english.generated.ts";
import { GameError } from "./logic.ts";

/**
 * Mots français courants (sans accents : ceux avec accents sont déjà refusés). Ils sont refusés même s'ils
 * ressemblent à un mot anglais à une lettre près (maison ≈ mason) ou figurent dans un gros dictionnaire
 * anglais (rouge), sauf s'ils sont aussi des mots anglais très courants (table, orange, animal…).
 */
const FRENCH = new Set(`
le la les un une des du de au aux et ou mais donc car ni que qui quoi dont ou est sont suis es sommes etes ont avons avez ai as
je tu il elle on nous vous ils elles me te se moi toi lui leur leurs mon ma mes ton ta tes son sa ses notre votre nos vos ce cet cette ces
oui non pas plus moins tres trop peu beaucoup bien mal avec sans pour par dans sur sous chez vers entre avant apres pendant depuis
aussi encore toujours jamais souvent parfois deja ici voila comme quand comment pourquoi combien parce alors puis ensuite enfin
bonjour bonsoir salut merci pardon svp oui ouais
maison chien chat cheval vache cochon mouton chevre poule coq lapin canard oiseau poisson souris loup renard ours lion tigre singe
ferme fermier tracteur champ prairie foret arbre fleur herbe ble mais orge vigne pomme poire fraise cerise raisin citron banane
legume carotte tomate salade patate oignon chou haricot pain fromage lait beurre oeuf viande poulet jambon soupe gateau sucre sel
eau vin biere cafe the jus repas dejeuner diner gouter cuisine assiette verre fourchette couteau cuillere
voiture velo camion moto bateau avion train gare rue chemin pont ville village pays monde terre mer plage montagne riviere lac ciel
soleil lune etoile pluie neige vent nuage froid chaud jour nuit matin soir semaine mois annee heure minute temps
ecole classe eleve professeur prof livre cahier stylo crayon trousse cartable tableau bureau chaise porte fenetre mur toit lit
chambre salon jardin cour escalier cle sac telephone ordinateur ecran jeu jouet ballon musique chanson film photo
pere mere frere soeur fils fille enfant bebe garcon homme femme ami amie copain copine famille parent oncle tante cousin papa maman
tete visage oeil yeux nez bouche dent oreille cheveux main bras jambe pied doigt ventre dos coeur corps
rouge bleu vert jaune noir blanc gris rose marron violet
grand grande petit petite gros grosse beau belle joli jolie bon bonne mauvais nouveau nouvelle vieux vieille jeune long longue court
haut bas vite lent facile difficile content triste fatigue malade heureux gentil mechant fort faible riche pauvre propre sale vrai faux
faire fait aller va vais venir vient voir vu prendre mettre dire dit parler manger boire dormir jouer courir marcher travailler
aimer adore vouloir veux pouvoir peux savoir sais devoir dois donner trouver penser croire regarder ecouter chanter danser lire ecrire
argent travail metier sante medecin hopital police pompier magasin marche boulangerie boucherie eglise mairie
chose truc machin quelque chaque tout tous toute toutes rien personne autre meme seul
`.split(/\s+/).filter(Boolean));

let sets: { common: Set<string>; all: Set<string> } | null = null;
function dict() {
  if (!sets) {
    const common = new Set(COMMON.split("\n"));
    sets = { common, all: new Set([...common, ...REST.split("\n")]) };
  }
  return sets;
}

const ABC = "abcdefghijklmnopqrstuvwxyz";

/** Une lettre de différence (oubliée, en trop, fausse ou deux lettres inversées) avec un mot connu. */
function nearWord(w: string, set: Set<string>) {
  for (let i = 0; i <= w.length; i++) {
    const a = w.slice(0, i), b = w.slice(i);
    if (b && set.has(a + b.slice(1))) return true; // lettre en trop
    if (b.length > 1 && set.has(a + b[1] + b[0] + b.slice(2))) return true; // lettres inversées
    for (const c of ABC) {
      if (set.has(a + c + b)) return true; // lettre oubliée
      if (b && c !== b[0] && set.has(a + c + b.slice(1))) return true; // lettre fausse
    }
  }
  return false;
}

/** Vrai si le mot est anglais ; la faute de frappe n'est tolérée qu'à partir de 4 lettres. */
export function isEnglish(word: string) {
  const w = word.toLowerCase();
  if (!/^[a-z]+$/.test(w)) return false;
  const { common, all } = dict();
  if (common.has(w)) return true;
  if (FRENCH.has(w)) return false;
  return all.has(w) || (w.length >= 4 && nearWord(w, all));
}

/** Refuse l'indice si un de ses mots n'est pas anglais (nombres et apostrophes acceptés : « 4 », « don't »). */
export function checkEnglish(text: string) {
  for (const raw of text.split(" ")) {
    const parts = raw.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "").split(/['’-]/).filter(Boolean);
    for (const p of parts) {
      if (/^\d+$/.test(p)) continue;
      if (!isEnglish(p)) throw new GameError(`« ${raw} » n'est pas un mot anglais. Vérifie l'orthographe !`);
    }
  }
}
