/**
 * Échecs : écran « Cheh Mr Louppe », le vainqueur fait la scuba dance.   node scripts/echecs-scuba.cjs
 * Sources ChatGPT (hors git), dans asets/echecs/, fond magenta :
 *   danse-reine.png, danse-roi.png : 4 poses sur une ligne ; perdant-roi.png, perdant-reine.png : le perdant derrière l'échiquier
 * Résultat : public/chess/victoire/scuba-blancs.webp et scuba-noirs.webp (animés, couleur du gagnant),
 *   et …-fixe.webp (une seule pose, pour qui a réduit les animations). Titre écrit avec la police Cooper Black (Windows).
 */
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/echecs");
const OUT = path.join(__dirname, "../public/chess/victoire");
const W = 1100, H = 825, TITLE = "Cheh Mr Louppe";
const raw = (buf, width, height) => sharp(buf, { raw: { width, height, channels: 4 } }).png().toBuffer();

/** Le fond magenta part, le contour perd sa teinte rose ; les dessins d'un seul tenant sont rangés en `cols` colonnes. */
async function cut(file, cols) {
  const { data, info: { width: w, height: h } } = await sharp(path.join(SRC, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h, rgba = Buffer.alloc(n * 4), bg = new Uint8Array(n), near = new Uint8Array(n);
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  const around = (i) => [i % w > 0 && i - 1, i % w < w - 1 && i + 1, i >= w && i - w, i < n - w && i + w].filter((x) => x !== false);
  let edge = [];
  for (let i = 0; i < n; i++) if (pink(i) > 170) { bg[i] = 1; edge.push(i); }
  for (let k = 0; k < 4; k++) edge = edge.flatMap((i) => around(i).filter((j) => !bg[j] && !near[j] && (near[j] = 1)));
  for (let i = 0; i < n; i++) {
    const a = bg[i] ? 0 : near[i] ? 1 - Math.max(0, pink(i)) / 255 : 1;
    for (const c of [0, 1, 2]) rgba[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((data[i * 3 + c] - (c === 1 ? 0 : 255 * (1 - a))) / a))) : 0;
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  const parts = Array.from({ length: cols }, () => Buffer.alloc(n * 4)), seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (seen[i] || bg[i]) continue;
    const blob = [i];
    seen[i] = 1;
    let sx = 0;
    for (let k = 0; k < blob.length; k++) {
      sx += blob[k] % w;
      for (const j of around(blob[k])) if (!seen[j] && !bg[j]) { seen[j] = 1; blob.push(j); }
    }
    if (blob.length < 60) continue;
    const part = parts[Math.floor((sx / blob.length / w) * cols)];
    for (const p of blob) rgba.copy(part, p * 4, p * 4, p * 4 + 4);
  }
  return { parts: await Promise.all(parts.map((p) => raw(p, w, h))), w, h };
}

/** Titre façon « Cheh Chloé » : lettres jaunes dansantes, gros contour noir, fin contour crème. */
async function title() {
  const size = 150, svg = (inner, w) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe23a"/><stop offset="1" stop-color="#f9ae00"/></linearGradient></defs><g font-family="Cooper Black" font-size="${size}" stroke-linejoin="round">${inner}</g></svg>`);
  let x = 40;
  const letters = [];
  for (const [i, ch] of [...TITLE].entries()) {
    if (ch === " ") { x += 44; continue; }
    const { info } = await sharp(svg(`<text x="60" y="200" fill="#000">${ch}</text>`, 320)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    const left = -info.trimOffsetLeft - 60; // blanc à gauche de la lettre
    letters.push({ ch, x: x - left, y: 200 + (i % 2 ? 7 : -5), r: i % 2 ? 3 : -3, mid: x + info.width / 2 });
    x += info.width + 9;
  }
  const w = Math.ceil(x + 40), layer = (attr) => letters.map((l) => `<text x="${l.x}" y="${l.y}" transform="rotate(${l.r} ${l.mid} 150)" ${attr}>${l.ch}</text>`).join("");
  const img = await sharp(svg(layer('fill="#fdf0e6" stroke="#fdf0e6" stroke-width="44"') + layer('fill="#1d0f0c" stroke="#1d0f0c" stroke-width="30"') + layer('fill="url(#g)" stroke="url(#g)" stroke-width="5"'), w)).png().toBuffer();
  return sharp(await sharp(img).trim({ threshold: 1 }).png().toBuffer()).resize({ width: 1080, height: 190, fit: "fill" }).png().toBuffer({ resolveWithObject: true });
}

/** `shift` : petit décalage de chaque pose, pour que les pieds ne glissent pas. */
async function scene(color, dancer, loser, shift, head) {
  const [{ parts: poses, w, h }, back] = await Promise.all([cut(dancer, 4), cut(loser, 1)]);
  const k = 0.84, cell = w / 4;
  const table = await sharp(back.parts[0]).resize({ width: Math.round(back.w * 0.65) }).png().toBuffer({ resolveWithObject: true });
  const cropped = await sharp(table.data).extract({ left: table.info.width - 1060, top: 0, width: 1060, height: table.info.height }).png().toBuffer();
  const frames = await Promise.all(poses.map(async (p, i) => {
    const body = await sharp(await sharp(p).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true }).then((t) => t.data)).png().toBuffer({ resolveWithObject: true });
    const { info } = await sharp(p).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    const x = -info.trimOffsetLeft - i * cell + shift[i], y = -info.trimOffsetTop;
    const small = await sharp(body.data).resize({ width: Math.round(body.info.width * k) }).png().toBuffer();
    return sharp({ create: { width: W, height: H, channels: 4, background: "#0000" } }).composite([
      { input: cropped, left: 40, top: H - table.info.height },
      { input: head.data, left: Math.round((W - head.info.width) / 2), top: 4 },
      { input: small, left: Math.round(24 + x * k), top: Math.round(H - 6 - (h - y) * k) },
    ]).png().toBuffer();
  }));
  const steps = [0, 1, 2, 1, 0, 1, 2, 3]; // main haut, milieu, bas, milieu… puis le pied levé
  const file = path.join(OUT, `scuba-${color}`);
  await sharp(steps.map((i) => frames[i]), { join: { animated: true } }).webp({ quality: 80, delay: steps.map((i) => (i === 3 ? 420 : 170)), loop: 0, effort: 6 }).toFile(`${file}.webp`);
  await sharp(frames[1]).webp({ quality: 86 }).toFile(`${file}-fixe.webp`);
  return frames;
}

(async () => {
  const head = await title();
  await Promise.all([
    scene("blancs", "danse-reine.png", "perdant-roi.png", [0, 60, 40, 50], head),
    scene("noirs", "danse-roi.png", "perdant-reine.png", [10, 60, 80, 40], head),
  ]);
  console.log("2 animations : faites");
})().catch((e) => { console.error(e); process.exit(1); });
