/**
 * Mission Codée : décor et personnages faits avec ChatGPT.   node scripts/codes-images.cjs
 * Sources (hors git) : asets/codes/persos.png (planche 2 × 2, fond magenta) et toits.png → public/codes/*.webp
 */
const path = require("node:path");
const sharp = require("sharp");
const { cut } = require("./magenta.cjs");

const SRC = path.join(__dirname, "../asets/codes");
const OUT = path.join(__dirname, "../public/codes");

(async () => {
  const sheet = await cut(path.join(SRC, "persos.png")), half = 627;
  for (const [name, left, top, height] of [["chef0", 0, 0, 480], ["chef1", half, 0, 480], ["tete0", 0, 640, 200], ["tete1", half, 640, 200]]) {
    const part = await sharp(sheet).extract({ left, top, width: half, height: Math.min(626, 1254 - top) }).png().toBuffer();
    await sharp(await sharp(part).trim({ threshold: 1 }).png().toBuffer()).resize({ height }).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`));
  }
  await sharp(path.join(SRC, "toits.png")).webp({ quality: 84 }).toFile(path.join(OUT, "toits.webp"));
})();
