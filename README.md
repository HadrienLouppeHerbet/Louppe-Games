# Louppe Games

Plateforme de jeux de classe en ligne (Next.js, hébergée sur Vercel).

La page d'accueil est une page de connexion à deux onglets :
- **Élève** : prénom + nom → choisit un jeu → rejoint une salle (son nom sert de pseudo ;
  s'il ferme l'onglet, il retrouve sa place en rejoignant à nouveau).
- **Formateur** : mot de passe (`ADMIN_PASSWORD`) ou code à 6 chiffres d'une appli
  d'authentification (Google/Microsoft Authenticator…), à activer dans **Espace formateur → Sécurité**.
  Protection anti-force brute : 8 essais ratés par IP / 30 au total par 15 min.

## Jeux

### 🕵️ The Imposter (anglais)
1. Le prof crée une salle (nom, nombre de places, options).
2. Les élèves la rejoignent avec un pseudo. Quand la salle est pleine, la partie démarre
   (ou le prof la lance à la main, 4 joueurs minimum).
3. Tous les joueurs reçoivent le même mot, sauf l'imposteur.
4. Chacun donne un indice dans l'ordre imposé par l'appli (écrit ou à l'oral).
5. Vote : si l'imposteur est éliminé, les joueurs gagnent. Sinon, on continue.
   S'il ne reste que 3 joueurs, l'imposteur gagne. En cas d'égalité, personne n'est éliminé.

Options : indices écrits ou oraux ; l'imposteur reçoit rien / la catégorie / un mot proche
(dans ce dernier cas, il ne sait pas qu'il est l'imposteur) ; liste de mots personnalisée
(`mot ; mot proche ; catégorie`, une ligne par mot).

Côté prof : voir le mot et l'imposteur, passer le tour d'un élève absent, clore le vote,
éliminer / retirer un joueur, rejouer avec un nouveau mot, **vue projection** (`?tv=1`).

### 🐺 Loup-Garou
1. Le formateur crée un ou plusieurs villages (5 à 20 joueurs + 1 maître du jeu), choisit le nombre
   de loups et les rôles spéciaux (Voyante, Sorcière, Chasseur, Petite fille).
2. Tant qu'il n'y a pas de maître du jeu (MJ), chaque élève qui rejoint voit « Es-tu le maître du jeu ? ».
   Le premier qui répond oui devient MJ ; les suivants rejoignent directement comme joueurs.
3. Quand le village est complet et qu'un MJ est là, les rôles sont distribués (carte secrète sur chaque téléphone).
4. Le MJ suit sa console : texte à lire à voix haute, puis il enregistre les choix de la nuit
   (voyante → loups → sorcière). La voyante reçoit sa vision en privé, la sorcière voit la victime.
5. Le jour : annonce des morts, vote de chaque joueur sur son téléphone, le MJ valide l'élimination.
   Le Chasseur tire en mourant. Fin : plus de loups → village ; loups ≥ autres → loups.
Le formateur peut agir à la place du MJ, le retirer, ou mener lui-même la partie depuis son espace.

### 🤠 Le Dernier Wagon (3 à 7 joueurs)
Jeu de programmation : chaque manche, chaque bandit choisit en secret 3 cartes (Avancer, Étage,
Demi-tour, Tir, + options Réflexe et Cheval), puis les cartes sont révélées une à une (une toutes
les 2,6 s, synchronisé pour tous). En fin de manche, le dernier wagon se détache. Dernier bandit à
bord = vainqueur ; sinon, à la locomotive, le plus de butins. Conventions de règles documentées en
tête de `lib/train/logic.ts`. Le formateur peut programmer au hasard pour les retardataires.

### 👑 Rami Royal (2 à 7 joueurs)
Rami en 11 manches (3 → 13 cartes), 5 familles (♠ ♥ ♣ ♦ ☾), 6 jokers + joker tournant
(la valeur distribuée). Les joueurs piochent / défaussent ; le serveur calcule automatiquement
la meilleure combinaison de chaque main (aide affichée, conseil de défausse, sortie validée).
Pénalités : valeur faciale, V/D/R = 11/12/13, joker de manche 20, joker 50. Nombre de manches réglable.

Ces deux jeux reprennent des mécaniques de jeux du commerce avec un nom et un habillage originaux.

## Déployer sur Vercel

1. Pousser ce dossier sur GitHub, puis **Add New → Project** sur vercel.com et l'importer.
2. Dans le projet Vercel : **Storage → Create / Marketplace → Upstash for Redis** (offre gratuite),
   le connecter au projet. Les variables `KV_REST_API_URL` / `KV_REST_API_TOKEN`
   (ou `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`) sont ajoutées automatiquement.
3. **Settings → Environment Variables** : ajouter `ADMIN_PASSWORD` = ton mot de passe prof.
4. Redéployer (Deployments → Redeploy).

> Sans Redis, l'appli utilise une mémoire locale : OK sur ton PC, mais **pas** en ligne.

Les salles s'effacent automatiquement 24 h après leur dernière activité.
Les élèves interrogent le serveur toutes les 1,5 s (pause quand l'onglet est caché).
Avec l'offre gratuite d'Upstash (~500 000 requêtes/mois), compte environ 40 000 requêtes
par heure de jeu pour une classe de 25.

## En local

```bash
npm install
npm run dev        # http://localhost:3000 — mot de passe prof : admin
npm test           # tests des règles du jeu
```

## Ajouter un jeu

1. Déclarer le jeu dans `lib/games.ts`.
2. Logique pure dans `lib/<jeu>/logic.ts` (voir `lib/imposter/` comme modèle).
3. API dans `app/api/<jeu>/…`, pages élève dans `app/<jeu>/`, page prof dans `app/admin/<jeu>/`.
