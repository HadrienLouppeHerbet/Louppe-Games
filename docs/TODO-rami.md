# Rami : à faire

Écran de manche actuel : `components/rummy/TableApp.tsx` (styles `app/rummy/table.css`, visuels `public/rummy/`).

## 1. Remettre le tri des cartes : fait (2026-12-04)

- Barre au-dessus de la main (`components/rummy/TableApp.tsx`) : **Combinaisons** (rangement automatique en bacs), **Par valeur**, **Par famille** ; le choix est gardé sur l'appareil (`localStorage` « rm-sort »).
- En mode trié : glisser-déposer pour réordonner (souris directe, appui long sur téléphone) ; les nouvelles cartes arrivent à droite.
- Pour sortir, le jeu envoie toujours le meilleur rangement (le mode choisi ne gêne pas).

## 2. Design du résumé de la manche : fait (2026-12-04)

- Fin de manche et fin de partie : `components/rummy/EndScreens.tsx` (styles `rm-end-*` dans `app/rummy/table.css`).
- Fin de manche : les mains de chacun posées sur le pré (bacs de couleur, cartes seules en orange avec leurs points), compte à rebours de la manche suivante.
- Fin de partie : confettis et podium, courbe des totaux manche après manche, tableau des scores, boutons Tables / Rejouer (rejouer : partie solo seulement).
- Les spectateurs gardent l'ancien affichage (`RoundResults` dans `app/rummy/[id]/page.tsx`).
