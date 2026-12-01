# Rural Empire V2 — Inventaire des illustrations et prompt de génération

## 1. Inventaire de l'existant (à conserver, ne pas régénérer)

Dossier `public/games/rural/` (WebP, fond transparent) :

| Dossier | Fichiers | Statut V2 |
|---|---|---|
| `batiments/` | `boulangerie`, `coworking`, `ecole`, `eolienne`, `ferme` (ferme d'élevage), `fibre`, `gite`, `logements`, `marche` (marché de producteurs), `parc`, `sante`, `sentier`, `transport` (ligne de bus) | **13 conservés** tels quels |
| `batiments/` | `toilettage`, `veto` | plus utilisés (bâtiments retirés), fichiers gardés |
| `evenements/` | `commerce`, `exode`, `fibre`, `mobilite`, `patrimoine`, `producteurs`, `secheresse`, `soins`, `tourisme`, `transition` | **10 conservés** |
| `profils/` | `famille`, `retraites`, `teletravail` | **3 conservés** |
| `profils/` | `artisan` | plus utilisé (profil retiré), fichier gardé |
| `public/games/rural.webp` | image du jeu dans le menu | conservée |

## 2. Assets manquants : 54

| Catégorie | Nombre | Fichiers |
|---|---|---|
| Bâtiments communs | 6 | `pharmacie`, `retraite`, `commerce`, `gare` ▦, `amphi` ▦, `usine` |
| Bâtiments campagne | 3 | `exploitation` ▦, `cooperative`, `equestre` ▦ |
| Bâtiments montagne | 5 | `ski` ▦, `remontee`, `refuge`, `fromagerie`, `sports` |
| Bâtiments littoral | 6 | `port` ▦, `voile`, `camping`, `poissons`, `nautique`, `surveillance` |
| Parcelles / terrains | 9 | `constructible`, `agricole`, `foret`, `riviere`, `pente`, `rocher`, `plage`, `mer`, `protege` |
| Cartes événements | 5 | `crue`, `neige`, `eboulement`, `tempete`, `saturation` |
| Profils d'habitants | 9 | `guide`, `agricultrice`, `moniteur`, `pecheur`, `saisonniers`, `etudiants`, `medecin`, `artiste`, `commercant` |
| Icônes indicateurs et ressources | 8 | `mobilite`, `sante`, `tourisme`, `technologie`, `vie`, `argent`, `habitants`, `terrain` |
| Présentation des territoires | 3 | `campagne`, `montagne`, `littoral` |

▦ = bâtiment sur **2 parcelles**.

Les **éléments naturels** (forêt, rivière, rochers, plage, mer, espace protégé) sont portés par les parcelles. Les **infrastructures** (gare, bus, remontée, port, fibre) sont des bâtiments. Il n'y a donc pas d'asset séparé à produire pour ces deux catégories.

### Arborescence finale attendue

```
public/games/rural/
├── batiments/      13 existants + 20 nouveaux
├── terrains/       9 nouveaux
├── evenements/     10 existants + 5 nouveaux
├── profils/        3 existants + 9 nouveaux
├── icones/         8 nouveaux
└── territoires/    3 nouveaux
```

L'IA graphique livre des **PNG 1024 × 1024**. Je les convertis ensuite en WebP (même nom, extension `.webp`) et je les branche dans le jeu.

---

## 3. Prompt à transmettre à l'IA de génération d'images

> Copier tout ce qui suit.

---

Tu vas produire **54 illustrations** pour « Rural Empire », un jeu de société numérique pédagogique pour des collégiens de 3e (14-15 ans). Les élèves aménagent une commune rurale française, à la campagne, à la montagne ou sur le littoral.

### Direction artistique (commune à tous les assets)

- Style : illustration de **jeu de société** peinte numériquement, **campagne française contemporaine** (pas de Moyen Âge, pas de fantasy).
- Couleurs **chaleureuses** et lumineuses, ombres douces, **contours doux** (pas de trait noir épais), léger rendu « maquette / diorama ».
- Lumière qui vient **d'en haut à gauche** sur tous les assets.
- **Aucun texte**, aucune lettre, aucun chiffre, aucun logo, aucun drapeau lisible. Pas de filigrane.
- **Lisibilité à petite taille** : silhouettes simples et reconnaissables à 48 px, peu de petits détails.
- Format : **PNG 1024 × 1024 px**, RVB + alpha.
- Cohérence avec les illustrations existantes du jeu : bâtiments en petites maquettes posées sur un socle d'herbe arrondi, personnages en buste dans un style peint chaleureux, cartes événements en scène découpée sur fond transparent.

### Règles de perspective (bâtiments et parcelles)

- **Perspective isométrique de jeu vidéo 2:1**, angle d'environ 30°. Une parcelle est un **losange deux fois plus large que haut**.
- Tous les bâtiments et parcelles sont vus **du même angle** : la face avant gauche et la face avant droite sont visibles.
- **Fond transparent** autour de l'objet.

**Gabarit « 1 parcelle »** (canvas 1024 × 1024) :
- le socle (losange) a ses 4 coins en **gauche (0, 768)**, **haut (512, 512)**, **droite (1024, 768)**, **bas (512, 1024)** ;
- le bâtiment et son décor occupent ce losange et peuvent monter jusqu'en haut de l'image (y = 0) ;
- rien ne dépasse du losange vers la gauche, la droite ou le bas ;
- **point d'ancrage** : le coin bas du losange (512, 1024).

**Gabarit « 2 parcelles »** (canvas 1024 × 1024, deux parcelles côte à côte dans la direction « vers le bas à droite ») :
- le socle est un parallélogramme de coins **gauche (0, 683)**, **haut (341, 512)**, **droite (1024, 853)**, **bas (683, 1024)** ;
- échelle : une parcelle y mesure 683 px de large au lieu de 1024. Dessine donc tout **aux 2/3 de la taille** d'un bâtiment 1 parcelle (une porte, un arbre ou une personne doit garder la même taille relative qu'ailleurs) ;
- **point d'ancrage** : le coin bas (683, 1024).
- Le jeu retourne l'image en miroir quand le bâtiment est tourné dans l'autre sens. Évite donc tout élément qui doit absolument être lu dans un sens.

