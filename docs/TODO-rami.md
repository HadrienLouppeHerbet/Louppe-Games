# Rami : à faire

Écran de manche actuel : `components/rummy/TableApp.tsx` (styles `app/rummy/table.css`, visuels `public/rummy/`).

## 1. Remettre le tri des cartes

- Remettre les boutons **« Trier par valeur »** et **« Trier par famille »**.
- Garder aussi le **tri à la main** (glisser-déposer : souris directe, appui long sur téléphone).
- Aujourd'hui la main est rangée automatiquement en bacs (`traysFor` / `bestArrangement`). Il faut décider comment le tri manuel cohabite avec les bacs :
  - piste : un bouton « Ranger auto » (bacs actuels) + un mode libre où l'ordre choisi par l'élève est conservé ;
  - pour sortir, le serveur exige une main rangée en combinaisons côte à côte (`isLinedUp`) : en mode libre, envoyer l'ordre de l'élève (comme avant) ou le meilleur rangement.
- L'ancien code (avant le commit `ba89c42`) dans `app/rummy/[id]/page.tsx` contient `sortCards` et `useReorder` (glisser-déposer) : à récupérer avec `git show ba89c42^:app/rummy/[id]/page.tsx`.
- Tout doit rester sans défilement sur téléphone.

## 2. Design du résumé de la manche

- La phase `roundEnd` (fin de manche) utilise encore l'ancien affichage (`RoundResults` dans `app/rummy/[id]/page.tsx`).
- La passer dans l'univers Alpage, plein téléphone sans défilement : pour chaque joueur, ses combinaisons et ses cartes seules, les points pris, la montée sur la montagne, le compte à rebours de la manche suivante.
- Penser aussi à l'écran de fin de partie (`end`).
- Pour les visuels : faire un prompt pour GPT (livraison en ZIP), comme pour `rami-alpage-portrait.zip`.
