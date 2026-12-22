# Hébergement : passage de Vercel à un VPS OVH

État au 09/12/2026, à reprendre sur un autre PC. **Depuis le 22/12/2026, le site est sur un nouveau VPS en France**
(voir « Déménagement vers la France » ci-dessous) : l'adresse de l'alias `louppe-vps` change, le reste est identique.

## Déménagement vers la France (22/12/2026)

- Nouveau VPS OVH : `vps-115ca26e.vps.ovh.net`, IPv4 **51.77.145.123**, IPv6 `2001:41d0:404:200::acd4`, utilisateur
  `ubuntu`, centre de données de **Strasbourg**. 4 vCores, 8 Go de RAM, Ubuntu 26.04.
- Installé comme l'ancien : Node 22, Redis (127.0.0.1, appendonly), Caddy, ufw (22, 80, 443), utilisateur `louppe`,
  `/srv/louppe-games/{app,build,current}`, services `louppe-games` et `ds-live`, même Caddyfile, `louppe-mot-de-passe`.
  Connexion SSH par clé seulement (mot de passe coupé dans `/etc/ssh/sshd_config.d/10-louppe.conf`).
- Secrets `/etc/louppe-games/env` recopiés de l'ancien serveur (mêmes `SESSION_SECRET`, `STUDENT_DATA_KEY`,
  `ADMIN_PASSWORD` : sessions, noms chiffrés et mot de passe formateur inchangés), sans les lignes Upstash.
- Données : copie de la base Redis entière (fichier RDB de l'ancien chargé sur le nouveau), pas l'export du site.
  Attention : avec `appendonly yes`, Redis lit l'AOF et ignore le RDB au démarrage ; démarrer sans AOF, puis
  `CONFIG SET appendonly yes` pour le reconstruire depuis les données chargées.
- Mentions légales et confidentialité : serveur en France, plus de transfert hors de l'Union européenne.
- Alias SSH sur le PC : `louppe-vps` = nouveau serveur, `louppe-vps-ca` = ancien (Canada), à supprimer quand il sera rendu.
- Ancien VPS Canada (148.113.255.197) : gardé quelques jours en secours, puis à résilier dans le manager OVH.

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

Toujours vérifier d'abord sur le PC : `npm test`, `npx tsc --noEmit`, `npm run build`. Puis :

```
git push origin main
ssh louppe-vps 'sudo bash -s' < scripts/deploy-vps.sh
```

Le script (`scripts/deploy-vps.sh`) construit la nouvelle version **à côté** du site en ligne : deux dossiers qui
alternent (`/srv/louppe-games/app` et `/srv/louppe-games/build`), et le raccourci `/srv/louppe-games/current` vers
celui qui est en ligne. Si la construction échoue, le site en ligne n'est pas touché. Sinon, bascule et redémarrage
(coupure de quelques secondes).

Revenir à la version précédente (instantané) : `ssh louppe-vps 'sudo bash -s -- --retour' < scripts/deploy-vps.sh`

**Ne plus construire directement dans le dossier en ligne** (ancienne commande `git pull && npm ci && npm run build`
dans `app/`) : le 09/12/2026, ça a mélangé l'ancienne et la nouvelle version, le cache de pages
(`.next/server/route-cache`) a gardé des pages qui demandaient des fichiers disparus, et le classement et les salles
ne chargeaient plus. Remède si ça se reproduit : arrêter le service, supprimer `.next/server/route-cache` du dossier
en ligne, redémarrer.
