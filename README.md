# Louppe Games

Jeux de classe en ligne, sur téléphone, tablette ou ordinateur : **https://louppe-games.com**
(Next.js + Redis, hébergé sur un VPS OVH).

## Se connecter

- **Élève** : prénom + nom (ou compte inscrit par le formateur), puis il choisit un jeu et rejoint une salle.
  S'il ferme l'onglet, il retrouve sa place en rejoignant à nouveau.
- **Formateur** : mot de passe, ou code d'une appli d'authentification (à activer dans
  **Espace formateur → Sécurité**). Il crée les salles, suit les parties, gère les classes et voit le tableau de bord.

Chaque partie rapporte des points au **classement** général (plus le jeu est long, plus il rapporte).
Seules comptent les parties **entre inscrits** : avec un invité parmi les joueurs, personne ne gagne de points.

## Local Multi

Dans **Créer → Local Multi**, indique le nombre total de places, robots compris, puis les prénoms. Par exemple, pour quatre places dont deux robots, deux personnes se passent le téléphone. À chaque changement de joueur, le suivant confirme avant de voir son écran. Les parties se jouent dans l’onglet du navigateur, sans salle publique ni points au classement. Recharger la page relance la partie.

- **Les Veilleurs du Val, Alerte au Val, Les Affreux, Terres d’Alpage, Le Dernier Wagon, Mille Sillons, Président, Tarot africain et Five Crowns** acceptent des robots en gardant au moins deux humains. Les tours et les ripostes humaines sont sans limite de temps.
- **Échecs** se joue à deux humains. Le plateau suit la couleur du joueur actif.
- **L’Imposteur** utilise des indices oraux et un vote secret sur le téléphone.
- **Loup-Garou** compte le meneur dans le total. Après la découverte individuelle des rôles, le meneur garde le téléphone et saisit les décisions du groupe.
- **Mission Codée** alterne une grille privée pour le chef et une grille commune pour son équipe. Les équipiers se concertent avant de toucher un mot.
- **Gribouille** se joue à voix haute. Le dessinateur valide le premier joueur qui a trouvé.

## Les jeux

Les durées sont des ordres de grandeur, au tempo « normal ».

**Tempo** (`lib/timer.ts`) : choisi à la création de la salle (rapide, normal, tranquille, sans limite), puis verrouillé.
Un seul vrai joueur contre des robots : jamais de limite de temps. Temps d'un tour (rapide / normal / tranquille) :
Président 15 / 25 / 40 s, Mille Sillons 20 / 30 / 45 s, Les Affreux 35 / 60 / 90 s, Tarot africain 10 / 20 / 30 s, Five Crowns 45 / 75 / 115 s,
Terres d'Alpage 70 / 120 / 180 s ; Échecs 5 / 10 / 20 min par joueur (sans limite au départ) ; Le Dernier Wagon et
Rural Empire : durée des étapes. L'Imposteur et Loup-Garou avancent avec l'hôte ou les joueurs, sans tempo.

