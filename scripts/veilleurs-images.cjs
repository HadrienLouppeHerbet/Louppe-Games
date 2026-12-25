/**
 * Les Veilleurs du Val : découpe les images faites avec ChatGPT.   node scripts/veilleurs-images.cjs
 * Sources (hors git, fond magenta), dans asets/veilleurs/ :
 *   accueil.png → public/games/veilleurs.webp, 560 × 560 comme les autres jeux
 *   creatures.png, heros.png, marche.png (4 × 4) → public/veilleurs/<dessin>.webp
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/veilleurs");
const PUB = path.join(__dirname, "../public");
const OUT = path.join(PUB, "veilleurs");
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

/** Planche de `cols` × `rows` dessins : chaque tache d'un seul tenant va dans la case où tombe son centre. */
async function sheet(file, cols, rows, names) {
  const { rgba, w, h } = await cut(file, true), n = w * h, seen = new Uint8Array(n), cells = Array.from({ length: cols * rows }, () => []);
  for (let i = 0; i < n; i++) {
    if (seen[i] || rgba[i * 4 + 3] < 60) continue;
    const blob = [i];
    seen[i] = 1;
    let sx = 0, sy = 0;
    for (let k = 0; k < blob.length; k++) {
      sx += blob[k] % w; sy += Math.floor(blob[k] / w);
      for (const j of around(blob[k], w, n)) if (!seen[j] && rgba[j * 4 + 3] >= 60) { seen[j] = 1; blob.push(j); }
    }
    if (blob.length <= 200) continue;
    const cell = (x, y) => Math.min(rows - 1, Math.floor((y / h) * rows)) * cols + Math.min(cols - 1, Math.floor((x / w) * cols));
    // deux dessins voisins collés par leur contour : on coupe à la limite des cases
    const parts = new Map();
    for (const p of blob) { const c = cell(p % w, Math.floor(p / w)); if (!parts.has(c)) parts.set(c, []); parts.get(c).push(p); }
    const big = [...parts].filter(([, p]) => p.length > (n / cols / rows) * 0.3);
    if (big.length > 1) for (const [c, p] of big) cells[c].push(p);
    else cells[cell(sx / blob.length, sy / blob.length)].push(blob);
  }
  for (const [i, name] of names.entries()) {
    if (!name) continue; // case en trop
    if (!cells[i].length) throw new Error(`${file} : rien dans la case ${i + 1} (${name})`);
    const one = Buffer.alloc(n * 4);
    for (const p of cells[i].flat()) rgba.copy(one, p * 4, p * 4, p * 4 + 4);
    await sharp(await image(one, w, h).png().toBuffer()).trim({ threshold: 1 }).resize({ width: 240, height: 240, fit: "inside" }).webp({ quality: 86 }).toFile(path.join(OUT, `${name}.webp`));
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const a = await cut("accueil.png", false);
  await sharp(await image(a.rgba, a.w, a.h).png().toBuffer()).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", "veilleurs.webp"));
  await sheet("creatures.png", 4, 4, ["puff", "soot", "whisper", "jingle", "creeper", "wolf", "bog", "scarecrow", "owl", "stag", "bear", "giant", "moon", "boss", "lantern", "fire"]);
  await sheet("heros.png", 4, 4, ["smith", "healer", "shepherd", "bee", "inventor", "teller", "village", "nut", "match", "hammer", "tisane", "crook", "honey", "gear", "tale", "torch"]);
  await sheet("marche.png", 4, 4, ["basket", "soup", "boots", "mirror", "lamp", "bell", "beacon", "hen", "hedgehog", "goat", "donkey", "fireflies", "hearten", "plan", "feast", "dawn"]);
  console.log("accueil, 48 dessins : faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
