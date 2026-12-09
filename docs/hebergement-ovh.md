# Hébergement : passage de Vercel à un VPS OVH

État au 09/12/2026, à reprendre sur un autre PC.

## Reprendre sur un autre PC

1. `git fetch` puis `git checkout hebergement-vps` (ce travail n'est pas encore dans `main`).
2. La clé SSH `~/.ssh/louppe_games_vps` n'existe que sur le premier PC (elle ne doit **jamais** aller sur git). Deux possibilités :
   - copier `louppe_games_vps` et `louppe_games_vps.pub` à la main (clé USB) dans `~/.ssh/` du nouveau PC ;
   - ou créer une nouvelle clé (`ssh-keygen -t ed25519 -f ~/.ssh/louppe_games_vps`) et l'ajouter au VPS depuis le premier PC (à la fin de `~/.ssh/authorized_keys` de l'utilisateur `ubuntu`), ou via la console KVM du manager OVH.
3. Recréer l'alias dans `~/.ssh/config` :
   ```
   Host louppe-vps
       HostName 148.113.255.197
       User ubuntu
       IdentityFile ~/.ssh/louppe_games_vps
   ```
4. Tester : `ssh louppe-vps`, puis reprendre aux « Prochaines étapes » ci-dessous.

## Ce qui est fait

- Nom de domaine **louppe-games.com** acheté chez OVH.
- **VPS OVH** commandé : 2 vCores, 4 Go de RAM, situé **au Canada** (pas de stock en Europe au moment de la commande).
  - Latence depuis la France : environ 80 à 100 ms. Sans effet sur les jeux actuels, léger décalage possible pour un jeu en direct sur carte.
  - RGPD : légal (l'UE reconnaît le Canada comme pays protégeant correctement les données), mais un hébergement en France reste préférable à terme. Quand OVH aura du stock en Europe, migrer (environ 1 h ; seul l'enregistrement DNS change).

## Pourquoi quitter Vercel

- Les jeux fonctionnent aujourd'hui par **interrogation régulière** (`usePoll` dans `lib/client`) + **Upstash Redis**, car Vercel ne garde pas de connexion ouverte.
- Un VPS permet les **WebSockets** : nécessaires pour les futurs jeux en direct sur carte (élèves qui bougent ensemble), et plus légers pour le serveur.
- 2 vCores / 4 Go suffisent largement : l'affichage se fait sur les appareils des élèves ; Next.js + Redis + Caddy prennent moins de 1 Go.

## Plan d'installation convenu

1. Système : **Ubuntu 24.04 LTS** (à choisir à l'installation du VPS).
2. Connexion par **clé SSH** (ne jamais envoyer le mot de passe root dans une conversation).
3. **Caddy** devant Next.js : HTTPS automatique via Let's Encrypt. Le HTTPS est indispensable pour le bouton « Ajouter à l'écran d'accueil ».
   ```
   louppe-games.com, www.louppe-games.com {
       reverse_proxy localhost:3000
   }
   ```
4. **Redis installé sur le VPS** à la place d'Upstash (`@upstash/redis` à remplacer ou à adapter).
5. Next.js lancé en service (`npm run build` puis `npm start`) qui redémarre tout seul (systemd ou pm2).
6. Jeux actuels gardés tels quels (interrogation régulière) ; **WebSockets seulement pour les nouveaux jeux en direct**.

## Prochaines étapes

- [x] Mail d'OVH reçu : VPS `vps-e90da6c8.vps.ovh.ca`, IPv4 **148.113.255.197**, IPv6 `2607:5300:205:200::2fae`, utilisateur `ubuntu`.
- [x] (09/12, vérifié : louppe-games.com et www pointent vers 148.113.255.197) Zone DNS OVH (Noms de domaine → louppe-games.com → Zone DNS) : **modifier** les enregistrements **A** de `louppe-games.com` et `www.louppe-games.com` vers l'IP du VPS (pas d'en ajouter à côté de ceux d'OVH par défaut ; supprimer un éventuel CNAME `www`).
- [x] Clé SSH : `~/.ssh/louppe_games_vps`, alias `ssh louppe-vps` dans `~/.ssh/config`.
- [x] Ubuntu 26.04, Node 22, Redis (127.0.0.1 seulement, appendonly), Caddy, pare-feu ufw (22, 80, 443).
- [x] Projet dans `/srv/louppe-games/app` (utilisateur `louppe`), compilé au commit 22b7261. Service `louppe-games.service` créé, **pas encore démarré ni activé**.
- [x] Caddyfile : `louppe-games.com, www.louppe-games.com { reverse_proxy localhost:3000 }` (l'ancien est dans `Caddyfile.orig`).
- [ ] Secrets dans `/etc/louppe-games/env` (`ssh -t louppe-vps sudo nano /etc/louppe-games/env`) : encore vides. `ADMIN_PASSWORD` = **nouveau** mot de passe formateur au choix (l'ancien n'est plus connu : ce n'est plus un problème grâce à l'export ci-dessous). `SESSION_SECRET` et `STUDENT_DATA_KEY` = longues valeurs aléatoires (`openssl rand -hex 32`). Les élèves inscrits devront se reconnecter une fois.
- [ ] Démarrer le service (`sudo systemctl enable --now louppe-games`), vérifier le HTTPS, tester avec des données de test.
- [ ] Données **à la fin**, quand personne ne joue : sur l'ancien site (Vercel), Espace formateur → Sécurité → « Exporter les données » (fichier JSON, noms des élèves en clair) ; sur le nouveau site, même carte → importer le fichier (remplace toute la base et rechiffre les noms) ; **supprimer le fichier** ; puis donner la nouvelle adresse. Export/import ajoutés sur `main` le 09/12 (commit 7c1ebd5) ; l'export/vidage du Redis local (`localRedisKV` dans `lib/store.ts`) reste à vérifier sur le VPS.
- [ ] Vérifier que le réseau de l'établissement laisse passer le site (ports 80/443).