**Socle** : chaque bâtiment est posé sur un fin socle d'herbe (ou du sol adapté : neige, sable, pierre), à bords arrondis, épaisseur 15 à 25 px, comme les maquettes existantes.

---

### A. Bâtiments — dossier `public/games/rural/batiments/` (20)

Chaque bâtiment : PNG 1024 × 1024, fond transparent, orientation isométrique décrite ci-dessus, gabarit 1 ou 2 parcelles indiqué.

**Communs aux trois territoires**

1. `pharmacie.png` — 1 parcelle. Petite pharmacie de bourg en pierre claire, rez-de-chaussée commercial avec vitrine et croix verte lumineuse **sans texte**, auvent vert, deux bacs de fleurs, un vélo garé.
2. `retraite.png` — 1 parcelle. Maison de retraite à taille humaine (R+1) en crépi crème et toit d'ardoise, grande véranda vitrée, bancs dans un petit jardin, une personne âgée avec une canne et une soignante.
3. `commerce.png` — 1 parcelle. Supérette de village : petite façade colorée, store rayé, cagettes de fruits et légumes devant, chariot, panneau sans texte.
4. `gare.png` — **2 parcelles**. Petite gare rurale française en pierre et brique, quai couvert d'un auvent métallique, un TER régional (rouge/gris) à quai sur une courte portion de voie, horloge sans chiffres lisibles.
5. `amphi.png` — **2 parcelles**. Petit amphithéâtre de plein air pour concerts : gradins en arc de cercle en bois/pierre, scène couverte d'un toit léger, projecteurs, quelques spectateurs, guirlande lumineuse.
6. `usine.png` — 1 parcelle. Petite usine moderne de zone artisanale : bardage métallique gris et rouge, sheds en toiture, cheminée fumant légèrement, camion de livraison devant.

**Campagne**

7. `exploitation.png` — **2 parcelles**. Exploitation agricole de cultures : grand champ de blé doré en rangs, hangar métallique ouvert, tracteur vert, silo à grain.
8. `cooperative.png` — 1 parcelle. Coopérative agricole : bâtiment de stockage à toiture large, silos, quai de chargement, deux tracteurs et une remorque de céréales.
9. `equestre.png` — **2 parcelles**. Centre équestre : écuries en bois, carrière de sable entourée de barrières blanches, deux chevaux (un monté par une cavalière en bombe), meules de foin.

**Montagne** (socles en herbe d'alpage ; neige seulement là où c'est indiqué)

