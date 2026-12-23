/**
 * Mille Sillons : découpe les images faites avec ChatGPT.   node scripts/sillons-images.cjs
 * Sources (hors git), dans asets/sillons/ :
 *   accueil.png (fond magenta) → public/games/sillons.webp, 560 × 560 comme les autres jeux
 *   cartes.png (4 × 4 dessins sur fond magenta) → public/sillons/<sorte>.webp, tractor.webp, flag.webp
 *   fond.png → public/sillons/fond.webp
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/sillons");
const PUB = path.join(__dirname, "../public");
const OUT = path.join(PUB, "sillons");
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
  await sharp(await image(a.rgba, a.w, a.h).png().toBuffer()).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", "sillons.webp"));

  // la planche : chaque dessin (tache d'un seul tenant) va dans la case où tombe son centre
  const f = await cut("cartes.png", true), { rgba, w, h } = f, n = w * h, seen = new Uint8Array(n), cells = Array.from({ length: 16 }, () => []);
  for (let i = 0; i < n; i++) {
    if (seen[i] || rgba[i * 4 + 3] < 60) continue;
    const blob = [i];
    seen[i] = 1;
    let sx = 0, sy = 0;
    for (let k = 0; k < blob.length; k++) {
      sx += blob[k] % w; sy += Math.floor(blob[k] / w);
      for (const j of around(blob[k], w, n)) if (!seen[j] && rgba[j * 4 + 3] >= 60) { seen[j] = 1; blob.push(j); }
    }
    if (blob.length > 200) cells[Math.min(3, Math.floor((sy / blob.length / h) * 4)) * 4 + Math.min(3, Math.floor((sx / blob.length / w) * 4))].push(blob);
  }
  const NAMES = ["herd", "mud", "fuel", "tire", "engine", "dog", "planks", "can", "wheel", "tools", "convoy", "tank", "solid", "ace", "tractor", "flag"];
  for (const [i, name] of NAMES.entries()) {
    if (!cells[i].length) throw new Error(`cartes.png : rien dans la case ${i + 1} (${name})`);
    const one = Buffer.alloc(n * 4);
    for (const p of cells[i].flat()) rgba.copy(one, p * 4, p * 4, p * 4 + 4);
    await sharp(await image(one, w, h).png().toBuffer()).trim({ threshold: 1 }).resize({ width: 200, height: 200, fit: "inside" }).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`));
  }
  await sharp(path.join(SRC, "fond.png")).resize({ width: 1000, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(OUT, "fond.webp"));
  console.log("accueil, 16 dessins, fond : faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
