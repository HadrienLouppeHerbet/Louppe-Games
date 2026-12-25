/**
 * Alerte au Val : découpe les images faites avec ChatGPT.   node scripts/alerte-images.cjs
 * Sources (hors git, fond magenta), dans asets/alerte/ :
 *   accueil.png → public/games/alerte.webp, 560 × 560 comme les autres jeux
 *   plateau.png → public/alerte/val.webp (les lieux de lib/alerte/data.ts sont placés dessus, en %)
 *   metiers.png (3 × 2), objets.png (4 × 3) → public/alerte/<dessin>.webp
 *   dangers.png (5 images × 4 dangers) → public/alerte/danger-<danger>.webp, bande de 5 cases de 200
 *   bulletins.png (2 × 2 scènes séparées par du magenta) → public/alerte/ev-<bulletin>.webp
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { cut, image, around, sheet, scenes } = require("./veilleurs-images.cjs");

const SRC = path.join(__dirname, "../asets/alerte"), PUB = path.join(__dirname, "../public"), OUT = path.join(PUB, "alerte");
const src = (f) => path.join(SRC, f);

/** Bandes animées : chaque image est calée sur le bas du personnage, pour qu'il ne saute pas sur le côté. */
async function strips(file, cols, names, cell = 200) {
  const { rgba, w, h } = await cut(src(file), true), n = w * h, rows = names.length, seen = new Uint8Array(n), cells = Array.from({ length: cols * rows }, () => []);
  for (let i = 0; i < n; i++) {
    if (seen[i] || rgba[i * 4 + 3] < 60) continue;
    const b = [i];
    seen[i] = 1;
    for (let k = 0; k < b.length; k++) for (const j of around(b[k], w, n)) if (!seen[j] && rgba[j * 4 + 3] >= 60) { seen[j] = 1; b.push(j); }
    if (b.length < 40) continue;
    let sx = 0, sy = 0;
    for (const p of b) { sx += p % w; sy += Math.floor(p / w); }
    cells[Math.min(rows - 1, Math.floor((sy / b.length / h) * rows)) * cols + Math.min(cols - 1, Math.floor((sx / b.length / w) * cols))].push(b);
  }
  for (const [r, name] of names.entries()) {
    const frames = cells.slice(r * cols, (r + 1) * cols).map((blobs, i) => {
      if (!blobs.length) throw new Error(`${name} : image ${i + 1} introuvable`);
      const main = blobs.reduce((a, b) => (b.length > a.length ? b : a)), box = (l, f) => l.reduce(([a, z], p) => [Math.min(a, f(p)), Math.max(z, f(p))], [1e9, -1]);
      const [y0, y1] = box(main, (p) => Math.floor(p / w)), [x0, x1] = box(main.filter((p) => Math.floor(p / w) > y1 - (y1 - y0) * 0.35), (p) => p % w);
      return { px: blobs.flat(), cx: Math.round((x0 + x1) / 2), y1 };
    });
    let half = 0, up = 0, down = 0;
    for (const f of frames) for (const p of f.px) { half = Math.max(half, Math.abs((p % w) - f.cx)); up = Math.max(up, f.y1 - Math.floor(p / w)); down = Math.max(down, Math.floor(p / w) - f.y1); }
    const size = Math.max(half * 2 + 3, up + down + 3), top = Math.round((size - up - down) / 2) + up, strip = Buffer.alloc(size * cols * size * 4);
    frames.forEach((f, i) => { for (const p of f.px) rgba.copy(strip, ((Math.floor(p / w) - f.y1 + top) * size * cols + i * size + (p % w) - f.cx + (size >> 1)) * 4, p * 4, p * 4 + 4); });
    await sharp(await image(strip, size * cols, size).png().toBuffer()).resize(cell * cols, cell).webp({ quality: 84 }).toFile(path.join(OUT, `danger-${name}.webp`));
    console.log(name, size);
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const a = await cut(src("accueil.png"), false);
  await sharp(await image(a.rgba, a.w, a.h).png().toBuffer()).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", "alerte.webp"));
  await sharp(src("plateau.png")).webp({ quality: 72 }).toFile(path.join(OUT, "val.webp"));
  await sheet(src("metiers.png"), 3, 2, ["pompier", "meca", "agro", "veto", "macon", "facteur"], OUT);
  await sheet(src("objets.png"), 4, 3, ["outil-feu", "outil-eau", "outil-plante", "outil-bete", "helico", "repit", "renfort", "colis", "chantier", "poste", "victoire", "defaite"], OUT);
  await strips("dangers.png", 5, ["feu", "eau", "plante", "bete"]);
  await scenes(src("bulletins.png"), 2, 2, ["alerte", "tempete", "accalmie", "deborde"], path.join(OUT, "ev-"));
})().catch((e) => { console.error(e.message); process.exit(1); });
