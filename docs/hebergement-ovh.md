# Hébergement : passage de Vercel à un VPS OVH

État au 09/12/2026, à reprendre sur un autre PC.

## Reprendre sur un autre PC

1. `git pull` sur `main` (la branche `hebergement-vps` est fusionnée dans `main` depuis le 09/12).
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
- [x] Projet dans `/srv/louppe-games/app` (utilisateur `louppe`), sur la branche **`main`**. Service `louppe-games` démarré et activé au démarrage.
- [x] Caddyfile : `louppe-games.com, www.louppe-games.com { reverse_proxy localhost:3000 }` (l'ancien est dans `Caddyfile.orig`). HTTPS Let's Encrypt OK.
- [x] Secrets dans `/etc/louppe-games/env` (lisible par root seulement) : `SESSION_SECRET` et `STUDENT_DATA_KEY` aléatoires ; `ADMIN_PASSWORD` = nouveau mot de passe formateur, à changer avec `ssh -t louppe-vps sudo louppe-mot-de-passe` (le `!` de Claude Code et `nano` ne marchent pas : passer par une fenêtre PowerShell).
- [x] Données (09/12 vers 19 h 30) : export depuis l'ancien site (Espace formateur → Sécurité → « Changer de serveur »), import sur le nouveau : 144 élèves, 17 classes, noms rechiffrés.
- [x] Ancien site Vercel : toutes les pages affichent « Louppe Games a déménagé » avec le lien (`middleware.ts`, actif seulement sur Vercel ; le formateur connecté garde l'accès).
- [x] Mentions légales et RGPD : hébergeur OVH SAS, serveur au Canada (Beauharnois), décision d'adéquation (`lib/legal.ts`). À vérifier : société facturante (OVH SAS ou OVH Hébergement Inc.).
- [ ] Vérifier que le réseau de l'établissement laisse passer le site (ports 80/443).
- [ ] Dans quelques semaines : arrêter le projet Vercel et la base Upstash.

## Mettre le site à jour après une modification

```
git push origin main
ssh louppe-vps 'cd /tmp && sudo -u louppe git -C /srv/louppe-games/app pull --ff-only && sudo -u louppe bash -c "cd /srv/louppe-games/app && npm ci && npm run build" && sudo systemctl restart louppe-games'
```
