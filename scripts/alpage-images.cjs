/**
 * Terres d'Alpage : découpe les planches faites avec ChatGPT.
 *   node scripts/alpage-images.cjs
 * Sources (hors git), dans asets/alpage/ :
 *   terrains.png (3 × 2 carrés, bandes blanches) → public/alpage/terrain-0…5.webp
 *   icones.png   (4 × 3 dessins, fond blanc)     → ressources, loup, cartes
 *   pieces.png   (4 × 3 dessins, fond vert)      → hameau-0…3, village-0…3, chemin-0…3
 *   fond.png → public/alpage/fond.webp ; accueil-2.png (fond magenta) → public/games/alpage.webp, 560 × 560 comme les autres jeux
 * Chaque dessin est retrouvé par ses pixels reliés, puis rangé dans la case où est son centre.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/alpage");
const PUB = path.join(__dirname, "../public");
const OUT = path.join(PUB, "alpage");
const ICONS = ["bois", "argile", "laine", "ble", "fer", "loup", "carte-dog", "carte-feast", "carte-paths", "carte-harvest", "carte-fair", null];
const PIECES = ["hameau", "village", "chemin"].flatMap((p) => [0, 1, 2, 3].map((c) => `${p}-${c}`));

const read = (file) => sharp(path.join(SRC, file)).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const around = (i, w, n) => {
  const x = i % w, out = [];
  if (x > 0) out.push(i - 1);
  if (x < w - 1) out.push(i + 1);
  if (i >= w) out.push(i - w);
  if (i < n - w) out.push(i + w);
  return out;
};

/** Fond blanc : seul le blanc relié au bord part, avec un bord adouci. */
function cutWhite(data, w, n) {
  const light = (i) => Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  const bg = new Uint8Array(n), stack = [], rgba = Buffer.alloc(n * 4);
  const push = (i) => { if (!bg[i] && light(i) >= 236) { bg[i] = 1; stack.push(i); } };
  for (let i = 0; i < n; i++) if (i < w || i >= n - w || i % w === 0 || i % w === w - 1) push(i);
  while (stack.length) around(stack.pop(), w, n).forEach(push);
  for (let i = 0; i < n; i++) {
    data.copy(rgba, i * 4, i * 3, i * 3 + 3);
    rgba[i * 4 + 3] = bg[i] ? 0 : light(i) > 200 && around(i, w, n).some((j) => bg[j]) ? Math.max(0, Math.round((255 * (236 - light(i))) / 36)) : 255;
  }
  return rgba;
}
/** Fond vert : plus un pixel est vert, plus il est transparent ; le vert restant est retiré des contours. */
function cutGreen(data, n) {
  const rgba = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], m = Math.max(r, b);
    const a = Math.max(0, Math.min(1, 1 - (g - m - 12) / 170));
    rgba[i * 4] = r; rgba[i * 4 + 1] = Math.min(g, m); rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = a < 0.12 ? 0 : Math.round(255 * a);
  }
  return rgba;
}