10. `ski.png` — **2 parcelles**. Petite station de ski familiale : piste enneigée sur une pente, départ de téléski, chalet d'accueil en bois, skieurs, dameuse. Socle enneigé.
11. `remontee.png` — 1 parcelle. Remontée mécanique : gare de départ de télésiège en bois et métal, pylône, câble qui part vers le haut de l'image, deux sièges.
12. `refuge.png` — 1 parcelle. Refuge de montagne en pierre et bois, toit en lauzes, terrasse avec tables, randonneurs avec sacs à dos, rochers autour.
13. `fromagerie.png` — 1 parcelle. Fromagerie d'alpage : chalet en bois, meules de fromage sur des étagères visibles par une porte ouverte, deux vaches tachetées, bidon de lait.
14. `sports.png` — 1 parcelle. Centre de sports de montagne : petit bâtiment moderne en bois, mur d'escalade sur le côté, kayaks de rivière, une voile de parapente posée.

**Littoral** (socles en sable ou herbe dunaire)

15. `port.png` — **2 parcelles**. Petit port de pêche : quai en pierre, deux chalutiers colorés amarrés sur une bande d'eau bleue, casiers, filets, un phare miniature au bout du quai.
16. `voile.png` — 1 parcelle. École de voile : cabane en bois sur la plage, optimists et catamarans posés sur le sable, gilets de sauvetage suspendus.
17. `camping.png` — 1 parcelle. Camping balnéaire : tentes colorées et un mobil-home sous des pins maritimes, parasols, serviettes.
18. `poissons.png` — 1 parcelle. Marché aux poissons : halle couverte ouverte, étals avec poissons et crustacés sur glace, une poissonnière en tablier.
19. `nautique.png` — 1 parcelle. Base nautique : bâtiment moderne en bois clair, planches de surf, paddles et kayaks de mer alignés, ponton.
20. `surveillance.png` — 1 parcelle. Poste de secours de plage : cabane surélevée sur pilotis, drapeau de baignade **vert uni** (sans motif), bouée orange, sauveteur en rouge et jaune avec jumelles.

---

### B. Parcelles / terrains — dossier `public/games/rural/terrains/` (9)

