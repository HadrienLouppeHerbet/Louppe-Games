/**
 * La rue des animaux : images du menu faites avec ChatGPT.   node scripts/animalerie-images.cjs
 * Sources (hors git), dans asets/animalerie/ :
 *   rue-medaillon.png (médaillon rond) → public/games/animalerie.webp, 560 × 560, coupé au bord noir du cercle
 *   rue-boite.png (scène pleine page) → public/games/boites/animalerie.webp, 400 × 400
 */
const path = require("node:path"), sharp = require("sharp");
const SRC = path.join(__dirname, "../asets/animalerie"), OUT = path.join(__dirname, "../public/games");
(async () => {
  // le bord noir : premier point sombre depuis chaque côté, au milieu de l'image
  const { data, info: { width: w, height: h } } = await sharp(path.join(SRC, "rue-medaillon.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const dark = (x, y) => { const i = (y * w + x) * 3; return data[i] + data[i + 1] + data[i + 2] < 120; };
  const cx0 = w >> 1, cy0 = h >> 1, find = (n, f) => { for (let i = 0; i < n; i++) if (f(i)) return i; return 0; };
  const l = find(w, (x) => dark(x, cy0)), r = w - 1 - find(w, (x) => dark(w - 1 - x, cy0)), t = find(h, (y) => dark(cx0, y)), b = h - 1 - find(h, (y) => dark(cx0, h - 1 - y));
  const side = Math.max(r - l, b - t) + 1, cut = await sharp(path.join(SRC, "rue-medaillon.png")).extract({ left: l, top: t, width: r - l + 1, height: b - t + 1 }).resize(560, 560, { fit: "fill" }).png().toBuffer();
  await sharp(cut).composite([{ input: Buffer.from('<svg width="560" height="560"><circle cx="280" cy="280" r="275.5" fill="none" stroke="#000" stroke-width="8"/></svg>') }, { input: Buffer.from('<svg width="560" height="560"><circle cx="280" cy="280" r="278.5"/></svg>'), blend: "dest-in" }]).webp({ quality: 88 }).toFile(path.join(OUT, "animalerie.webp"));
  await sharp(path.join(SRC, "rue-boite.png")).resize(400, 400).webp({ quality: 84 }).toFile(path.join(OUT, "boites/animalerie.webp"));
  console.log("médaillon", l, t, r, b, side, ": faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
