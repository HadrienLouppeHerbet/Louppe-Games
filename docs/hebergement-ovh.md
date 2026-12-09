# Hébergement : passage de Vercel à un VPS OVH

État au 09/12/2026, à reprendre sur un autre PC.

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
- [ ] Zone DNS OVH (Noms de domaine → louppe-games.fr → Zone DNS) : enregistrement **A** pour `louppe-games.fr` et pour `www.louppe-games.fr` vers l'IP du VPS.
- [ ] Créer une clé SSH sur le PC et l'ajouter au serveur.
- [ ] Installer Node.js, Redis, Caddy ; déployer le projet ; vérifier le HTTPS.
- [ ] Remplacer Upstash par le Redis local ; tester tous les jeux.
- [ ] Vérifier que le réseau de l'établissement laisse passer le site (ports 80/443).