PNG 1024 × 1024, fond transparent, **gabarit 1 parcelle**. Le losange est le terrain lui-même, **sans socle ni épaisseur** (le jeu dessine les bords). Le décor peut monter au-dessus du losange, sur **300 px au maximum** (jusqu'à y = 212). Les bords du losange doivent être **nets et raccordables** : deux parcelles identiques posées côte à côte ne doivent pas montrer de couture visible. Couleur dominante proche de celle indiquée, pour rester cohérent avec le code couleur du jeu.

1. `constructible.png` — terrain à bâtir : terre battue et herbe rase beige-vert (#cdbb8a), une petite borne de géomètre, quelques cailloux. Très sobre (un bâtiment s'y posera).
2. `agricole.png` — terre agricole : champ cultivé en rangs parallèles jaune blé (#d9c35a), sillons dans l'axe du losange.
3. `foret.png` — forêt : 4 à 6 feuillus et conifères denses (#4f8a45), sous-bois.
4. `riviere.png` — rivière : eau bleue (#5aa9dc) qui traverse le losange de coin à coin (entrée côté haut-gauche, sortie côté bas-droit), berges herbeuses, reflets.
5. `pente.png` — montagne en pente : versant herbeux et rocheux gris-vert (#9aa58a) qui monte vers l'arrière, petit névé au sommet.
6. `rocher.png` — zone rocheuse : éboulis et blocs de granit gris (#a39a8f), quelques touffes d'herbe.
7. `plage.png` — plage : sable doré (#f0dd9c), petits coquillages, une touffe d'oyat.
8. `mer.png` — mer : eau bleu profond (#3f8fcf) avec petites vagues et écume, sans bateau.
9. `protege.png` — espace naturel protégé : prairie fleurie et dune végétalisée vert tendre (#7fbf7a), petite clôture basse en ganivelle bois, un papillon.

---

### C. Cartes événements — dossier `public/games/rural/evenements/` (5)

PNG 1024 × 1024, fond **transparent** : scène illustrée **découpée** (forme organique arrondie), comme les cartes existantes (ex. un agriculteur inquiet accroupi dans un champ sec, sous un grand soleil). Cadrage à hauteur d'homme, 1 à 3 personnages expressifs, aucune perspective isométrique imposée. Lisible en 96 px.

1. `crue.png` — crue de rivière en campagne : rivière sortie de son lit, pré et chemin inondés, un habitant en bottes qui pose des sacs de sable devant une maison.
2. `neige.png` — hiver sans neige en montagne : station de ski avec des pistes vertes et marron, canons à neige à l'arrêt, un moniteur de ski déçu.
3. `eboulement.png` — éboulement : rochers tombés sur une route de montagne, panneau de danger triangulaire **sans texte**, ouvrier en gilet orange.
4. `tempete.png` — tempête et submersion sur le littoral : grosses vagues qui passent par-dessus une digue, ciel sombre, une maison de bord de mer éclaboussée.
5. `saturation.png` — plages bondées : plage couverte de serviettes et parasols, foule, un sauveteur débordé qui siffle.

---

### D. Profils d'habitants — dossier `public/games/rural/profils/` (9)

PNG 1024 × 1024, fond transparent, **portrait en buste** (de la taille à la tête), regard chaleureux vers le spectateur, un ou deux objets qui identifient le métier. Même style que les portraits existants (une famille avec ses cartons de déménagement, des retraités, une télétravailleuse). Diversité d'âges et d'origines.

1. `guide.png` — une guide touristique d'une trentaine d'années, veste outdoor, carte dépliée et petit drapeau de guide uni.
2. `agricultrice.png` — une jeune agricultrice (~25 ans), salopette, casquette, bras croisés devant un tracteur flou.
3. `moniteur.png` — un moniteur de sport outdoor (~30 ans), polaire rouge, lunettes de soleil sur la tête, corde d'escalade sur l'épaule.
4. `pecheur.png` — une famille de pêcheurs : père en ciré jaune, mère en marinière, enfant avec une épuisette.
5. `saisonniers.png` — trois jeunes saisonniers : une serveuse avec un plateau, un cuisinier en tablier, un vendeur de glaces.
6. `etudiants.png` — deux étudiants (~20 ans) avec sacs à dos, ordinateur portable et casque audio.
7. `medecin.png` — une médecin généraliste (~40 ans) en blouse, stéthoscope, avec son fils de 8 ans.
8. `artiste.png` — un artiste peintre (~50 ans), béret, tablier taché de peinture, pinceau et palette.
9. `commercant.png` — un couple de commerçants (~45 ans), tabliers, l'un tient un panier de pains, l'autre une cagette de légumes.

---

### E. Icônes des indicateurs et des ressources — dossier `public/games/rural/icones/` (8)

PNG 1024 × 1024, fond transparent, **objet unique centré** occupant environ 80 % du cadre, vue de 3/4 légère, couleurs vives, contour doux plus marqué que les illustrations pour rester lisible à **24 px**. Aucun texte.

1. `mobilite.png` — un petit bus régional vert et blanc vu de 3/4.
2. `sante.png` — une croix médicale verte avec un stéthoscope.
3. `tourisme.png` — un appareil photo avec une petite carte postale de montagne.
4. `technologie.png` — une antenne avec des ondes et une fibre lumineuse.
5. `vie.png` — un cœur souriant entouré de petites feuilles.
6. `argent.png` — une pile de pièces dorées et un billet vert générique sans chiffre.
7. `habitants.png` — trois silhouettes de personnes (adulte, adulte, enfant).
8. `terrain.png` — une parcelle de terrain vide avec un piquet de bornage et un fanion.

---

### F. Présentation des territoires — dossier `public/games/rural/territoires/` (3)

PNG 1024 × 1024, fond transparent, **vue isométrique d'ensemble** d'un petit village sur une île de terrain (forme de losange arrondi). Elle sert de vignette pour choisir son territoire : il faut comprendre en un coup d'œil les atouts et les contraintes.

1. `campagne.png` — village de campagne : clocher, champs en patchwork, ferme avec vaches, rivière bordée d'arbres, petite route sans voiture. Beaucoup d'espace plat.
2. `montagne.png` — village de montagne : chalets serrés au fond d'une vallée, versants raides, rochers, petite station de ski enneigée en haut, torrent. Peu d'espace plat.
3. `littoral.png` — village du littoral : maisons blanches aux volets bleus, petit port, plage, dune protégée avec ganivelles, mer au premier plan, vagues.

---

### Livraison

- Respecte **exactement** les noms de fichiers et les dossiers ci-dessus (minuscules, sans accent).
- 54 fichiers PNG 1024 × 1024, fond transparent pour tous.
- Pour les bâtiments et les parcelles, vérifie que le losange du socle tombe sur les coordonnées indiquées : c'est ce qui permet de les poser sur la carte du jeu.
