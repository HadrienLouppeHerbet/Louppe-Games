"use client";
/** Règles de Ma petite animalerie (bouton « Règles »). */
import { useLang } from "@/lib/i18n";

export default function AnimalerieRules() {
  const { t } = useLang();
  return (
    <ul>
      <li>{t("Marche avec les flèches ou ZQSD. Sur téléphone : glisse ton doigt n'importe où. Tu prends et tu poses tout seul en t'approchant.", "Walk with the arrows or WASD. On a phone: slide your finger anywhere. You pick up and put down automatically when you get close.")}</li>
      <li>{t("Au début, choisis ton lieu : animalerie, salon de toilettage ou élevage. Les deux autres s'ouvrent plus tard dans la même rue. On traverse au passage piéton.", "At the start, choose your place: pet shop, grooming salon or breeding farm. The other two open later on the same street. Use the crossing to get over the road.")}</li>
      <li>{t("Animalerie : prends des croquettes à la réserve et remplis la gamelle des enclos. Des petits arrivent : installe-les dans la vitrine de la même couleur.", "Pet shop: take pet food from the store room and fill the bowls. Babies arrive: put them in the matching display.")}</li>
      <li>{t("Élevage : les chiens et les chats vivent dans des box, au jardin. Le client attend devant le box : prends son animal et amène-le à la caisse, dans la maison. Il te suit. C'est plus lent, mais ça rapporte beaucoup plus.", "Farm: dogs and cats live in pens in the garden. The customer waits in front of the pen: take their pet and bring it to the till, in the house. They follow you. It is slower, but earns much more.")}</li>
      <li>{t("On ne prend en main que ce qu'on peut reposer : s'il reste 2 places dans la vitrine, tu ne prends que 2 petits. Pareil pour les croquettes, le shampoing et les employés.", "You only pick up what you can put down: if there are 2 places left on display, you only take 2 babies. Same for pet food, shampoo and staff.")}</li>
      <li>{t("Nourriture et accessoires : les cartons sont livrés tout seuls, range-les dans le rayon.", "Food and accessories: boxes are delivered by themselves, put them on the shelf.")}</li>
      <li>{t("Salon : remplis les tables de shampoing, puis reste à côté de l'animal jusqu'à ce qu'il soit tout propre.", "Salon: refill the tables with shampoo, then stay next to the pet until it is clean.")}</li>
      <li>{t("Étages : le premier a un escalier (marche dedans). Achète ensuite l'ascenseur pour aller plus vite et construire le 2e étage : place-toi devant et choisis l'étage.", "Floors: the first one has stairs (walk into them). Then buy the lift to go faster and build the 2nd floor: stand in front of it and choose a floor.")}</li>
      <li>{t("Tu t'es trompé ? Retourne là où tu l'as pris (réserve, enclos ou cartons) et reste 2 secondes sans bouger : tu reposes ce que tu portes. Éloigne-toi un peu avant d'en reprendre.", "Made a mistake? Go back to where you took it (store room, pen or boxes) and stand still for 2 seconds: you put back what you carry. Step away a little before taking more.")}</li>
      <li>{t("Encaisse derrière la caisse, puis ramasse les pièces à côté.", "Serve customers behind the till, then collect the coins next to it.")}</li>
      <li>{t("Reste sur un carré bleu pour le payer : nouveaux animaux, employés, étages, autres lieux.", "Stand on a blue square to pay for it: new animals, staff, floors, other places.")}</li>
      <li>{t("À chaque étage : 2 caisses, 2 caissiers et 2 soigneurs (éleveurs ou toiletteurs) au plus. Un agent d'entretien suffit pour toute la boutique. L'argent de toutes les caisses arrive au même endroit, au rez-de-chaussée.", "On each floor: up to 2 tills, 2 cashiers and 2 keepers (breeders or groomers). One cleaner is enough for the whole shop. Money from all the tills lands in the same place, on the ground floor.")}</li>
      <li>{t("Chaque lieu a une notoriété, en étoiles : sers vite et garde les sols propres, et les clients viendront plus vite. Une mauvaise note remonte toujours. Rends un lieu capable de tourner sans toi avant d'en ouvrir un autre : sinon tu seras débordé, et tes prix n'augmenteront pas.", "Each place has a reputation, in stars: serve quickly and keep the floors clean, and customers will come faster. A bad rating can always go back up. Make a place run without you before opening another: otherwise you will be overwhelmed, and your prices won't rise.")}</li>
      <li>{t("Bouton « Améliorer » : marcher plus vite, porter plus, vendre plus cher…", "\"Upgrade\" button: walk faster, carry more, sell for more…")}</li>
      <li>{t("Nettoie les saletés en passant dessus. S'il y en a trop, la notoriété baisse.", "Walk over the dirt to clean it. If there is too much, the reputation drops.")}</li>
      <li>{t("Ta partie s'enregistre toute seule. Avec un caissier et un soigneur, tu gagnes aussi un peu d'argent pendant ton absence, mais jamais plus que le prix de ton prochain achat.", "Your game saves by itself. With a cashier and a keeper, you also earn a little money while you are away, but never more than the price of your next purchase.")}</li>
    </ul>
  );
}