| Jeu | Matière | Joueurs | Durée d'une partie |
|---|---|---|---|
| 🕵️ L'Imposteur | Anglais | 3 à 8 | 5 à 10 min |
| 🐺 Loup-Garou | Jeu de rôle | 5 à 20 + 1 meneur | 20 à 40 min |
| 🤠 Le Dernier Wagon | Stratégie | 3 à 7 (jusqu'à 20) | 15 à 30 min |
| 👑 Five Crowns | Calcul | 2 à 7 | 15 min (5 manches) · 45 min (11 manches) |
| 🃏 Tarot africain | Calcul | 2 à 7, ou seul contre des robots | 10 min au plus à plusieurs |
| 🎩 Président | Stratégie | 3 à 7, robots possibles, ou seul contre 3 robots | ~4 min par manche (3, 5 ou 8) |
| 🚜 Mille Sillons | Stratégie | 2 à 6, robots possibles, ou seul contre 2 robots | ~15 min (estimé) |
| 😈 Les Affreux | Stratégie | 2 ou 3, robots possibles, ou seul contre 1 ou 2 robots | ~20 min (estimé) |
| 🏮 Les Veilleurs du Val | Coopération | 2 à 4, robots possibles, ou seul avec 1 à 3 robots | 25 à 40 min (estimé) |
| 📻 Alerte au Val | Coopération | 2 à 4, robots possibles, ou seul avec 1 à 3 robots | 20 à 30 min (estimé) |
| 🏔️ Terres d'Alpage | Stratégie | 2 à 4, robots possibles, ou seul contre 2 robots | 45 min à 1 h (limite réglable) |
| 🚜 Rural Empire | Histoire-Géo | 2 à 30, en équipes | ~9 min par année : 75 min pour 8 ans |
| ♟️ Échecs | Stratégie | 2, ou seul contre un robot | 10 à 30 min |
| 🐕 Dog Shepherd | Adresse | seul, ou 2 à 4 | 1 à 3 min par carte |
| 🏁 Grand Prix de la ferme | Course | seul contre 5 robots | ~2 min 30 |
| 🛝 Splash Toboggan | Adresse | seul | 30 s à 2 min 30 par descente (estimé) |
| 🐈 Tag-Tag | Poursuite | 2 et plus, ou robots | ~4 min (3 manches de 60 s) |

### 💬 Avis et nouveautés

- **Avis** (élèves inscrits, bouton dans la barre du site) : trois questions à une touche et une idée facultative par jeu, ou une idée de nouveau jeu. Questions : `lib/avisForm.ts` ; lecture : **Espace formateur → 💬 Avis**.
- **Quoi de neuf ?** : à son retour sur l'accueil, l'élève voit une fois ce qui est sorti depuis son dernier passage (5 nouveautés au plus). À chaque nouveauté, ajouter une ligne à la fin de `lib/news.ts`.

### 📊 Tableau de bord (formateur)

Cinq onglets : vue d'ensemble, stats par joueur, **stats par jeu**, avis, classement.

- **Stats par jeu** (`/admin/jeux`) : durée moyenne, puis les chiffres propres à chaque jeu (échecs : couleur qui gagne, écart de niveau ; Dog Shepherd : brebis rentrées, cartes difficiles…). Calculs dans `lib/gameStats.ts`.
- À la fin de chaque partie, `lib/gameLog.ts` note des faits sans aucun nom (1 000 parties par jeu). Les parties d'avant sont relues dans l'historique des élèves, sans durée pour les jeux en salle. Les formateurs ne sont pas comptés.
- Nouveau jeu : ajouter ses faits dans `lib/gameFacts.ts` et ses chiffres dans `lib/gameStats.ts`.

### 🔊 Les sons (tous les jeux)

- Bruitages fabriqués par le navigateur : aucun fichier, aucune musique existante (`lib/sound/engine.ts`).
- Bouton 🔊 / 🔇 dans chaque jeu ; un seul réglage pour tout le site, gardé sur l'appareil (`components/Sound.tsx`).
- Jeux à salles : `lib/sound/cues.ts` compare deux états de la salle et choisit les sons. Un son ne doit jamais trahir un secret (rôle, imposteur…) : c'est testé (`tests/sound.test.ts`).
- Jeux d'action : `lib/sound/live.ts`. L'écran de classe reste muet.

### 🕵️ L'Imposteur
- Tout le monde reçoit le même mot anglais, **sauf l'imposteur**.
- Chacun son tour, on donne un indice en anglais (sans dire le mot).
- On vote : le plus désigné est éliminé (égalité : personne).
- Décor « La séance d’identification » : les joueurs alignés au commissariat (`components/imposter/Stage.tsx`), rangés par `lib/imposter/lineup.ts`. La carte du mot a la même taille pour tous et, cachée, elle est identique pour tout le monde.
- Imposteur éliminé → **les joueurs gagnent**. Plus que 3 joueurs → **l'imposteur gagne**.

Options du formateur : plusieurs imposteurs, l'imposteur reçoit rien / la catégorie / un mot proche,
indices écrits ou oraux, liste de mots perso (`mot ; mot proche ; catégorie`), vue projection (`?tv=1`).

### 🐺 Loup-Garou
- Chacun reçoit un rôle secret : loup, villageois, voyante, sorcière, chasseur, petite fille.
- **La nuit**, les loups choisissent une victime ; la voyante découvre un rôle, la sorcière peut sauver ou tuer.
- **Le jour**, le village débat puis vote pour éliminer un suspect.
- Plus de loups → **le village gagne**. Autant de loups que de villageois → **les loups gagnent**.

Un élève est le **maître du jeu** (le premier qui accepte) : il lit le texte, touche un joueur et valide.
Écran « autour du feu » : la place du village passe du jour à la nuit, on vote en touchant un joueur ; tout tient sans défiler,
même à 20 sur la plupart des téléphones (images : `scripts/werewolf-images.cjs`, placement : `lib/werewolf/ring.ts`).
Le formateur peut le remplacer.

### 🤠 Le Dernier Wagon
- Chaque manche, programme en secret **3 cartes** (avancer, monter/descendre, demi-tour, tirer…).
- Les cartes sont révélées une par une, chacun son tour.
- Un bandit touché tombe : sa carte suivante sert à se relever.
- En fin de manche, **le dernier wagon se détache** avec ceux qui sont dedans.
- Dernier bandit à bord = gagnant (sinon, le plus de butins à la locomotive).

### 👑 Five Crowns
- Chaque manche, on reçoit de plus en plus de cartes (3 à la 1re, 13 à la dernière).
- À ton tour : **prends** une carte (pioche ou défausse), puis **défausse**-en une.
- Fais des **groupes** (trois 8) et des **suites** (5-6-7 ♥). Les jokers, et les cartes de la valeur de la manche, remplacent tout.
- Tout est combiné ? Tu **sors** avec 0 point. Les autres comptent leurs cartes restantes.
- Le moins de points à la fin gagne.

### 🃏 Tarot africain
- 22 cartes : des animaux de 1 à 21, et l'Excuse (0 ou 22 au choix). La plus forte prend le pli.
- Chacun annonce combien de plis il va faire ; le dernier à parler n'a pas le droit de faire tomber le total juste.
- L'écart entre l'annonce et les plis faits = vies perdues. Le dernier en vie gagne, ou le plus de vies au bout de 10 minutes (15 au tempo tranquille ; pas de fin au temps contre les robots ou sans limite).
- Une carte de moins à chaque manche ; à 1 carte, on voit celle des autres, pas la sienne.

### 🎨 Gribouille
- Chacun son tour, un joueur choisit un mot parmi 3 et le dessine ; les autres l'écrivent (accents, articles et pluriels ignorés ; « presque » dit au joueur seul).
- Trouver : 50 à 100 points selon la vitesse, +20 pour le premier ; dessinateur : jusqu'à 100 selon la part de joueurs qui trouvent. Sans dessin au bout de 25 s, le tour passe.
- Le dessin est gardé à part de la salle (`lib/gribouille/store.ts`), envoyé et lu par petits bouts ; galerie à la fin. L'hôte et le formateur peuvent effacer un dessin ou passer un tour.
- Mots : `lib/party/words.ts` ; listes du formateur : bouton « Mes listes de mots » (`lib/party/lists.ts`).

### 📝 Petit Bac
- Une lettre, 3 à 8 catégories (au choix ou écrites par le créateur). « Stop ! » quand tout est rempli : 15 s pour les autres.
- Une réponse est refusée si plus de la moitié des autres la contestent ; l'hôte et le formateur peuvent trancher. 10 points, 5 si partagée, 15 si on est seul à avoir répondu.
- Décor « Le plateau télé » : pièces communes aux joueurs et à l'écran de classe dans `components/petitbac/Stage.tsx`, style dans `petitbac.css` ; images : `scripts/petitbac-images.cjs` → `public/petitbac`.

### 🦊 Mission Codée
- Renards contre Hiboux, 25 mots : 9 pour l'équipe qui commence, 8 pour l'autre, 7 neutres, 1 piège. Le chef donne un mot et un nombre ; un mot est retourné quand plus de la moitié de l'équipe le choisit.
- Écran de classe sans les couleurs secrètes ; la page du formateur, elle, les montre.
- Décor « Les toits » : le ciel prend la couleur de l'équipe qui joue (`components/codes/codes.css`) ; images : `scripts/codes-images.cjs` → `public/codes`.

### 🎩 Président
- 52 cartes, du 3 (faible) au 2 (fort). Vider sa main le premier = président.
- On pose 1 à 4 cartes de même valeur ; les autres posent autant de cartes, de force égale ou supérieure, ou passent jusqu'au tas suivant.
- Le 2 ferme le tas. Carré magique : 4 cartes de même valeur à la suite (4 d'un coup, 2 paires, ou une par une) ferment aussi le tas, et celui qui le complète rejoue.
- « Ta gueule ! » : poser la même valeur que le joueur d'avant fait sauter le tour du suivant. Il n'a pas passé : s'il est le seul à pouvoir encore répondre, c'est à lui de jouer.
- Finir sur la carte la plus forte (2, ou 3 en révolution) : trou du cul d'office ; plusieurs fautifs : le premier reste trou du cul, les suivants juste devant.
- Quatre cartes identiques d'un coup : aussi une révolution, l'ordre s'inverse jusqu'à la fin de la manche.
- Dès la 2e manche : le trou du cul donne ses 2 meilleures cartes au président, qui en rend 2 au choix (1 entre les « vice », à partir de 4 joueurs) ; le trou du cul commence.
- 1 point par joueur battu à chaque manche ; le plus de points gagne.

### 😈 Les Affreux
- Chacun son méchant, ses 4 lieux, ses cartes et son but (`lib/affreux/data.ts`) : potion de la sorcière, 4 lieux du baron loup, robot du professeur, trésor du pirate, visiteurs chassés par la comtesse, armée de l'extraterrestre dans sa soucoupe.
- À son tour : changer de lieu, faire chaque action visible une fois, finir (main complétée à 4 cartes). Un gêneur cache 2 actions sur 4 ; chassé, il quitte la partie, qui finit donc toujours.
- Équilibre réglé sur 5 400 parties de robots, toutes les rencontres : à 3, chaque méchant gagne 28 à 38 % des parties ; à 2, 42 à 70 % (la comtesse est la plus forte en duel) ; environ 17 tours par joueur.
- Aide au joueur : but en 3 lignes au début, étapes du tour, conseil 💡 (`hintFor` : le coup qu’un robot jouerait), écran qui suit le joueur actif, résumé « Pendant ce temps… » (`feed`), « Passer » contre des robots seuls (`skipBots`).
- Images : `node scripts/affreux-images.cjs` (sources ChatGPT dans `asets/affreux/`).

### 🏮 Les Veilleurs du Val
- Coopératif : toute la table gagne ou perd ensemble. Jeu de construction de paquet, univers et règles à nous (`lib/veilleurs/data.ts`).
- Des créatures de brume descendent 3 chemins vers le village. Arrivées, elles éteignent des lanternes puis repartent au bout du chemin. Plus de lanterne = perdu ; toutes dispersées, Grande Brume comprise = gagné.
- À son tour : une carte Nuit, puis on joue ses 5 cartes. Les noisettes achètent au marché, la lumière disperse les créatures. Tout est défaussé à la fin du tour.
- Coin du feu : laisser une carte à un camarade, une fois par tour. À 0 courage : une lanterne s'éteint. 6 héros, chacun son pouvoir.
- 3 niveaux (nuit douce, longue nuit, nuit noire), force des créatures réglée selon le nombre de joueurs sur des parties de robots.
- Images : `node scripts/veilleurs-images.cjs` (sources ChatGPT dans `asets/veilleurs/`).
- Sons et animations : `lib/veilleurs/effects.ts` compare deux états de la partie ; bruitages communs à tous les jeux (`lib/sound/engine.ts`).
- Plateau : `public/veilleurs/val.webp` ; créatures animées : `public/veilleurs/anim/` (3 lignes de 5 images : attente, éblouie, disparition), découpées par `scripts/veilleurs-images.cjs`.

### 📻 Alerte au Val
- Coopératif : toute la table gagne ou perd ensemble. Jeu d'urgence sur une carte, univers et règles à nous (`lib/alerte/data.ts`).
- À son tour : 4 actions (bouger, intervenir, donner une carte, construire un poste, trouver une solution), puis 2 cartes et les alertes. Un lieu au niveau 3 qui s'aggrave déborde chez ses voisins et coûte un cœur.
- Une solution : 4 cartes du même matériel, dans un poste. Les 4 solutions : gagné. Plus de cœur ou plus de cartes : perdu.
- Le bulletin d'alerte est montré avant ses effets (`NEWS_SHOW_MS`). La météo annonce le prochain lieu touché.
- Images : `node scripts/alerte-images.cjs` (sources ChatGPT dans `asets/alerte/`). Les lieux sont placés sur le dessin du plateau, en %, dans `lib/alerte/data.ts` ; chaque danger est une bande de 5 images animées.

### 🚜 Mille Sillons
- Course de tracteurs à 106 cartes : distances, attaques, réparations, 4 atouts. 6 cartes en main, on en pioche une, on en joue ou on en jette une.
- Chien de berger pour partir et après chaque réparation ; riposte éclair : 6 s pour poser l'atout qui contre une attaque.
- Arrivée à 500, 700 ou 1000 sillons (conseillé : 1000 à 2 joueurs, 500 à 4, sinon 700). Il faut tomber juste.
- Pioche vide : les cartes jouées sont remélangées. À 5 ou 6 joueurs, un tiers des attaques seulement.
- Images : `node scripts/sillons-images.cjs` (sources ChatGPT dans `asets/sillons/`).

### 🏔️ Terres d'Alpage
- Mise en place : chacun pose 2 hameaux et 2 chemins sur un plateau tiré au hasard, numéros cachés ; ils sont dévoilés ensuite.
- À son tour : lancer les dés (les terrains du numéro tiré produisent), échanger, construire chemins, hameaux, villages, ou acheter une carte.
- Un 7 : plus de 7 ressources en main = on en rend la moitié ; on déplace le loup, qui bloque un terrain, et on vole une ressource.
- Bonus de 2 points : le plus long sentier (5 chemins au moins) et la plus grande meute (3 chiens de berger au moins).
- Le premier à 10 points (ou 8) gagne ; au bout du temps choisi, le plus de points gagne.

### 🚜 Rural Empire
- Chaque équipe dirige une commune (campagne, montagne ou littoral).
- Chaque année : un événement, des habitants qui veulent venir, chacun propose des bâtiments, l'équipe vote, puis place ce qu'elle a acheté.
- Bien placer compte : les voisins donnent des bonus ou des nuisances.
- Score = les 5 indicateurs + les nouveaux habitants. L'argent sert seulement à construire.

Durée réglable : 4 à 12 ans (8 par défaut). Chaque phase est chronométrée et ne s'arrête pas avant la fin
du temps, sauf si l'hôte la passe : ~9 min par année au tempo normal, ~6 min en rapide, ~14 min en tranquille.

### ♟️ Échecs
- Échecs classiques : les blancs sont des chiens, les noirs des chats.
- Celui qui crée la salle choisit les blancs ou les noirs ; les couleurs s'échangent si on rejoue.
- Touche une pièce, puis une case verte (déplacer) ou rouge (prendre). Mets le roi adverse **échec et mat**.
- Contre un camarade : le niveau (Elo, 1000 au départ) monte ou baisse ; battre plus fort rapporte plus de points.
- Contre un robot (débutant, facile, difficile) : pour s'entraîner, sans points.
- **Revoir une partie** : les 500 dernières parties à deux, en lecture automatique (un coup toutes les 5 s, en boucle) ou coup par coup ; aussi depuis Profil → Mes parties.

### 🏁 Grand Prix de la ferme
- Course en 3D (three.js, chargé seulement sur cette page) : 4 circuits (`lib/kart/track.ts`), dont l'école d'après la visite filmée (`components/kart/school.ts`), 5 engins de même niveau (dont un traîneau à chiens), 3 forces de robots.
- Dérapage qui charge un turbo, aspiration, départ canon, figures sur les tremplins ; caisses bonus : turbo, boue, botte de foin, bouclier.
- Conduite à pas fixe (`lib/kart/sim.ts`), sans `Math.sin` & co (`lib/kart/math.ts`) : le serveur rejoue la course pour vérifier chaque temps. Si la conduite ou un circuit change, augmenter `RULES` (`lib/kart/race.ts`).
- `/kart` : choix seul (`/kart/solo`) ou à plusieurs.
- À plusieurs (`/kart/multi`, 2 à 6 joueurs) : salles et course calculées par le serveur en direct `ds-live` (`lib/kart/live/hub.ts`, 60 pas/s, 20 états/s en binaire). Le navigateur calcule en avance et se recale (`client.ts`). En local : `npm run live` en plus de `npm run dev`. Une mise en ligne coupe les courses en cours. Pas de points ni de record.
- Classement : le meilleur temps de chaque élève inscrit sur chaque circuit, sans points. Le formateur peut retirer un temps.
- Images : `node scripts/kart-images.cjs` (sources ChatGPT dans `asets/kart/`).

### 🐾 La rue des animaux
- Jeu de gestion solo en 3D (three.js) : on nourrit, on porte, on vend, on débloque des variétés, des étages et des employés dans trois lieux : animalerie, salon de toilettage, élevage.
- Règles sans affichage dans `lib/animalerie/game.ts` (testées avec un joueur automatique), affichage dans `components/animalerie/`.
- 3 parties par élève, enregistrées toutes seules : dans le navigateur, et sur le serveur pour les inscrits (`lib/animalerie/saves.ts`). La plus récente gagne. Classement aux pièces gagnées dans sa meilleure partie, sans points ; le formateur y voit aussi l'avancement. Adresse et clés gardent l'ancien nom : `animalerie`.

### 🛝 Splash Toboggan
- Jeu solo en 3D (three.js) : on glisse le doigt (ou la souris, ou les flèches) pour pencher son nageur, sans passer par-dessus bord, et on ramasse des pièces.
- Une seule cagnotte pour 24 nageurs (12 baigneurs, 12 animaux) et 7 cartes, de plus en plus dures. Prix calculés avec un joueur automatique : 40 min à 2 h de jeu par carte.
- L'eau monte à l'extérieur des virages : il faut y rester, le tube sec freine. Sans choc, on accélère vite au départ, puis de moins en moins, jusqu'à une limite ; les virages attirent de plus en plus fort et le nageur, stable au départ, balance de plus en plus (`EASE`) ; la première minute, les obstacles sont rares et sur les côtés, puis ils se resserrent peu à peu. Environ une rangée de pièces sur trois est hors de l'eau.
- Règles sans affichage dans `lib/toboggan/game.ts`, vue 3D dans `components/toboggan/view.ts` (soleil, ciel HDR et étalonnage : `light.ts`, matière du tube : `surface.ts`, arches et pieds : `arch.ts`, sol qui descend avec la piste : `ground.ts`, eau et miroir : `water.ts`, gouttes et air : `particles.ts`, flou de mouvement et rayons : `lens.ts`). Seuls le toboggan, ses arches et l'eau sont éclairés : personnages, sol, décors, pièces et obstacles restent des autocollants. Un contact dépend de la taille des dessins (`SWIMMER`, `ROCK`, `TOUCH`, `FACE` dans `game.ts`) : de face, à gauche ou à droite, chacun avec ses 5 images (`choc-<nageur>.webp`). La qualité baisse toute seule sur un appareil lent. Cagnotte sur le serveur pour les inscrits (`lib/toboggan/saves.ts`, chaque descente vérifiée et comptée une fois), dans le navigateur pour les invités.
- Classement à la plus longue descente, carte par carte, sans points. Images : `node scripts/toboggan-images.cjs` (sources hors git, dans `asets/splash-toboggan/`).

### 🐕 Dog Shepherd
- Tu es un chien de berger : place-toi derrière les brebis pour les pousser dans l'enclos.
- Aboie (Espace) pour les faire courir plus vite.
- Normal : attention aux mines 💣. Difficile : les brebis se fatiguent et des loups 🐺 arrivent.
- **Concours** : fais passer 5 brebis par 4 obstacles en 1 minute.
- **Classement** : réussir les 7 cartes sans perdre de brebis ; le meilleur temps moyen gagne.
- À plusieurs : **coop** (rentrer les brebis ensemble) ou **duel** (chaque équipe son enclos, 5 min max).

### 🐈 Tag-Tag
- Le formateur peut ouvrir une salle pour la classe (30 élèves) : **Espace formateur → Tag-Tag → Créer la salle**, puis la lancer sans attendre qu'elle soit pleine.
- Un joueur est le chat : il touche quelqu'un pour lui passer le rôle.
- Tant que tu n'es pas le chat, tu gagnes des points chaque seconde (plus si le chat te voit).
- Cache-toi dans les bâtiments et derrière le décor. Le plus de points à la fin gagne.

## En local

```bash
npm install
npm run dev        # http://localhost:3000 — mot de passe formateur : admin
npm run live       # serveur des jeux en direct (Dog Shepherd à plusieurs, Tag-Tag)
npm test           # tests des règles des jeux
```

Sans Redis, l'appli garde tout en mémoire : parfait sur le PC, mais **pas** en ligne.

## Mettre en ligne

Vérifier d'abord : `npm test`, `npx tsc --noEmit`, `npm run build`. Puis :

```bash
git push origin main
ssh louppe-vps 'sudo bash -s' < scripts/deploy-vps.sh
```

Détails (installation du serveur, retour à la version précédente) : [docs/hebergement-ovh.md](docs/hebergement-ovh.md).

Les salles s'effacent 5 min après la fin de la partie, ou 24 h après leur dernière activité.

## Ajouter un jeu

1. Déclarer le jeu dans `lib/games.ts`.
2. Logique pure dans `lib/<jeu>/logic.ts` (modèle : `lib/imposter/`), avec ses tests dans `tests/`.
3. API dans `app/api/<jeu>/…`, pages élève dans `app/<jeu>/`, page formateur dans `app/admin/<jeu>/`.
