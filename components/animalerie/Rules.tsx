"use client";
/** Règles de Ma petite animalerie (bouton « Règles »). */
import { useLang } from "@/lib/i18n";

export default function AnimalerieRules() {
  const { t } = useLang();
  return (
    <ul>
      <li>{t("Marche avec les flèches ou ZQSD. Sur téléphone : glisse ton doigt n'importe où. Tu prends et tu poses tout seul en t'approchant.", "Walk with the arrows or WASD. On a phone: slide your finger anywhere. You pick up and put down automatically when you get close.")}</li>
      <li>{t("Prends des croquettes à la réserve (à gauche) et remplis la gamelle des enclos : des petits arrivent.", "Take pet food from the store room (on the left) and fill the bowls: babies arrive.")}</li>
      <li>{t("Prends les petits et installe-les dans la vitrine de la même couleur. Les clients les choisissent, puis font la queue.", "Pick up the babies and put them in the matching display. Customers choose them, then queue up.")}</li>
      <li>{t("Tu t'es trompé ? Retourne là où tu l'as pris (réserve ou enclos) et reste 2 secondes sans bouger : tu reposes ce que tu portes. Éloigne-toi un peu avant d'en reprendre.", "Made a mistake? Go back to where you took it (store room or pen) and stand still for 2 seconds: you put back what you carry. Step away a little before taking more.")}</li>
      <li>{t("Encaisse derrière la caisse, puis ramasse les pièces à côté.", "Serve customers behind the till, then collect the coins next to it.")}</li>
      <li>{t("Reste sur un carré bleu pour le payer : nouveaux animaux, employés, agrandissement.", "Stand on a blue square to pay for it: new animals, staff, a bigger shop.")}</li>
      <li>{t("Bouton « Améliorer » : marcher plus vite, porter plus, vendre plus cher…", "\"Upgrade\" button: walk faster, carry more, sell for more…")}</li>
      <li>{t("Nettoie les saletés en passant dessus. S'il y en a trop, les clients paient moins.", "Walk over the dirt to clean it. If there is too much, customers pay less.")}</li>
      <li>{t("Ta partie s'enregistre toute seule. Avec un caissier et un soigneur, la boutique gagne aussi un peu d'argent pendant ton absence (2 heures au plus).", "Your game saves by itself. With a cashier and a keeper, the shop also earns a little money while you are away (2 hours at most).")}</li>
    </ul>
  );
}
