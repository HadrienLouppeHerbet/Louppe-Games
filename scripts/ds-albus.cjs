/**
 * Dog Shepherd, chien « Albus » (Jack Russell) : découpe la planche faite avec ChatGPT en images du jeu.
 *   node scripts/ds-albus.cjs
 * Source : asets/dog-shepherd/albus_planche.png (hors git), 5 colonnes (arrêt + 4 images de course) × 4 lignes
 * (sud, ouest, est, nord), fond blanc.
 * → public/dog-shepherd/sprites/jack_russell/{direction}_{arret|mouvement_0N}.webp, cases de 192 px comme les autres chiens :
 *   pattes sur la ligne 175, centré, mais à SMALL (75 %) de la taille des autres chiens (Albus est plus petit ; ses
 *   réglages de jeu, eux, sont les mêmes). Une seule échelle pour les deux profils (ouest, est) et une pour face et dos
 *   (sud, nord), prises sur les poses à l'arrêt : le chien ne change pas de taille en tournant ni en courant.
 * Fond : seul le blanc relié au bord de la case devient transparent (le pelage blanc reste), bord adouci.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/dog-shepherd/albus_planche.png");
const OUT = path.join(__dirname, "../public/dog-shepherd/sprites/jack_russell");
const DIRS = ["sud", "ouest", "est", "nord"];
const FRAMES = ["arret", "mouvement_01", "mouvement_02", "mouvement_03", "mouvement_04"];
const CELL = 192;
const FEET = 175;
const CENTER = 96;
/** taille des autres chiens à l'arrêt (mesurée sur leurs images) : longueur de profil, hauteur de face / de dos */
const SIDE_LEN = 112;
const FRONT_H = 130;
const SMALL = 0.75;
/** blanc du fond : au-dessus de ce seuil (sur les 3 couleurs) ; entre SOFT et BG, bord à demi transparent */
const BG = 238;
const SOFT = 205;

/** Détoure une case : renvoie RGBA et la boîte du chien. */
function cutout(rgb, w, h) {
  const n = w * h;
  const light = new Uint8Array(n);
  for (let i = 0; i < n; i++) light[i] = Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  // remplissage depuis les bords : le fond est le clair relié au bord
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
      // pixel clair au contact du fond : bord adouci
      const x = i % w;
      const touches = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (i >= w && bg[i - w]) || (i < n - w && bg[i + w]);
      if (touches && light[i] > SOFT) a = Math.round(255 * (BG - light[i]) / (BG - SOFT));
    }
    out[i * 4] = rgb[i * 3];
    out[i * 4 + 1] = rgb[i * 3 + 1];
    out[i * 4 + 2] = rgb[i * 3 + 2];
    out[i * 4 + 3] = Math.max(0, Math.min(255, a));
    if (a > 60) {
      const x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  return { rgba: out, box: { x0, y0, x1, y1 } };
}

async function main() {
  const img = sharp(SRC).removeAlpha();
  const { width: W, height: H } = await img.metadata();
  const raw = await img.raw().toBuffer();
  const cw = W / 5, ch = H / 4;
  fs.mkdirSync(OUT, { recursive: true });
  const rows = [];
  for (let r = 0; r < 4; r++) {
    const cells = [];
    for (let c = 0; c < 5; c++) {
      const left = Math.round(c * cw), top = Math.round(r * ch);
      const w = Math.round((c + 1) * cw) - left, h = Math.round((r + 1) * ch) - top;
      const rgb = Buffer.alloc(w * h * 3);
      for (let y = 0; y < h; y++) raw.copy(rgb, y * w * 3, ((top + y) * W + left) * 3, ((top + y) * W + left + w) * 3);
      const cut = cutout(rgb, w, h);
      const b = cut.box;
      if (b.x1 < 0) throw new Error(`case vide : ligne ${r + 1}, colonne ${c + 1}`);
      if (b.x0 <= 1 || b.y0 <= 1 || b.x1 >= w - 2 || b.y1 >= h - 2) console.warn(`attention : le chien touche le bord (ligne ${r + 1}, colonne ${c + 1})`);
      cells.push({ ...cut, w, h });
    }
    rows.push(cells);
  }
  // échelles d'après les poses à l'arrêt : moyenne des deux profils, moyenne de face et de dos
  const still = (r) => rows[r][0].box;
  const len = (r) => still(r).x1 - still(r).x0 + 1;
  const tall = (r) => still(r).y1 - still(r).y0 + 1;
  const sideScale = (SIDE_LEN * SMALL) / ((len(1) + len(2)) / 2);
  const frontScale = (FRONT_H * SMALL) / ((tall(0) + tall(3)) / 2);
  for (let r = 0; r < 4; r++) {
    const cells = rows[r];
    const scale = r === 1 || r === 2 ? sideScale : frontScale;
    for (let c = 0; c < 5; c++) {
      const { rgba, box, w, h } = cells[c];
      const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1;
      const sw = Math.max(1, Math.round(bw * scale)), sh = Math.max(1, Math.round(bh * scale));
      const dog = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
        .extract({ left: box.x0, top: box.y0, width: bw, height: bh })
        .resize(sw, sh, { kernel: "lanczos3" })
        .png()
        .toBuffer();
      const left = Math.round(CENTER - sw / 2), top = FEET + 1 - sh;
      if (left < 0 || top < 0 || left + sw > CELL) throw new Error(`trop grand pour la case : ${DIRS[r]} ${FRAMES[c]}`);
      await sharp({ create: { width: CELL, height: CELL, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: dog, left, top }])
        .webp({ quality: 86, alphaQuality: 90 })
        .toFile(path.join(OUT, `${DIRS[r]}_${FRAMES[c]}.webp`));
    }
    console.log(`${DIRS[r]} : échelle ${scale.toFixed(3)}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
