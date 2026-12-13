/**
 * Fond d'hiver du site : images des étoiles et de la neige (components/WinterScene.tsx, app/globals.css).
 *   node scripts/winter-sky.cjs
 * → public/winter/etoiles-{a,b}.webp : étoiles fixes (deux moitiés : la seconde scintille par la transparence de l'image entière)
 *   public/winter/neige-{loin,pres}.webp : flocons, motifs qui se raccordent parfaitement (haut/bas et gauche/droite),
 *   que la page fait glisser du haut vers le bas en boucle (une seule image déplacée : presque rien à calculer).
 * Tirage pseudo-aléatoire fixe : relancer le script redonne les mêmes images.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const OUT = path.join(__dirname, "..", "public", "winter");

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Disque doux (bord estompé par un dégradé, sans flou calculé dans la page). */
const dot = (x, y, r, o) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="url(#g)" opacity="${o.toFixed(2)}"/>`;

/** Motif répétable : chaque point proche d'un bord est redessiné de l'autre côté pour un raccord sans couture. */
function tile(w, h, n, rnd, size, opacity) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = size(rnd), o = opacity(rnd);
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) parts.push(dot(x + dx, y + dy, r, o));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
${parts.join("\n")}</svg>`;
}

async function write(name, svg) {
  await sharp(Buffer.from(svg)).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(OUT, name));
  console.log(name, fs.statSync(path.join(OUT, name)).size, "octets");
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // étoiles : petites, nettes, sur un motif de 600 × 400 px
  const st = seeded(42);
  await write("etoiles-a.webp", tile(600, 400, 22, st, (r) => 0.8 + r() * 1.4, (r) => 0.55 + r() * 0.45));
  await write("etoiles-b.webp", tile(600, 400, 14, st, (r) => 0.9 + r() * 1.6, (r) => 0.7 + r() * 0.3));
  // neige : au loin, petits flocons serrés ; de près, flocons plus gros et plus rares (ils tomberont plus vite)
  const sn = seeded(7);
  await write("neige-loin.webp", tile(300, 300, 26, sn, (r) => 1.2 + r() * 1.3, (r) => 0.45 + r() * 0.35));
  await write("neige-pres.webp", tile(420, 420, 14, sn, (r) => 2.4 + r() * 2.2, (r) => 0.6 + r() * 0.35));
})();
