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

- Nom de domaine **louppe-games.fr** acheté chez OVH.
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
   louppe-games.fr, www.louppe-games.fr {
       reverse_proxy localhost:3000
   }
   ```
4. **Redis installé sur le VPS** à la place d'Upstash (`@upstash/redis` à remplacer ou à adapter).
5. Next.js lancé en service (`npm run build` puis `npm start`) qui redémarre tout seul (systemd ou pm2).
6. Jeux actuels gardés tels quels (interrogation régulière) ; **WebSockets seulement pour les nouveaux jeux en direct**.

## Prochaines étapes

- [x] Mail d'OVH reçu : VPS `vps-e90da6c8.vps.ovh.ca`, IPv4 **148.113.255.197**, IPv6 `2607:5300:205:200::2fae`, utilisateur `ubuntu`.
- [ ] Zone DNS OVH (Noms de domaine → louppe-games.fr → Zone DNS) : **modifier** les enregistrements **A** de `louppe-games.fr` et `www.louppe-games.fr` vers l'IP du VPS (pas d'en ajouter à côté de ceux d'OVH par défaut ; supprimer un éventuel CNAME `www`).
- [x] Clé SSH : `~/.ssh/louppe_games_vps`, alias `ssh louppe-vps` dans `~/.ssh/config`.
- [x] Ubuntu 26.04, Node 22, Redis (127.0.0.1 seulement, appendonly), Caddy, pare-feu ufw (22, 80, 443).
- [x] Projet dans `/srv/louppe-games/app` (utilisateur `louppe`), compilé au commit 22b7261. Service `louppe-games.service` créé, **pas encore démarré ni activé**.
- [x] Caddyfile : `louppe-games.fr, www.louppe-games.fr { reverse_proxy localhost:3000 }` (l'ancien est dans `Caddyfile.orig`).
- [ ] Secrets dans `/etc/louppe-games/env` (`ssh -t louppe-vps sudo nano /etc/louppe-games/env`) : `ADMIN_PASSWORD`, `SESSION_SECRET` et `STUDENT_DATA_KEY` sont encore vides. Les valeurs Vercel n'ont pas pu être récupérées (09/12). `ADMIN_PASSWORD` doit être identique au mot de passe formateur actuel. `STUDENT_DATA_KEY` est indispensable seulement si elle existe sur Vercel (sinon les noms des élèves sont chiffrés avec le mot de passe formateur). Un `SESSION_SECRET` différent oblige seulement les élèves inscrits à se reconnecter.
- [ ] Démarrer le service (`sudo systemctl enable --now louppe-games`), vérifier le HTTPS, tester avec des données de test.
- [ ] Switch des données **à la fin**, quand personne ne joue : vider le Redis du VPS, remplir `KV_REST_API_URL`/`KV_REST_API_TOKEN`, copier Upstash vers le Redis local, effacer ces deux variables, puis donner la nouvelle adresse.
- [ ] Vérifier que le réseau de l'établissement laisse passer le site (ports 80/443).
