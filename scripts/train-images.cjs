/**
 * Le Dernier Wagon : canyon, pont, wagon et locomotive ouverts faits avec ChatGPT.   node scripts/train-images.cjs
 * Sources (hors git) : asets/train/{canyon,pont,wagon,locomotive}.png (fond magenta sauf le canyon) → public/train/*.webp
 * pont.webp : une travée qui se répète, d'un poteau au suivant ; pont-casse.webp : le bout effondré, à partir du dernier poteau.
 */
const path = require("node:path");
const sharp = require("sharp");
const { cut } = require("./magenta.cjs");

const src = (f) => path.join(__dirname, "../asets/train", `${f}.png`), out = (f) => path.join(__dirname, "../public/train", `${f}.webp`);
const trim = async (buf) => sharp(await sharp(buf).trim({ threshold: 1 }).png().toBuffer());
const part = (buf, left, top, width, height) => sharp(buf).extract({ left, top, width, height }).png().toBuffer();
const clear = (width, height) => sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });

(async () => {
  await sharp(src("canyon")).webp({ quality: 84 }).toFile(out("canyon"));

  // wagon rétréci : trois tranches gardées (bord gauche, milieu avec la lanterne, bord droit)
  const wagon = await (await trim(await cut(src("wagon")))).resize({ width: 640, withoutEnlargement: true }).png().toBuffer();
  const { width: w, height: h } = await sharp(wagon).metadata();
  let x = 0;
  const slices = [];
  for (const [a, b] of [[0, .245], [.4, .6], [.755, 1]]) {
    const l = Math.round(a * w), n = Math.min(w - l, Math.round((b - a) * w));
    slices.push({ input: await part(wagon, l, 0, n, h), left: x, top: 0 });
    x += n;
  }
  await clear(x, h).composite(slices).webp({ quality: 90 }).toFile(out("wagon"));

  await (await trim(await cut(src("locomotive")))).resize({ width: 960 }).webp({ quality: 88 }).toFile(out("locomotive"));

  // pont : un étage de croisillons (de FIXE en FIXE + ETAGE) est répété vers le bas pour les grands écrans
  const pont = await (await trim(await cut(src("pont")))).png().toBuffer(), W = (await sharp(pont).metadata()).width;
  const P0 = 632, P1 = 925, FIXE = 118, ETAGE = 277, N = 5, H = FIXE + ETAGE * N;
  const stack = async (left, width) => Promise.all(Array.from({ length: N }, async (_, i) => ({ input: await part(pont, left, FIXE, width, ETAGE), left: 0, top: FIXE + ETAGE * i })));
  await clear(P1 - P0, H).composite([{ input: await part(pont, P0, 0, P1 - P0, FIXE), left: 0, top: 0 }, ...await stack(P0, P1 - P0)]).webp({ quality: 88 }).toFile(out("pont"));
  const post = 44;
  await clear(W - P1, H).composite([...(await stack(P1, post)), { input: await part(pont, P1, 0, W - P1, FIXE + ETAGE), left: 0, top: 0 }, { input: await part(pont, P1 + 66, FIXE + ETAGE, W - P1 - 66, 190), left: 66, top: FIXE + ETAGE }])
    .webp({ quality: 88 }).toFile(out("pont-casse"));
})();
