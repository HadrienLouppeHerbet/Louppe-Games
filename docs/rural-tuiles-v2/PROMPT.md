# Rural Empire — Tuiles raccordées V2 : prompt pour l'IA de génération d'images

## À joindre au prompt

Joins ces images à ta demande (elles sont dans ce dossier `docs/rural-tuiles-v2/`) :

- `gabarits/gabarit_1_parcelle.png` : position exacte du losange d'une parcelle dans l'image ;
- `gabarits/gabarit_massif_2x2.png`, `gabarits/gabarit_crete_x.png`, `gabarits/gabarit_crete_y.png` : gabarits des montagnes sur plusieurs parcelles ;
- `gabarits/croquis_tuiles.png` : le schéma de **chaque** tuile à produire, avec son nom de fichier ;
- `cartes/*.png` : les 9 cartes du jeu en schéma, avec le nom de la tuile utilisée sur chaque parcelle ;
- 3 ou 4 tuiles actuelles du jeu comme **référence de style** : `public/games/rural/terrains/foret.webp`, `plage.webp`, `riviere.webp`, `mer.webp`.

---

> Copier tout ce qui suit.

---

Tu vas produire **36 tuiles de terrain** pour « Rural Empire », un jeu de société numérique pour collégiens où chaque équipe aménage une commune rurale française sur une carte isométrique de 7 × 7 parcelles.

Les tuiles actuelles du jeu (jointes en référence) sont belles, mais chacune est dessinée seule : une rivière ou une plage ne se raccorde pas à sa voisine, ce qui crée des coupures. Les nouvelles tuiles doivent **se raccorder parfaitement** : une rivière doit couler d'une tuile à l'autre, la côte doit être continue, et les montagnes doivent s'étendre sur plusieurs parcelles.

### Direction artistique

