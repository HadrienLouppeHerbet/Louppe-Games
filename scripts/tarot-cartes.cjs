/**
 * Tarot africain : découpe les planches faites avec ChatGPT (4 × 3 dessins, fond blanc) et l'illustration d'accueil.
 *   node scripts/tarot-cartes.cjs
 * Sources (hors git) : asets/tarot/planche-1.png, planche-2.png, accueil.png, tableau.png (fond de la table)
 * → public/tarot/<numéro>.webp (0 = l'Excuse, 1 à 21), coeur.webp, couronne.webp : 256 px, fond transparent, centrés ;
 *   public/games/tarot.webp : 560 px.
 * Chaque dessin est retrouvé par ses pixels reliés, puis rangé dans la case où est son centre : il peut dépasser un peu.
 * Fond : seul le blanc relié au bord de l'image devient transparent (le blanc des animaux reste).
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/tarot");
const PUB = path.join(__dirname, "../public");
const BG = 236, SOFT = 200, COLS = 4, ROWS = 3, SIZE = 256, INNER = 244;
const PLANCHES = {
  "planche-1.png": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  "planche-2.png": [13, 14, 15, 16, 17, 18, 19, 20, 21, 0, "coeur", "couronne"],
};

const around = (i, w, n) => {
  const x = i % w, out = [];
  if (x > 0) out.push(i - 1);
  if (x < w - 1) out.push(i + 1);
  if (i >= w) out.push(i - w);
  if (i < n - w) out.push(i + w);
  return out;
};

/** Image détourée (RGBA) et masque du fond. */
async function cutout(file) {
  const { data, info } = await sharp(path.join(SRC, file)).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, n = w * h;
  const light = (i) => Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  const bg = new Uint8Array(n), stack = [];
  const push = (i) => { if (!bg[i] && light(i) >= BG) { bg[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) push(x), push(n - w + x);
  for (let y = 0; y < h; y++) push(y * w), push(y * w + w - 1);
  while (stack.length) around(stack.pop(), w, n).forEach(push);
  const rgba = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    let a = bg[i] ? 0 : 255;
    if (a && light(i) > SOFT && around(i, w, n).some((j) => bg[j])) a = Math.max(0, Math.min(255, Math.round((255 * (BG - light(i))) / (BG - SOFT))));
    data.copy(rgba, i * 4, i * 3, i * 3 + 3);
    rgba[i * 4 + 3] = a;
  }
  return { rgba, bg, w, h, n };
}

async function planche(file, names) {
  const { rgba, bg, w, h, n } = await cutout(file);
  const seen = new Uint8Array(n);
  const cells = names.map(() => []);
  for (let s = 0; s < n; s++) {
    if (bg[s] || seen[s]) continue;
    const part = [s];
    seen[s] = 1;
    let sx = 0, sy = 0;
    for (let k = 0; k < part.length; k++) {
      const i = part[k];
      sx += i % w; sy += (i / w) | 0;
      for (const j of around(i, w, n)) if (!bg[j] && !seen[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length < 30) continue; // poussières
    const c = Math.floor((sx / part.length / w) * COLS), r = Math.floor((sy / part.length / h) * ROWS);
    cells[r * COLS + c].push(part);
  }
  for (const [k, parts] of cells.entries()) {
    const big = Math.max(0, ...parts.map((p) => p.length));
    if (big < 5000) throw new Error(`${file} : case ${k + 1} (${names[k]}) vide`);
    if (big > (n / names.length) * 0.95) throw new Error(`${file} : des dessins se touchent (case ${k + 1})`);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (const p of parts) for (const i of p) {
      const x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, out = Buffer.alloc(cw * ch * 4);
    for (const p of parts) for (const i of p) rgba.copy(out, (((i / w) | 0) - y0) * cw * 4 + ((i % w) - x0) * 4, i * 4, i * 4 + 4);
    const img = await sharp(out, { raw: { width: cw, height: ch, channels: 4 } }).resize(INNER, INNER, { fit: "contain", background: "#0000" }).png().toBuffer();
    const m = (SIZE - INNER) / 2;
    await sharp(img).extend({ top: m, bottom: m, left: m, right: m, background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "tarot", `${names[k]}.webp`));
  }
  console.log(file, "→", names.join(" "));
}

(async () => {
  fs.mkdirSync(path.join(PUB, "tarot"), { recursive: true });
  for (const [file, names] of Object.entries(PLANCHES)) await planche(file, names);
  const a = await cutout("accueil.png");
  await sharp(a.rgba, { raw: { width: a.w, height: a.h, channels: 4 } }).png().toBuffer()
    .then((b) => sharp(b).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 86 }).toFile(path.join(PUB, "games", "tarot.webp")));
  console.log("accueil → games/tarot.webp");
  await sharp(path.join(SRC, "tableau.png")).webp({ quality: 82 }).toFile(path.join(PUB, "tarot", "tableau.webp"));
  console.log("tableau → tarot/tableau.webp");
})().catch((e) => { console.error(e.message); process.exit(1); });
