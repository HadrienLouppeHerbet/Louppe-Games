/**
 * Loup-Garou : décors et rôles faits avec ChatGPT.   node scripts/werewolf-images.cjs
 * Sources (hors git) : asets/werewolf/roles.png (planche 3 × 2, fond magenta), place.png et place-nuit.png → public/werewolf/*.webp
 */
const path = require("node:path");
const sharp = require("sharp");
const { cut } = require("./magenta.cjs");

const SRC = path.join(__dirname, "../asets/werewolf");
const OUT = path.join(__dirname, "../public/werewolf");

(async () => {
  const sheet = await cut(path.join(SRC, "roles.png"));
  for (const [name, left, top, height] of [["wolf", 0, 0, 500], ["villager", 512, 0, 500], ["seer", 1024, 0, 500], ["witch", 0, 502, 522], ["hunter", 507, 502, 522], ["girl", 1024, 502, 522]]) {
    const part = await sharp(sheet).extract({ left, top, width: 512, height }).png().toBuffer();
    await sharp(await sharp(part).trim({ threshold: 1 }).png().toBuffer()).resize({ height: 340 }).webp({ quality: 86 }).toFile(path.join(OUT, `${name}.webp`));
  }
  for (const [from, to] of [["place", "jour"], ["place-nuit", "nuit"]]) await sharp(path.join(SRC, `${from}.png`)).webp({ quality: 82 }).toFile(path.join(OUT, `${to}.webp`));
})();