- **Exactement le style des tuiles jointes** : jeu de société illustré, campagne française contemporaine, couleurs chaudes, contours doux, petite maquette posée sur un socle de terre.
- Vue **isométrique** (même angle que les tuiles jointes), lumière venant du **haut à gauche**.
- **Aucun texte**, aucun chiffre, aucun logo.
- Lisible à petite taille (une parcelle mesure environ 60 px à l'écran).

### Format et géométrie (impératif)

- PNG **1024 × 1024 px**, **fond transparent**.
- **Une parcelle** = un losange de **1024 × 468 px**, sommets : gauche **(0, 788)**, haut **(512, 554)**, droite **(1024, 788)**, bas **(512, 1022)**, centre (512, 788). Voir `gabarit_1_parcelle.png`.
- Sous les deux côtés avant du losange, un **socle de terre** d'environ 20 px d'épaisseur, comme les tuiles actuelles.
- Les éléments en relief (arbres, rochers, montagnes) peuvent monter au-dessus du losange, jusqu'en haut de l'image. **Rien ne doit dépasser** du losange à gauche, à droite ou en bas (sauf le socle).

### Les quatre côtés d'une parcelle

Les côtés sont nommés comme sur la boussole de l'écran (points rouges des gabarits) :

| Côté | Position à l'écran | Milieu du côté (px) |
|---|---|---|
| **NE** | haut droit | (768, 671) |
| **SE** | bas droit | (768, 905) |
| **SW** | bas gauche | (256, 905) |
| **NW** | haut gauche | (256, 671) |

### Règles de raccord (le plus important)

1. **Rivières** : l'eau entre et sort d'une tuile **uniquement au milieu des côtés indiqués** dans le nom du fichier. À chaque côté, la rivière a **toujours la même largeur** : **135 px mesurés le long du côté, centrés sur le milieu du côté** (donc de 38 % à 62 % de la longueur du côté). Même couleur d'eau sur toutes les tuiles (bleu **#4c9bd6** au bord), mêmes berges herbeuses étroites. Ainsi, deux tuiles voisines se raccordent sans décalage.
2. **Mer** : la mer actuelle (`mer.webp`) est gardée telle quelle. Sur les **plages**, la mer occupe une bande le long des côtés indiqués dans le nom (environ le tiers de la tuile vers l'intérieur), avec une ligne d'écume blanche entre le sable et l'eau. **Au bord exact du côté, l'eau doit être de la même couleur que la tuile de mer** (#3f8fcf), pour se fondre avec elle.
3. **Herbe et sable aux bords** : sur tous les côtés sans eau, le bord de la tuile est de l'herbe (ou du sable pour les plages), sans arbre ni objet coupé par le bord.
4. **Pas de sens unique** : ne dessine pas le même motif orienté dans le même sens partout. Les rangs des champs, les vagues et l'écume suivent la forme de la tuile.

### Liste des 36 tuiles

Dossier de destination : **`public/games/rural/terrains/v2/`**. Nom de fichier exact = nom ci-dessous + `.png`. Le schéma de chacune est dans `croquis_tuiles.png`.

**Rivières sur l'herbe (10)** : petite rivière de campagne, berges herbeuses avec quelques roseaux et galets.

| Fichier | Description |
|---|---|
| `riviere_ne-sw` | ligne droite du côté NE au côté SW |
| `riviere_se-nw` | ligne droite du côté SE au côté NW |
| `riviere_ne-se` | virage reliant NE et SE (l'eau longe le coin droit) |
| `riviere_se-sw` | virage reliant SE et SW (l'eau longe le coin bas) |
| `riviere_sw-nw` | virage reliant SW et NW (l'eau longe le coin gauche) |
| `riviere_ne-nw` | virage reliant NE et NW (l'eau longe le coin haut) |
| `riviere_ne` | source : la rivière part du côté NE et naît au centre (petite source avec quelques pierres) |
| `riviere_se` | source qui sort par le côté SE |
| `riviere_sw` | source qui sort par le côté SW |
| `riviere_nw` | source qui sort par le côté NW |

**Rivière sur la plage et embouchures (4)** : le sol est du sable doré.

| Fichier | Description |
|---|---|
| `riviere_sable_ne-sw` | rivière droite NE → SW qui traverse une plage |
| `riviere_sable_se-nw` | rivière droite SE → NW qui traverse une plage |
| `embouchure_mer-sw` | la rivière arrive par NE et se jette dans la mer, qui occupe le bord SW (eau de mer sur tout le côté SW) |
| `embouchure_mer-se` | la rivière arrive par NW et se jette dans la mer, qui occupe le bord SE |

**Plages (9)** : sable doré, quelques coquillages, touffes d'oyat.

| Fichier | Description |
|---|---|
| `plage_0` | plage sans mer (dune de sable à l'intérieur des terres) |
| `plage_ne`, `plage_se`, `plage_sw`, `plage_nw` | mer sur un seul côté (celui du nom) |
| `plage_ne-se`, `plage_se-sw`, `plage_sw-nw`, `plage_ne-nw` | mer sur deux côtés voisins : pointe de sable entourée d'eau sur ces deux côtés |

**Montagnes sur plusieurs parcelles (5)** : rochers gris, sommets enneigés, avec une base d'alpage vert autour.

| Fichier | Gabarit | Description |
|---|---|---|
| `massif_2x2_a` | `gabarit_massif_2x2.png` | grande montagne qui couvre **4 parcelles** (2 × 2) : un sommet enneigé principal et un second plus petit, base rocheuse qui remplit tout le losange |
| `massif_2x2_b` | `gabarit_massif_2x2.png` | variante : deux sommets de hauteur proche reliés par une crête |
| `crete_x` | `gabarit_crete_x.png` | crête rocheuse allongée sur **2 parcelles** dans le sens ↘ (de haut à gauche vers bas à droite) |
| `crete_y` | `gabarit_crete_y.png` | la même dans le sens ↙ (de haut à droite vers bas à gauche) |
| `pic` | `gabarit_1_parcelle.png` | un seul pic rocheux sur une parcelle |

Le massif 2 × 2 utilise **le même losange** qu'une parcelle (sommets (0, 788), (512, 554), (1024, 788), (512, 1022)), mais il représente 4 parcelles : la montagne doit donc paraître **2 fois plus grande** qu'un élément d'une seule parcelle. La hauteur de la montagne peut utiliser tout le haut de l'image.

**Deuxièmes versions des sols (8)**, pour éviter la répétition sur la carte.

| Fichier | Description |
|---|---|
| `pente_1`, `pente_2` | alpage en pente douce : herbe de montagne, fleurs, quelques pierres, **sans sommet** (les sommets sont dans les massifs) |
| `foret_1`, `foret_2` | forêt de feuillus et de conifères (`foret_2` : autre disposition des arbres, quelques bouleaux) |
| `agricole_1`, `agricole_2` | champs cultivés ; `agricole_1` : rangs parallèles au côté NE ; `agricole_2` : rangs parallèles au côté NW, autre culture (colza jaune ou blé vert) |
| `constructible_1`, `constructible_2` | terrain à bâtir : herbe rase et terre battue, une borne ; `constructible_2` : autre disposition, un petit chemin de terre |

### Contrôle avant livraison

- 36 fichiers PNG 1024 × 1024 sur fond transparent, noms exacts.
- Pose deux tuiles de rivière côte à côte (par exemple `riviere_ne-sw` puis `riviere_ne-se` à sa place) : l'eau doit se raccorder sans décalage ni changement de couleur.
- Pose une rangée de `plage_sw` les unes à côté des autres devant une rangée de `mer` : la côte doit être continue.
