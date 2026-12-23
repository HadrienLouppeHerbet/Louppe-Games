/**
 * Échecs, thème « Statues de pierre » : découpe les 2 planches faites avec ChatGPT.   node scripts/echecs-statues.cjs
 * Sources (hors git), dans asets/echecs/ : statues-w.png et statues-b.png, fond magenta, 3 × 2 : roi, dame, tour / fou, cavalier, pion
 * Résultat : public/chess/sets/statues/<couleur><pièce>.webp, 256 × 256, toutes à la même échelle, posées sur la même ligne.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/echecs");
const OUT = path.join(__dirname, "../public/chess/sets/statues");
const PIECES = ["k", "q", "r", "b", "n", "p"];
const SIZE = 256, TALL = 246, FOOT = 251; // hauteur du roi, ligne du bas

async function sheet(color) {
  const { data, info: { width: w, height: h } } = await sharp(path.join(SRC, `statues-${color}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h, bg = new Uint8Array(n), rgba = Buffer.alloc(n * 4);
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  const around = (i) => [i % w > 0 && i - 1, i % w < w - 1 && i + 1, i >= w && i - w, i < n - w && i + w].filter((x) => x !== false);
  // la pierre n'a pas de rose : tout ce qui est rose est du fond, le contour garde une transparence
  for (let i = 0; i < n; i++) {
    const p = Math.max(0, pink(i)), a = p > 190 ? 0 : p < 18 ? 1 : 1 - p / 255;
    bg[i] = a < 0.25 ? 1 : 0;
    for (const c of [0, 1, 2]) rgba[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((data[i * 3 + c] - (c === 1 ? 0 : 255 * (1 - a))) / a))) : 0;
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  // chaque tache d'un seul tenant va dans la case de son centre
  const cells = PIECES.map(() => []), seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (seen[i] || bg[i]) continue;
    const blob = [i];
    seen[i] = 1;
    let sx = 0, sy = 0;
    for (let k = 0; k < blob.length; k++) {
      sx += blob[k] % w; sy += Math.floor(blob[k] / w);
      for (const j of around(blob[k])) if (!seen[j] && !bg[j]) { seen[j] = 1; blob.push(j); }
    }
    if (blob.length > 400) cells[Math.floor((sy / blob.length / h) * 2) * 3 + Math.floor((sx / blob.length / w) * 3)].push(blob);
  }
  const parts = await Promise.all(cells.map(async (blobs, i) => {
    if (blobs.length !== 1) throw new Error(`statues-${color}.png : ${blobs.length} dessins dans la case ${i + 1} (${PIECES[i]})`);
    const one = Buffer.alloc(n * 4);
    for (const p of blobs[0]) for (const j of [p, ...around(p)]) rgba.copy(one, j * 4, j * 4, j * 4 + 4);
    return sharp(await sharp(one, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
  }));
  const scale = TALL / Math.max(...parts.map((p) => p.info.height));
  for (const [i, p] of parts.entries()) {
    const small = await sharp(p.data).resize({ height: Math.round(p.info.height * scale) }).png().toBuffer({ resolveWithObject: true });
    await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: "#0000" } })
      .composite([{ input: small.data, left: Math.round((SIZE - small.info.width) / 2), top: FOOT - small.info.height }])
      .webp({ quality: 88 }).toFile(path.join(OUT, `${color}${PIECES[i]}.webp`));
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await Promise.all(["w", "b"].map(sheet));
  console.log("12 pièces : faites");
})().catch((e) => { console.error(e.message); process.exit(1); });
