# Modèles des engins (Grand Prix de la ferme)

- `formes.mjs` : les formes de base (carrosserie, garde-boue, règle, crayon, conducteur, chien…).
- `engins.mjs` : les huit engins, la roue, le chien d'attelage et la queue du kart toutou.
- `construire.mjs` : range les pièces, calcule l'ombre des recoins et écrit `components/kart/sculpted.ts`.

Après un changement : `node scripts/kart-engins/construire.mjs` (rien à installer en plus).

Les couleurs sont dans `components/kart/vehicles.ts`, les dessins (« MFR », graduations…) dans `components/kart/decals.ts`, les caractéristiques dans `lib/kart/sim.ts`.
