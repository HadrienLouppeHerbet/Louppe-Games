/**
 * Président : découpe les images faites avec ChatGPT.   node scripts/president-images.cjs
 * Sources (hors git), dans asets/president/ :
 *   accueil.png (fond magenta) → public/games/president.webp, 560 × 560 comme les autres jeux
 *   figures.png (3 bustes sur fond magenta : valet, dame, roi) → public/president/{valet,dame,roi}.webp
 *   fond.png → public/president/fond.webp
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/president");
const PUB = path.join(__dirname, "../public");
const OUT = path.join(PUB, "president");
const around = (i, w, n) => [i % w > 0 && i - 1, i % w < w - 1 && i + 1, i >= w && i - w, i < n - w && i + w].filter((x) => x !== false);

/** Le magenta part (partout si `holes`, sinon seulement s'il est relié au bord) ; sur le contour, on retire la teinte rose. */
async function cut(file, holes) {
  const { data, info: { width: w, height: h } } = await sharp(path.join(SRC, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h, rgba = Buffer.alloc(n * 4), bg = new Uint8Array(n), stack = [];
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  const push = (i) => { if (!bg[i] && pink(i) > 150) { bg[i] = 1; stack.push(i); } };
  for (let i = 0; i < n; i++) if (holes ? pink(i) > 215 : i < w || i >= n - w || i % w === 0 || i % w === w - 1) push(i);
  while (stack.length) around(stack.pop(), w, n).forEach(push);
  let edge = [...bg.keys()].filter((i) => bg[i]);
  const near = new Uint8Array(n);
  for (let k = 0; k < 4; k++) edge = edge.flatMap((i) => around(i, w, n).filter((j) => !bg[j] && !near[j] && (near[j] = 1)));
  for (let i = 0; i < n; i++) {
    const p = near[i] ? Math.max(0, pink(i)) : 0, a = bg[i] ? 0 : 1 - p / 255;
    for (const c of [0, 1, 2]) rgba[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((data[i * 3 + c] - (c === 1 ? 0 : 255 * (1 - a))) / a))) : 0;
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  return { rgba, w, h };
}
const image = (rgba, width, height) => sharp(rgba, { raw: { width, height, channels: 4 } });

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const a = await cut("accueil.png", false);
  await sharp(await image(a.rgba, a.w, a.h).png().toBuffer()).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", "president.webp"));

  // les bustes : bandes de colonnes non vides
  const f = await cut("figures.png", true), bands = [];
  for (let x = 0, start = -1; x <= f.w; x++) {
    let c = 0;
    if (x < f.w) for (let y = 0; y < f.h; y++) c += f.rgba[(y * f.w + x) * 4 + 3] > 40 ? 1 : 0;
    if (c > 2 && start < 0) start = x;
    if (c <= 2 && start >= 0) { if (x - start > f.w / 8) bands.push([start, x]); start = -1; }
  }
  if (bands.length !== 3) throw new Error(`figures.png : ${bands.length} personnages trouvés au lieu de 3`);
  const sheet = await image(f.rgba, f.w, f.h).png().toBuffer();
  for (const [i, name] of ["valet", "dame", "roi"].entries()) {
    const one = await sharp(sheet).extract({ left: bands[i][0], top: 0, width: bands[i][1] - bands[i][0], height: f.h }).png().toBuffer();
    await sharp(one).trim({ threshold: 1 }).resize({ width: 240, height: 260, fit: "inside" }).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`));
  }
  await sharp(path.join(SRC, "fond.png")).resize({ width: 1000, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(OUT, "fond.webp"));
  console.log("accueil, valet, dame, roi, fond : faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
