# Modèles des engins (Grand Prix de la ferme)

Les engins, roues, conducteurs et chiens sont modélisés avec [Sculta](https://github.com/wrong-nebula/sculta), un outil libre qui tourne en local. Il ne fait pas partie du site : il sert seulement à fabriquer `components/kart/sculpted.ts`.

1. Dans un dossier à part : `npm install --ignore-scripts sculta-3d` (version utilisée : 0.5.1).
2. Changer les formes dans `engins.mjs`.
3. Depuis ce dossier : `SCULTA=<dossier à part>/node_modules/sculta-3d/bin/sculta.mjs node construire.mjs`, puis `node ranger.mjs`.