async function sheet(file, names, green) {
  const { data, info: { width: w, height: h } } = await read(file);
  const n = w * h, rgba = green ? cutGreen(data, n) : cutWhite(data, w, n);
  const seen = new Uint8Array(n), cells = names.map(() => []);
  for (let s = 0; s < n; s++) {
    if (!rgba[s * 4 + 3] || seen[s]) continue;
    const part = [s];
    seen[s] = 1;
    let sx = 0, sy = 0;
    for (let k = 0; k < part.length; k++) {
      const i = part[k];
      sx += i % w; sy += (i / w) | 0;
      for (const j of around(i, w, n)) if (rgba[j * 4 + 3] && !seen[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length < 60) continue; // poussières
    cells[Math.floor((sy / part.length / h) * 3) * 4 + Math.floor((sx / part.length / w) * 4)].push(part);
  }
  for (const [k, parts] of cells.entries()) {
    if (!names[k]) continue;
    const big = Math.max(0, ...parts.map((p) => p.length));
    if (big < 3000) throw new Error(`${file} : case ${k + 1} (${names[k]}) vide`);
    if (big > (n / 12) * 0.95) throw new Error(`${file} : des dessins se touchent (case ${k + 1})`);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (const p of parts) for (const i of p) {
      const x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, out = Buffer.alloc(cw * ch * 4);
    for (const p of parts) for (const i of p) rgba.copy(out, (((i / w) | 0) - y0) * cw * 4 + ((i % w) - x0) * 4, i * 4, i * 4 + 4);
    const img = sharp(out, { raw: { width: cw, height: ch, channels: 4 } });
    // un chemin garde sa forme allongée ; le reste tient dans un carré
    await (names[k].startsWith("chemin") ? img.resize({ width: 192 }) : img.resize(192, 192, { fit: "contain", background: "#0000" })).webp({ quality: 88 }).toFile(path.join(OUT, `${names[k]}.webp`));
  }
  console.log(file, "→", names.filter(Boolean).join(" "));
}

/** Terrains : les bandes blanches (lignes et colonnes presque toutes blanches) délimitent les carrés. */
async function terrains() {
  const { data, info: { width: w, height: h } } = await read("terrains.png");
  const white = (x, y) => { const i = (y * w + x) * 3; return Math.min(data[i], data[i + 1], data[i + 2]) > 235; };
  const runs = (len, other, at) => {
    const out = [];
    let start = -1;
    for (let i = 0; i <= len; i++) {
      let c = 0;
      if (i < len) for (let j = 0; j < other; j += 2) c += at(i, j) ? 1 : 0;
      const full = i < len && c < (other / 2) * 0.9;
      if (full && start < 0) start = i;
      if (!full && start >= 0) { if (i - start > len / 8) out.push([start, i]); start = -1; }
    }
    return out;
  };
  const xs = runs(w, h, (i, j) => white(i, j)), ys = runs(h, w, (i, j) => white(j, i));
  if (xs.length !== 3 || ys.length !== 2) throw new Error(`terrains.png : ${xs.length} × ${ys.length} carrés trouvés au lieu de 3 × 2`);
  for (const [r, [y0, y1]] of ys.entries()) for (const [c, [x0, x1]] of xs.entries())
    await sharp(path.join(SRC, "terrains.png")).extract({ left: x0 + 5, top: y0 + 5, width: x1 - x0 - 10, height: y1 - y0 - 10 }).resize(320, 320, { fit: "cover" }).webp({ quality: 84 }).toFile(path.join(OUT, `terrain-${r * 3 + c}.webp`));
  console.log("terrains.png → terrain-0…5");
}

/** Image du jeu : le magenta relié au bord part ; sur le contour, on retire la teinte rose. */
async function accueil() {
  const { data, info: { width: w, height: h } } = await read("accueil-2.png");
  const n = w * h, rgba = Buffer.alloc(n * 4), bg = new Uint8Array(n), stack = [];
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  const push = (i) => { if (!bg[i] && pink(i) > 150) { bg[i] = 1; stack.push(i); } };
  for (let i = 0; i < n; i++) if (i < w || i >= n - w || i % w === 0 || i % w === w - 1) push(i);
  while (stack.length) around(stack.pop(), w, n).forEach(push);
  // les pixels mélangés au fond, jusqu'à 4 pixels du bord
  let edge = [...bg.keys()].filter((i) => bg[i]);
  const near = new Uint8Array(n);
  for (let k = 0; k < 4; k++) edge = edge.flatMap((i) => around(i, w, n).filter((j) => !bg[j] && !near[j] && (near[j] = 1)));
  for (let i = 0; i < n; i++) {
    const p = near[i] ? Math.max(0, pink(i)) : 0, a = bg[i] ? 0 : 1 - p / 255;
    // couleur d'origine = pixel moins la part de magenta
    for (const c of [0, 1, 2]) rgba[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((data[i * 3 + c] - (c === 1 ? 0 : 255 * (1 - a))) / a))) : 0;
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  const cut = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  await sharp(cut).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", "alpage.webp"));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await terrains();
  await sheet("icones.png", ICONS, false);
  await sheet("pieces.png", PIECES, true);
  await sharp(path.join(SRC, "fond.png")).webp({ quality: 80 }).toFile(path.join(OUT, "fond.webp"));
  await accueil();
  console.log("fond, accueil : faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
