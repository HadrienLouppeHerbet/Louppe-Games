import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, V } from "@/components/Legal";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Données personnelles (RGPD) · Louppe Games" };

/**
 * Politique de confidentialité : informations obligatoires des articles 13 et 14 du RGPD
 * (responsable, finalités, bases légales, destinataires, transferts, durées, droits, réclamation CNIL)
 * et article 82 de la loi Informatique et Libertés pour les cookies.
 * À tenir à jour si le site collecte de nouvelles données.
 */
export default function Confidentialite() {
  const { responsable: r, hebergeur: h } = LEGAL;
  const dpo = LEGAL.dpo.trim();
  return (
    <LegalPage title="Données personnelles (RGPD)">
      <p>
        Cette page explique quelles données personnelles le site <b>Louppe Games</b> utilise, pourquoi, combien de temps,
        et comment exercer tes droits, conformément au Règlement général sur la protection des données (RGPD, règlement UE 2016/679)
        et à la loi Informatique et Libertés du 6 janvier 1978 modifiée.
      </p>
      <p className="notice small">
        <b>En bref :</b> le site n'utilise que ton prénom et ton nom pour t'identifier dans les parties, plus ta classe, ton avatar et ton historique
        si tu crées un compte. Pas de publicité, pas de statistiques de visite, pas de revente : les données servent uniquement aux jeux en classe.
      </p>

      <h2>1. Responsable du traitement</h2>
      <ul>
        <li>Responsable : <V v={r.nom} /></li>
        <li>Adresse : <V v={r.adresse} /></li>
        <li>Contact pour tes droits : <V v={r.contact} /></li>
        {dpo && <li>Délégué à la protection des données (DPO) : <V v={dpo} /></li>}
      </ul>

      <h2>2. Données collectées et pourquoi</h2>
      <table className="legal-table">
        <thead>
          <tr><th>Qui</th><th>Données</th><th>Pourquoi (finalité)</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Élève invité</td>
            <td>Prénom et nom ; avatar tiré au hasard, thème du site et pièces d'échecs choisis (gardés dans son navigateur) ; ce qui est saisi pendant les parties (indices, votes, choix de jeu).</td>
            <td>Identifier le joueur dans la salle et faire fonctionner la partie.</td>
          </tr>
          <tr>
            <td>Élève inscrit</td>
            <td>
              Prénom, nom et classe ; mot de passe (enregistré uniquement sous forme chiffrée irréversible, jamais lisible) ;
              avatar choisi ; thème du site et pièces d'échecs choisis ; jeux favoris ; historique des 100 dernières parties (jeu, salle, date, résultat) ;
              coups joués dans les parties d'échecs à deux, pour les revoir ; avis donnés sur les jeux et idées proposées (facultatif) ;
              dernière nouveauté du site déjà vue.
            </td>
            <td>Retrouver son compte, son avatar et ses résultats d'une séance à l'autre ; améliorer les jeux ; ne montrer chaque nouveauté qu'une fois.</td>
          </tr>
          <tr>
            <td>Formateur</td>
            <td>Adresse IP en cas d'échec de connexion ; réglages de la double authentification.</td>
            <td>Protéger l'espace formateur contre les tentatives de piratage.</td>
          </tr>
          <tr>
            <td>Tous les visiteurs</td>
            <td>Données techniques de connexion (adresse IP, type de navigateur, page demandée, date et heure).</td>
            <td>Faire fonctionner et sécuriser le site (journaux de l'hébergeur).</td>
          </tr>
        </tbody>
      </table>
      <p>
        Le prénom et le nom des élèves inscrits sont chiffrés dans la base de données. Les noms des élèves inscrits et leur classe
        sont affichés sur l'écran de connexion pour que chacun puisse choisir son compte, et les pseudos des joueurs sont visibles par les autres joueurs de la salle.
      </p>
      <p>
        Il est conseillé de ne saisir aucune information sensible (santé, opinions, coordonnées…) dans les zones de texte des jeux.
        Aucune décision automatisée ni aucun profilage n'est réalisé à partir de ces données.
      </p>

      <p>
        Le formateur voit combien de joueurs ont choisi chaque thème du site : ce sont seulement des totaux, sans aucun nom.
      </p>

      <h2>3. Base légale</h2>
      <p>
        Les données sont traitées sur le fondement de l'<b>intérêt légitime</b> du responsable du traitement à proposer aux formateurs et à leurs élèves
        des activités pédagogiques en ligne (article 6.1.f du RGPD). La création d'un compte « élève inscrit » est facultative :
        on peut jouer en invité, avec seulement un prénom et un nom, sans rien conserver après la séance.
      </p>

      <h2>4. Qui a accès aux données</h2>
      <ul>
        <li>Le formateur, depuis l'espace formateur protégé par mot de passe.</li>
        <li>Le formateur seul, pour les chiffres de chaque jeu (durée, scores, choix faits pendant les parties), notés sans aucun nom.</li>
        <li>Le formateur seul, pour les avis et les idées de jeux, avec le nom de l'élève.</li>
        <li>Les autres joueurs d'une même salle, uniquement pour les pseudos et ce qui est affiché pendant la partie.</li>
        <li>Les personnes connectées au site, pour revoir les parties d'échecs à deux : prénom et classe des élèves inscrits (jamais le nom de famille ; un invité apparaît comme « Invité »), coups joués et résultat.</li>
        <li>
          L'hébergeur, qui agit comme sous-traitant et n'utilise pas les données pour lui-même : <b>{h.nom}</b>, qui loue le serveur
          sur lequel fonctionnent le site et sa base de données (serveur situé en <V v={h.localisation} />).
        </li>
      </ul>
      <p>Les données ne sont ni vendues, ni louées, ni utilisées à des fins publicitaires.</p>

      <h2>5. Transferts hors de l'Union européenne</h2>
      <p>
        Aucun : le serveur du site et sa base de données sont en France, chez {h.nom}, société française. Les données ne quittent
        pas l'Union européenne. Elles sont chiffrées pendant leur transport (HTTPS), et les prénoms et noms des élèves sont en plus
        chiffrés dans la base de données.
      </p>

      <h2>6. Durée de conservation</h2>
      <table className="legal-table">
        <thead>
          <tr><th>Données</th><th>Durée</th></tr>
        </thead>
        <tbody>
          <tr><td>Salles de jeu (joueurs, indices, votes)</td><td>Effacées automatiquement 24 heures après la dernière activité.</td></tr>
          <tr><td>Session d'un élève invité</td><td>12 heures (cookie), ou jusqu'à la déconnexion.</td></tr>
          <tr><td>Compte élève inscrit, avatar et historique</td><td>{LEGAL.dureeComptes}. Supprimer le compte efface aussi l'historique.</td></tr>
          <tr><td>Avis sur les jeux et idées proposées, dernière nouveauté vue</td><td>Jusqu'à la suppression du compte (ou avant, par le formateur ou en changeant son avis).</td></tr>
          <tr><td>Parties d'échecs à deux (coups joués, résultat)</td><td>Les 500 dernières parties du site. Supprimer un compte retire l'élève de ses parties.</td></tr>
          <tr><td>Session d'un élève inscrit ou du formateur</td><td>30 jours (cookie), ou jusqu'à la déconnexion.</td></tr>
          <tr><td>Adresses IP des tentatives de connexion formateur</td><td>15 minutes.</td></tr>
          <tr><td>Journaux techniques de l'hébergeur</td><td>Durée courte fixée par l'hébergeur.</td></tr>
        </tbody>
      </table>

      <h2>7. Cookies et stockage local</h2>
      <p>
        Le site n'utilise <b>aucun cookie publicitaire ni de mesure d'audience</b>. Il utilise seulement des cookies et un stockage local
        strictement nécessaires à son fonctionnement, qui sont dispensés de consentement (article 82 de la loi Informatique et Libertés) :
      </p>
      <ul>
        <li><code>lg_eleve</code>, <code>lg_inscrit</code> : garder l'élève connecté (12 heures pour un invité, 30 jours pour un inscrit) ; pour un invité, aussi son avatar, son thème et ses pièces d'échecs.</li>
        <li><code>lg_admin</code> : garder le formateur connecté (30 jours).</li>
        <li>
          Stockage local du navigateur (sur ton appareil uniquement) : langue et thème choisis, dernière classe et dernier compte utilisés, dernière nouveauté vue par un invité,
          et identifiant de joueur dans une salle pour pouvoir y revenir.
        </li>
      </ul>
      <p>Les polices de caractères sont hébergées par le site lui-même : aucune donnée n'est envoyée à un service tiers comme Google Fonts.</p>

      <h2>8. Tes droits</h2>
      <p>Tu disposes à tout moment des droits suivants sur tes données :</p>
      <ul>
        <li><b>droit d'accès</b> : savoir quelles données sont conservées te concernant ;</li>
        <li><b>droit de rectification</b> : corriger une donnée inexacte (par exemple ton nom ou ta classe) ;</li>
        <li><b>droit à l'effacement</b> : faire supprimer ton compte et ton historique ;</li>
        <li><b>droit à la limitation</b> du traitement ;</li>
        <li><b>droit d'opposition</b> au traitement, pour des raisons tenant à ta situation particulière ;</li>
        <li><b>droit à la portabilité</b> de tes données, lorsqu'il s'applique ;</li>
        <li>le droit de définir des directives sur le sort de tes données après ton décès.</li>
      </ul>
      <p>
        Pour les exercer, adresse-toi à ton formateur ou écris à <V v={r.contact} />. Une réponse te sera donnée dans un délai d'un mois.
        Un justificatif d'identité peut être demandé en cas de doute. Si tu as moins de 15 ans, tu peux exercer ces droits toi-même
        ou par l'intermédiaire de tes parents.
      </p>

      <h2>9. Réclamation auprès de la CNIL</h2>
      <p>
        Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la Commission nationale de l'informatique
        et des libertés (CNIL) : 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07 —{" "}
        <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noreferrer">www.cnil.fr/fr/plaintes</a>.
      </p>

      <h2>10. Sécurité</h2>
      <p>
        Le site est accessible uniquement en connexion chiffrée (HTTPS). Les noms des élèves inscrits sont chiffrés dans la base, les mots de passe
        sont enregistrés sous forme hachée, l'espace formateur est protégé par mot de passe (et, si elle est activée, par une double authentification)
        avec une limitation du nombre d'essais.
      </p>
      <p className="small muted">
        Voir aussi les <Link href="/mentions-legales">mentions légales</Link>.
      </p>
    </LegalPage>
  );
}
