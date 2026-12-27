/**
 * L'Imposteur : commissariat, enveloppe et loupe faits avec ChatGPT.   node scripts/imposter-images.cjs
 * Sources (hors git) : asets/imposter/commissariat.png et objets.png (planche 3 × 2, fond magenta) → public/imposter/*.webp
 */
const path = require("node:path");
const sharp = require("sharp");
const { cut } = require("./magenta.cjs");

const SRC = path.join(__dirname, "../asets/imposter");
const OUT = path.join(__dirname, "../public/imposter");

(async () => {
  await sharp(path.join(SRC, "commissariat.png")).webp({ quality: 84 }).toFile(path.join(OUT, "commissariat.webp"));
  const sheet = await cut(path.join(SRC, "objets.png"));
  for (const [name, left, top] of [["loupe", 1024, 0], ["enveloppe", 512, 512]]) {
    const part = await sharp(sheet).extract({ left, top, width: 512, height: 512 }).png().toBuffer();
    await sharp(await sharp(part).trim({ threshold: 1 }).png().toBuffer()).resize(260).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`));
  }
})();
