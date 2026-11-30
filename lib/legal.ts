/**
 * Informations légales du site (pages /mentions-legales et /confidentialite).
 * Tout ce qui commence par « À compléter » doit être rempli : un bandeau l'indique sur les pages tant que ce n'est pas fait.
 */

const TODO = "À compléter";
export const isTodo = (v: string) => v.startsWith(TODO);

/** Coordonnées de l'éditeur, réutilisées pour le responsable du traitement. */
const NOM = "Hadrien Louppe Herbet";
const ADRESSE = "4 bis chemin du Gué de Loisé, 61400 Mortagne-au-Perche";
const EMAIL = "herbet.hadrien@gmail.com";

export const LEGAL = {
  /** Date de dernière mise à jour des deux pages. */
  updated: "30 novembre 2026",

  /** Éditeur du site (LCEN, art. 6 III). */
  editeur: {
    nom: NOM,
    qualite: "Développeur, entrepreneur individuel (micro-entreprise) — LH Numérique",
    siret: "928 686 013 00014",
    adresse: ADRESSE,
    email: EMAIL,
    telephone: "06 64 89 19 69",
  },

  /** Directeur (ou directrice) de la publication : la personne responsable du contenu. */
  directeurPublication: NOM,

  /** Hébergeur du site. */
  hebergeur: {
    nom: "Vercel Inc.",
    adresse: "440 N Barranca Ave #4133, Covina, CA 91723, États-Unis",
    site: "https://vercel.com",
  },

  /** Base de données (stockage des salles et des comptes élèves). */
  baseDeDonnees: {
    nom: "Upstash, Inc.",
    site: "https://upstash.com",
    /** Région choisie à la création de la base (visible dans le tableau de bord Upstash / Vercel Storage). */
    region: "Europe (Union européenne)",
  },

  /** RGPD : responsable du traitement (l'éditeur du site). */
  responsable: {
    nom: `${NOM} (LH Numérique)`,
    adresse: ADRESSE,
    contact: EMAIL,
  },

  /** Délégué à la protection des données (DPO), s'il y en a un. Vide : pas de DPO (non obligatoire ici). */
  dpo: "",

  /** Combien de temps les comptes élèves inscrits sont conservés. */
  dureeComptes: "jusqu'à la fin de l'année scolaire au cours de laquelle l'élève quitte la formation ; le formateur supprime alors le compte",
};

/** Liste des champs encore à compléter (pour le bandeau d'avertissement). */
export function missingLegal(): string[] {
  const out: string[] = [];
  const walk = (o: unknown, path: string) => {
    if (typeof o === "string") {
      if (isTodo(o)) out.push(path);
    } else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, path ? `${path}.${k}` : k);
  };
  walk(LEGAL, "");
  return out;
}
