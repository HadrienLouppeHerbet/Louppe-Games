# Rural Empire V2 · Bâtiments à créer

33 bâtiments (39 images : les 6 bâtiments de 2 cases sont dessinés dans les deux sens), répartis selon les paysages où on peut les construire :

- 15 globaux (campagne, montagne, littoral) ;
- 6 communs à deux paysages ;
- 12 propres à un seul paysage.

Pour l'instant, la V2 utilise encore les illustrations de la V1, posées sur les nouvelles cartes. Les sprites ci-dessous les remplaceront.

## Format des images (pour coller aux 9 cartes)

- **Style** : celui des cartes livrées. Isométrique, low-poly à aplats, lumière douce venant du haut à gauche, ombre portée légère vers le bas à droite, sans contour noir. Même palette : toits rouge brique ou ardoise, murs crème, verts tendres.
- **Fond** : PNG transparent, sans sol ni socle autour du bâtiment. Le sol de la carte reste visible sous lui.
- **Échelle** : une parcelle de la carte est un losange de **256 × 128 px**. Le bâtiment tient dans son losange, ou dans ses deux losanges, sans déborder sur les côtés. Il peut monter librement vers le haut.
- **1 parcelle** : image **512 × 512**. Le centre du losange au sol est au point **(256, 384)**.
- **2 parcelles : deux images par bâtiment**, une par sens, car le joueur peut le tourner à 90° au placement (bouton « ↻ Tourner »). On ne retourne pas une image pour obtenir l'autre : la lumière et l'ombre seraient inversées.
  - `<id>_x.png` : bâtiment couché **↘**, emprise de 2 cases de l'arrière gauche vers l'avant droit (cases (x, y) et (x + 1, y)) ;
  - `<id>_y.png` : bâtiment couché **↙**, emprise de 2 cases de l'arrière droit vers l'avant gauche (cases (x, y) et (x, y + 1)) ;
  - chaque image fait **768 × 640**, avec le centre de l'emprise (le milieu entre les deux cases) au point **(384, 448)**. L'emprise mesure 384 × 192 px au sol ;
  - c'est le même bâtiment vu après une rotation d'un quart de tour : même façade principale, mêmes couleurs, même hauteur.
