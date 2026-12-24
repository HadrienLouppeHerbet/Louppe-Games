import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, V } from "@/components/Legal";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Mentions légales · Louppe Games" };

export default function MentionsLegales() {
  const { editeur: e, hebergeur: h } = LEGAL;
  return (
    <LegalPage title="Mentions légales">
      <p>
        Conformément à l'article 6 de la loi n° 2004-575 du 21 juin 2004 pour la confiance dans l'économie numérique (LCEN),
        voici les informations relatives à l'éditeur et à l'hébergeur du site <b>Louppe Games</b>.
      </p>

      <h2>Éditeur du site</h2>
      <ul>
        <li>Nom : <V v={e.nom} /></li>
        <li>Statut : <V v={e.qualite} /></li>
        <li>SIRET : <V v={e.siret} /></li>
        <li>Adresse : <V v={e.adresse} /></li>
        <li>E-mail : <V v={e.email} /></li>
        <li>Téléphone : <V v={e.telephone} /></li>
      </ul>

      <h2>Directeur de la publication</h2>
      <p><V v={LEGAL.directeurPublication} /></p>

      <h2>Hébergement</h2>
      <p>
        Le site est hébergé par <b>{h.nom}</b>, {h.adresse} — <a href={h.site} target="_blank" rel="noreferrer">{h.site.replace("https://", "")}</a>.
      </p>
      <p>
        Le serveur est situé en <V v={h.localisation} />. Les données des salles de jeu et des comptes élèves sont stockées sur ce même
        serveur, sans autre prestataire.
      </p>

      <h2>Objet du site</h2>
      <p>
        Louppe Games est une plateforme de jeux pédagogiques utilisée en classe, sous la conduite d'un formateur.
        Le site est gratuit, sans publicité et ne vend aucun produit ni service.
      </p>

      <h2>Propriété intellectuelle</h2>
      <p>
        Les textes, le code, les illustrations et les avatars du site sont la propriété de l'éditeur, qui a créé le site sur son temps personnel, ou sont utilisés avec l'autorisation de leurs auteurs.
        Toute reproduction ou réutilisation en dehors d'un usage pédagogique privé nécessite l'accord préalable de l'éditeur.
      </p>
      <p>
        Certains jeux reprennent des mécaniques de jeux existants (les règles d'un jeu ne sont pas protégées), sous un nom et un habillage originaux :
        ils ne sont ni affiliés ni approuvés par les éditeurs de ces jeux.
        Les polices de caractères (Nunito, Mountains of Christmas, Courier Prime, Special Elite, Sancreek) sont distribuées sous licence libre SIL Open Font License.
        Le bilan des parties d'échecs utilise <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">Stockfish.js</a>, logiciel libre distribué sous <a href="/chess/stockfish/Copying.txt" target="_blank">licence GPL v3</a>.
      </p>

      <h2>Responsabilité</h2>
      <p>
        L'éditeur s'efforce d'assurer le bon fonctionnement du site, sans pouvoir garantir l'absence d'interruption ou d'erreur.
        Les contenus saisis par les joueurs pendant les parties (pseudos, indices, listes de mots) restent sous la surveillance du formateur,
        qui peut retirer un joueur ou fermer une salle à tout moment.
      </p>

      <h2>Données personnelles et cookies</h2>
      <p>
        Le traitement des données personnelles et l'utilisation des cookies sont décrits sur la page{" "}
        <Link href="/confidentialite">Données personnelles (RGPD)</Link>.
      </p>

      <h2>Droit applicable</h2>
      <p>Les présentes mentions sont régies par le droit français.</p>
    </LegalPage>
  );
}
