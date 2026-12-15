# À faire

## Recalculer les coefficients de points (`lib/gameCoef.ts`)

Les coefficients viennent de durées « mesurées » le 09/12/2026 qui ne collent pas avec les chronos :
Rural Empire est noté ~8 min, alors qu'une partie de 8 ans dure ~75 min au rythme normal
(chaque phase dure tout son chrono, voir `gameMinutes` dans `lib/rural/logic.ts`).

Durées estimées (README, au 15/12/2026) : Imposteur 5-10 min, Loup-Garou 20-40, Dernier Wagon 15-30,
Rami 15 (5 manches) à 45 (11 manches), Rural Empire ~75 (8 ans), Échecs 10-30.

- Revoir les coefficients (aujourd'hui : imposter 1, rural 2, train 2, werewolf 3, rummy 4).
- Pour mesurer les vraies durées : enregistrer l'heure de début de partie dans l'historique (`lib/history.ts`).
- Après changement : monter la version de `BACKFILL` (`lib/history.ts`) pour recalculer les points.