- **Nom des fichiers** : l'identifiant de la liste, par exemple `ecole.png`, ou `gare_x.png` et `gare_y.png` pour un bâtiment de 2 cases.
- Pas de texte, de lettres ni de logo sur les bâtiments. Prévoir une silhouette reconnaissable même en petit (environ 60 px à l'écran sur téléphone).

## 1. Globaux : les trois paysages (15)

| Identifiant | Bâtiment | Cases | Remarques pour le dessin |
|---|---|:-:|---|
| `logements` | Logements | 1 | Petit immeuble de 2 étages ou deux maisons accolées, balcons fleuris |
| `ecole` | École | 1 | Préau, cour avec marelle, horloge sur la façade |
| `boulangerie` | Boulangerie | 1 | Vitrine, store rayé, pains en devanture |
| `sante` | Maison de santé | 1 | Bâtiment clair et moderne, croix verte |
| `pharmacie` | Pharmacie | 1 | Petite boutique, croix verte lumineuse |
| `retraite` | Maison de retraite | 1 | Long bâtiment bas, jardin et bancs |
| `commerce` | Supérette | 1 | Petit magasin, chariots, parking de 2 places |
| `transport` | Ligne de bus | 1 | Abri bus et petit car scolaire |
| `gare` | Gare | 2 (`_x`, `_y`) | Bâtiment de gare, quai, bout de voie ferrée |
| `fibre` | Fibre optique | 1 | Armoire technique et antenne relais |
| `coworking` | Coworking | 1 | Ancienne grange rénovée avec grandes baies vitrées |
| `amphi` | Amphithéâtre de concert | 2 (`_x`, `_y`) | Gradins en demi-cercle et scène couverte |
| `parc` | Parc | 1 | Pelouse, arbres, bancs, petite fontaine |
| `sentier` | Sentier de randonnée | 1 | Départ de sentier : panneau en bois, banc, chemin |
| `usine` | Petite usine | 1 | Atelier à toit en dents de scie, cheminée, camionnette |

## 2. Communs à deux paysages (6)

| Identifiant | Bâtiment | Paysages | Cases | Remarques |
|---|---|---|:-:|---|
| `ferme` | Ferme d'élevage | Campagne + Montagne | 1 | Étable, vaches, clôture (en montagne : l'alpage) |
| `gite` | Gîte rural | Campagne + Montagne | 1 | Maison en pierre, volets, jardin |
| `equestre` | Centre équestre | Campagne + Littoral | 2 (`_x`, `_y`) | Écurie, manège en sable, chevaux (balades jusqu'à la plage) |
| `camping` | Camping | Campagne + Littoral | 1 | Tentes, caravane, bloc sanitaire |
| `eolienne` | Éolienne | Campagne + Littoral | 1 | Grande éolienne blanche à trois pales, sur champ ou près de la côte |
| `nautique` | Base nautique | Montagne + Littoral | 1 | Ponton, kayaks, paddles. Doit toucher l'eau : le lac en montagne, la mer au littoral |

## 3. Propres à un paysage (12)

### Campagne (3)

| Identifiant | Bâtiment | Cases | Remarques |
|---|---|:-:|---|
| `exploitation` | Exploitation agricole | 2 (`_x`, `_y`) | Hangar, silo, tracteur, bottes de paille |
| `cooperative` | Coopérative agricole | 1 | Entrepôt à grain et quai de chargement |
| `marche` | Marché de producteurs | 1 | Halle couverte et étals de légumes |

### Montagne (5)

| Identifiant | Bâtiment | Cases | Remarques |
|---|---|:-:|---|
| `ski` | Station de ski | 2 (`_x`, `_y`) | Chalet de station, piste, canons à neige. Doit toucher le relief |
| `remontee` | Remontée mécanique | 1 | Gare de télésiège et départ du câble |
| `refuge` | Refuge de montagne | 1 | Petit chalet en bois et pierre, cheminée fumante |
| `fromagerie` | Fromagerie de montagne | 1 | Chalet d'alpage, meules de fromage |
| `sports` | Centre de sports de montagne | 1 | Mur d'escalade, VTT, local du guide |

### Littoral (4)

| Identifiant | Bâtiment | Cases | Remarques |
|---|---|:-:|---|
| `port` | Port de pêche | 2 (`_x`, `_y`) | Quai, chalutiers, casiers. Doit toucher la mer |
| `voile` | École de voile | 1 | Club de voile, petits voiliers sur le sable |
| `poissons` | Marché aux poissons | 1 | Halle à marée, étals, caisses de poissons |
| `surveillance` | Poste de secours de plage | 1 | Cabane surélevée, drapeau, bouée |

## Changements de règles par rapport à la V1

À valider avant de les appliquer au jeu :

- **Ferme d'élevage** et **Gîte rural** : réservés à la campagne en V1, ils deviennent possibles aussi en montagne.
- **Centre équestre** et **Camping** : ils passent à campagne + littoral (le camping était réservé au littoral, le centre équestre à la campagne).
- **Éolienne** : globale en V1, elle passe à campagne + littoral (pas en montagne).
- **Base nautique** : réservée au littoral en V1, elle passe à montagne + littoral et doit toucher l'eau (lac ou mer).

Déjà appliqué dans la V2, à cause des nouvelles cartes :

- On ne construit plus en forêt, sur le relief, dans le lac ni en mer. La nature et l'eau à côté comptent toujours pour les bonus de voisinage.
- Le parc, l'amphithéâtre et le camping ne vont plus en forêt.
- Le sentier se pose à côté d'une forêt, du relief, d'un lac, de la mer ou de la neige.
- La station de ski, la remontée et le refuge se posent sur la neige ou la prairie. La station doit toucher le relief ; la remontée, le relief ou la neige ; le refuge, la forêt, le relief ou la neige. Une des cartes de montagne (le Col des Alpages) n'a pas deux cases de neige côte à côte.
