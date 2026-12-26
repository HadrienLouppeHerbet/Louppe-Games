/**
 * Petit Bac : plateau télé, buzzer et chronomètre faits avec ChatGPT.   node scripts/petitbac-images.cjs
 * Sources (hors git) : asets/petitbac/plateau.png et objets.png (planche 3 × 2, fond magenta) → public/petitbac/*.webp
 */
const path = require("node:path");
const sharp = require("sharp");
const { cut } = require("./magenta.cjs");

const SRC = path.join(__dirname, "../asets/petitbac");
const OUT = path.join(__dirname, "../public/petitbac");

(async () => {
  await sharp(path.join(SRC, "plateau.png")).webp({ quality: 84 }).toFile(path.join(OUT, "plateau.webp"));
  const sheet = await cut(path.join(SRC, "objets.png"));
  for (const [name, left, top] of [["buzzer", 0, 0], ["chrono", 1024, 512]]) {
    const part = await sharp(sheet).extract({ left, top, width: 512, height: 512 }).png().toBuffer();
    await sharp(await sharp(part).trim({ threshold: 1 }).png().toBuffer()).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`));
  }
})();
