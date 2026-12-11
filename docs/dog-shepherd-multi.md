# Dog Shepherd — multijoueur (plan)

Deux jeux à 2 à 4 joueurs, en direct : **Coop** (rentrer les brebis ensemble) et **Duel** (chacun pour son enclos).
Chaque joueur voit son chien au centre de l'écran (caméra qui le suit) et une mini-carte de toute la partie en bas à droite.

## Règles

### Coop
- Les 7 cartes du solo, les 3 difficultés (facile, normal, difficile : mines, loups, énergie comme en solo).
- Plus de brebis qu'en solo : + 50 % du nombre du solo par chien en plus, arrondi
  (normal 10 → 15 à 2, 20 à 3, 25 à 4 ; facile 6 → 9, 12, 15 ; difficile 12 → 18, 24, 30).
- Chrono : la partie finit quand toutes les brebis vivantes sont rentrées ; « parfaite » si aucune perdue.
- **Classement coop séparé du solo**, par difficulté, calculé comme le solo : chaque élève garde son meilleur temps
  coop sur chaque carte (avec n'importe quels partenaires), classé une fois les 7 cartes réussies sans perte,
  sur la moyenne des 7. Points des 10 premiers comme le solo. Un seul classement coop par difficulté, quel que
  soit le nombre de chiens.

### Duel
- Deux équipes (rouge, bleu), un enclos chacune : 1 contre 1, 2 contre 2, ou 2 contre 1.
- Nombre impair de brebis (11, 13 à 4 joueurs) au milieu de la carte.
- Une brebis entrée dans un enclos y reste bloquée et rapporte 1 point à l'équipe de l'enclos.
- **Victoire : la première équipe qui a la majorité des brebis** (6 sur 11) gagne tout de suite.
- Sécurité : chrono de 5 min ; à la fin, l'équipe qui a le plus de brebis gagne (égalité possible).
- Pas de mines ni de loups en duel (sinon des brebis meurent et la majorité peut devenir impossible).
- Points de partie à plusieurs habituels du classement général (victoire 10, égalité 6, défaite 3).

## Technique

### Serveur en direct (nouveau)
Le jeu ne peut pas passer par les salles actuelles (le navigateur interroge le serveur toutes les quelques secondes :
trop lent pour un jeu d'action). Le VPS permet les WebSockets :

- Un petit serveur Node à part, **`ds-live`** (paquet `ws`), sur le port 3001, lancé par son propre service systemd.
  Caddy lui envoie `/ds-live/*` ; le reste va toujours à Next.js.
- **Le serveur fait foi** : il fait tourner la partie (`lib/dogshepherd/sim.ts`, le même moteur) à 30 pas par seconde,
  reçoit les commandes des joueurs (joystick, ouaf) et envoie l'état ~15 fois par seconde. Pas de triche possible
  sur le temps : pas besoin de rejeu à la fin comme en solo.
- Les navigateurs dessinent en interpolant entre deux états. **Son propre chien est prédit en local** (il répond tout
  de suite au joystick, puis se recale sur le serveur), sinon il traînerait de ~150 ms (serveur au Canada).
- Connexion : Next.js donne un **ticket** à usage unique (Redis, 30 s) à l'élève connecté ; `ds-live` l'échange
  contre son identité. Pas de deuxième système de connexion.
- Les salles vivent dans `ds-live` (en mémoire) ; leur liste est copiée dans Redis pour la page du jeu et
  l'espace formateur. Limite des salles d'élèves : la même que les autres jeux (5 par jeu).

### Moteur (`sim.ts`)
Il gère déjà une liste de chiens. À ajouter :
- commandes par chien (`step(g, inputs[])` les prend déjà), départs répartis devant l'entrée ;
- Coop : nombre de brebis selon le nombre de chiens ;
- Duel : plusieurs enclos (`pens` sur la carte, chacun avec son équipe), brebis bloquée dans l'enclos où elle entre,
  score par équipe, fin à la majorité ou au chrono ;
- tests : parties à plusieurs chiens, majorité, brebis bloquée, égalité au chrono.

### Affichage (`Play.tsx`)
- Caméra : zoom ~1,8 × centré sur son chien, bornée aux bords de la carte.
- Mini-carte en bas à droite : fond réduit, points pour les brebis, les chiens (couleur du joueur / de l'équipe),
  cadre de ce que montre la caméra.
- Nom (et couleur) au-dessus de chaque chien ; en duel, score des deux équipes en haut.
- Téléphone : mêmes commandes que le solo (paysage, joystick flottant, bouton Ouaf).

## Étapes
1. **Moteur** multi-chiens, Coop et Duel, avec tests (carte de duel provisoire : une carte actuelle avec un 2e
   enclos tracé à la main, sans nouvelle image).
2. **Serveur `ds-live`** : salles, tickets, boucle à 30 pas/s, envoi de l'état ; service systemd, Caddy, déploiement.
   Les réglages du VPS (Caddy, service) demandent `sudo` : script préparé, lancé par toi.
3. **Client** : salle d'attente (créer / rejoindre, choix du chien et de l'équipe, lancement par l'hôte),
   caméra, mini-carte, prédiction de son chien.
4. **Classement coop**, points du duel, espace formateur (salles en cours, temps coop).
5. **Cartes de duel** définitives (images à faire avec GPT, voir ci-dessous), puis réglages après des parties test.

## Cahier des charges des cartes de duel (images)
- Vue de dessus, même style que les 7 cartes actuelles (pack « dog-shipper »).
- **Plus grandes** que les cartes solo (la caméra suit le chien) : environ **1650 × 920 px**, format paysage.
- **Symétriques gauche / droite** : un enclos de chaque côté (clôture en bois, entrée tournée vers le centre),
  même distance au centre, mêmes obstacles en miroir pour que ce soit équitable.
- Centre dégagé (pré) où apparaissent les brebis, quelques obstacles entre le centre et les enclos
  (arbres, rochers, ruisseau avec passages) pour qu'il faille contourner.
- Arbres sur des calques séparés si on veut que les animaux passent derrière (comme les cartes actuelles).
- 2 ou 3 cartes pour commencer (ex. pré, alpage, bord de rivière).
