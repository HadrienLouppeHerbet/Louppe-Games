# À faire

## Recalculer les coefficients de points (`lib/gameCoef.ts`)

Les coefficients viennent de durées « mesurées » le 09/12/2026 qui ne collent pas avec les chronos :
Rural Empire est noté ~8 min, alors qu'une partie de 8 ans dure ~75 min au rythme normal
(chaque phase dure tout son chrono, voir `gameMinutes` dans `lib/rural/logic.ts`).

Durées estimées (README, au 15/12/2026) : Imposteur 5-10 min, Loup-Garou 20-40, Dernier Wagon 15-30,
Rami 15 (5 manches) à 45 (11 manches), Rural Empire ~75 (8 ans), Échecs 10-30.

- Revoir les coefficients (aujourd'hui : imposter 1, rural 2, train 2, werewolf 3, rummy 4, chess 3, tag-tag 2).
- Échecs ×3 et Tag-Tag ×2 ajoutés le 17/12/2026 (raisonnement dans `lib/gameCoef.ts`, durées estimées, pas mesurées).
- Tag-Tag : les points du vainqueur suivent le nombre de manches, pas leur durée (une manche de 30 s vaut une de 120 s).
  Idée : points selon le temps de jeu (manches × secondes).
- Pour mesurer les vraies durées : enregistrer l'heure de début de partie dans l'historique (`lib/history.ts`).
- Après changement : monter la version de `BACKFILL` (`lib/history.ts`) pour recalculer les points.

## Savoir qui est là : en partie, connecté sans jouer, absent (espace formateur)

Aujourd'hui on ne sait pas si un élève est sur le site sans jouer :
- `components/Presence.tsx` envoie un signal par minute (page visible, hors `/admin`) à `/api/activity`,
  mais `lib/activity.ts` ne fait qu'additionner des minutes par jour (tableau de bord) : ni heure du dernier signal, ni page.
- `lib/presence.ts` note le dernier passage par salle, pas par joueur.
- Tag-Tag et Dog Shepherd multi (serveur en direct) savent qui est connecté dans une salle.

À faire :
- À chaque signal, garder pour l'élève l'heure et la page (accueil, liste des jeux, salon d'un jeu, partie en cours),
  avec une courte durée de vie (clé du type `online:<id>`).
- Trois états : 🟢 en partie (dans une salle dont la partie a commencé), 🟡 connecté sans jouer (signal < 2 min,
  sur l'accueil, la liste des jeux ou un salon d'attente), ⚪ absent (pas de signal depuis 2 min).
- Envoyer le signal plus souvent (~20 s) pour que l'état ait moins de retard.
- Affichage à choisir : pastille devant chaque élève dans la page Classes, et/ou panneau « Qui est là ? » sur l'accueil formateur.
- Limites : onglet caché ou téléphone en veille = absent ; invités suivis seulement si on les ajoute (par leur nom).
