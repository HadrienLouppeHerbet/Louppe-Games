/**
 * Avatars : nouveaux chiens faits avec ChatGPT (planches de 2 × 2 chiens, fond blanc), découpés et calés comme les autres.
 *   node scripts/avatar-chiens.cjs
 * Sources (hors git) : asets/avatars-chiens/<planche>.png, rangées dans PLANCHES ci-dessous (ordre : haut gauche,
 * haut droite, bas gauche, bas droite ; null = case ignorée).
 * → public/avatar-animaux/animaux/<id>.webp, 512 px, fond transparent, calé comme les chiens existants :
 *   haut de HEIGHT px au plus (HAT_HEIGHT pour les races, qui portent des chapeaux ; WIDTH de large), pattes sur la ligne FEET, centré.
 * Fond : seul le blanc relié au bord de la case devient transparent (le pelage blanc reste), bord adouci.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/avatars-chiens");
const OUT = path.join(__dirname, "../public/avatar-animaux/animaux");
const SIZE = 512;
const FEET = 479;
const HEIGHT = 465;
/** races (avec chapeaux) : un peu plus petites, pour laisser de la place au-dessus de la tête aux grands chapeaux */
const HAT_HEIGHT = 425;
const WIDTH = 420;
const BG = 236;
const SOFT = 200;

const PLANCHES = {
  "races-1.png": ["golden-retriever", "berger-australien", "staffordshire", "cocker"],
  "races-2.png": ["malinois", "labrador-sable", "berger-americain", "cavalier-king-charles"],
  "races-3.png": ["berger-allemand", "teckel", "chien-samourai", "chien-astronaute"],
  "themes.png": ["chien-sorcier", "chien-pandora", "chien-fatalis", "chien-fee"],
};
const only = process.argv.slice(2);

/** Détoure une case : RGBA et boîte du chien. */
function cutout(rgb, w, h) {
  const n = w * h;
  const light = new Uint8Array(n);
  for (let i = 0; i < n; i++) light[i] = Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  const bg = new Uint8Array(n);
  const stack = [];
  const push = (i) => {
    if (!bg[i] && light[i] >= BG) {
      bg[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) push(x), push((h - 1) * w + x);
  for (let y = 0; y < h; y++) push(y * w), push(y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < n - w) push(i + w);
  }
  const out = Buffer.alloc(n * 4);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < n; i++) {
    let a = 255;
    if (bg[i]) a = 0;
    else {
      const x = i % w;
      const touches = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (i >= w && bg[i - w]) || (i < n - w && bg[i + w]);
      if (touches && light[i] > SOFT) a = Math.round((255 * (BG - light[i])) / (BG - SOFT));
    }
    a = Math.max(0, Math.min(255, a));
    out[i * 4] = rgb[i * 3];
    out[i * 4 + 1] = rgb[i * 3 + 1];
    out[i * 4 + 2] = rgb[i * 3 + 2];
    out[i * 4 + 3] = a;
    if (a > 60) {
      const x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  return { rgba: out, box: { x0, y0, x1, y1 } };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [file, ids] of Object.entries(PLANCHES)) {
    const src = path.join(SRC, file);
    if (!fs.existsSync(src)) continue;
    const img = sharp(src).removeAlpha();
    const { width: W, height: H } = await img.metadata();
    const raw = await img.raw().toBuffer();
    for (let k = 0; k < 4; k++) {
      const id = ids[k];
      if (!id || (only.length && !only.includes(id))) continue;
      const left = Math.round(((k % 2) * W) / 2), top = Math.round((Math.floor(k / 2) * H) / 2);
      const w = Math.round((((k % 2) + 1) * W) / 2) - left, h = Math.round(((Math.floor(k / 2) + 1) * H) / 2) - top;
      const rgb = Buffer.alloc(w * h * 3);
      for (let y = 0; y < h; y++) raw.copy(rgb, y * w * 3, ((top + y) * W + left) * 3, ((top + y) * W + left + w) * 3);
      const { rgba, box } = cutout(rgb, w, h);
      if (box.x1 < 0) throw new Error(`case vide : ${id}`);
      if (box.x0 <= 1 || box.y0 <= 1 || box.x1 >= w - 2 || box.y1 >= h - 2) console.warn(`attention : ${id} touche le bord de sa case`);
      const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1;
      const scale = Math.min((file.startsWith("races") && !id.startsWith("chien-") ? HAT_HEIGHT : HEIGHT) / bh, WIDTH / bw);
      const sw = Math.round(bw * scale), sh = Math.round(bh * scale);
      const dog = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
        .extract({ left: box.x0, top: box.y0, width: bw, height: bh })
        .resize(sw, sh, { kernel: "lanczos3" })
        .png()
        .toBuffer();
      await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: dog, left: Math.round(SIZE / 2 - sw / 2), top: FEET + 1 - sh }])
        .webp({ quality: 88, alphaQuality: 95 })
        .toFile(path.join(OUT, `${id}.webp`));
      console.log(`${id} : ${sw} × ${sh}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
