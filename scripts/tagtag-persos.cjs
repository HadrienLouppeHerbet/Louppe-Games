/**
 * Tag-Tag, personnages : prépare les planches du jeu à partir du pack fourni
 * (asets/jeu-du-chat/personnages/Personnages, tiré de Tag-Tag-Personnages.zip).
 *   node scripts/tagtag-persos.cjs
 * → public/tag-tag/persos/{masculin,feminin}-{couleur}.webp et chat.webp : 8 lignes (directions) × 4 images de course,
 *   cases de 128 px, pieds en (64, 120) ; portraits (pose « bas », recadrée) dans public/tag-tag/persos/portraits/.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/jeu-du-chat/personnages/Personnages");
const OUT = path.join(__dirname, "../public/tag-tag/persos");
const CELL = 128;
const COLORS = ["rouge", "bleu", "vert", "jaune", "violet", "orange", "rose", "cyan"];

async function sheet(src, name) {
  await sharp(src)
    .resize(CELL * 4, CELL * 8)
    .webp({ quality: 84, alphaQuality: 90 })
    .toFile(path.join(OUT, name + ".webp"));
  // portrait : 2e image de la ligne « bas », sans les marges transparentes
  const meta = await sharp(src).metadata();
  const c = meta.width / 4;
  const pose = await sharp(src).extract({ left: c, top: 0, width: c, height: c }).png().toBuffer();
  await sharp(pose).trim().resize({ height: 112 }).webp({ quality: 86, alphaQuality: 90 }).toFile(path.join(OUT, "portraits", name + ".webp"));
}

(async () => {
  fs.mkdirSync(path.join(OUT, "portraits"), { recursive: true });
  await sheet(path.join(SRC, "Chat-HD/chat.png"), "chat");
  for (const model of ["masculin", "feminin"])
    for (const color of COLORS) await sheet(path.join(SRC, "Joueurs-HD", model, "couleurs", color + ".webp"), `${model}-${color}`);
  console.log("ok", fs.readdirSync(OUT).length, "fichiers");
})();
