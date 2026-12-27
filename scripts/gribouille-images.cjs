/**
 * Gribouille : palissade, ruban adhésif et bombes de peinture faits avec ChatGPT.   node scripts/gribouille-images.cjs
 * Sources (hors git) : asets/gribouille/palissade.png et objets.png (planche 3 × 2, fond magenta) → public/gribouille/*.webp
 * bombes.webp : une bombe par couleur du jeu (lib/gribouille/drawing.ts), dans le même ordre ; la gomme est une éponge.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { cut } = require("./magenta.cjs");

const SRC = path.join(__dirname, "../asets/gribouille");
const OUT = path.join(__dirname, "../public/gribouille");
const COLORS = JSON.parse(fs.readFileSync(path.join(__dirname, "../lib/gribouille/drawing.ts"), "utf8").match(/COLORS = (\[.*?\])/)[1]);
const CELL = 128, W = 116, H = 224;

(async () => {
  await sharp(path.join(SRC, "palissade.png")).webp({ quality: 84 }).toFile(path.join(OUT, "palissade.webp"));
  const sheet = await cut(path.join(SRC, "objets.png"));
  // l'éponge : un peu à droite de sa case, pour ne pas prendre un bout du béret
  const part = async (left, top, width = 512) => sharp(await sharp(sheet).extract({ left, top, width, height: 512 }).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer();
  await sharp(await part(0, 512)).resize(260).webp({ quality: 88 }).toFile(path.join(OUT, "scotch.webp"));
  const can = await sharp(await part(1024, 0)).resize(W, H, { fit: "fill" }).ensureAlpha().raw().toBuffer();
  const cans = await Promise.all(COLORS.map(async (hex, k) => {
    if (k === 1) return { input: await sharp(await part(552, 0, 472)).resize(118).png().toBuffer(), left: CELL * k + 5, top: 30 };
    const n = parseInt(hex.slice(1), 16), rgb = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (k === 0 ? 48 : v)), px = Buffer.from(can);
    for (let i = 0; i < W * H * 4; i += 4) {
      const grey = (can[i] + can[i + 1] + can[i + 2]) / 3;
      if (grey > 60) for (const c of [0, 1, 2]) px[i + c] = Math.min(255, Math.round(rgb[c] * Math.min(1, (grey - 40) / 160) + (grey > 225 ? 70 : 0)));
    }
    return { input: await sharp(px, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), left: CELL * k + 6, top: 0 };
  }));
  await sharp({ create: { width: CELL * COLORS.length, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cans).webp({ quality: 88 }).toFile(path.join(OUT, "bombes.webp"));
})();
