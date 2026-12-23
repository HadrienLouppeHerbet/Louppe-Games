/**
 * Images des catégories de l'accueil : découpe la planche faite avec ChatGPT.   node scripts/categories-images.cjs
 * Source (hors git) : asets/categories/planche.png (3 × 2 autocollants ronds, fond magenta)
 * → public/games/cat-{favoris,cartes,plateau,ambiance,action,seul}.webp, 560 × 560 comme les jeux
 * Chaque autocollant est retrouvé par ses pixels reliés, puis rangé dans la case où est son centre.
 */
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/categories/planche.png");
const OUT = path.join(__dirname, "../public/games");
const NAMES = ["favoris", "cartes", "plateau", "ambiance", "action", "seul"];
const around = (i, w, n) => [i % w > 0 && i - 1, i % w < w - 1 && i + 1, i >= w && i - w, i < n - w && i + w].filter((x) => x !== false);

(async () => {
  const { data, info: { width: w, height: h } } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h, rgba = Buffer.alloc(n * 4), bg = new Uint8Array(n), stack = [];
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  const push = (i) => { if (!bg[i] && pink(i) > 150) { bg[i] = 1; stack.push(i); } };
  for (let i = 0; i < n; i++) if (i < w || i >= n - w || i % w === 0 || i % w === w - 1) push(i);
  while (stack.length) around(stack.pop(), w, n).forEach(push);
  // contour (4 pixels) : on retire la teinte rose
  let edge = [...bg.keys()].filter((i) => bg[i]);
  const near = new Uint8Array(n);
  for (let k = 0; k < 4; k++) edge = edge.flatMap((i) => around(i, w, n).filter((j) => !bg[j] && !near[j] && (near[j] = 1)));
  for (let i = 0; i < n; i++) {
    const p = near[i] ? Math.max(0, pink(i)) : 0, a = bg[i] ? 0 : 1 - p / 255;
    for (const c of [0, 1, 2]) rgba[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((data[i * 3 + c] - (c === 1 ? 0 : 255 * (1 - a))) / a))) : 0;
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  const seen = new Uint8Array(n), cells = NAMES.map(() => []);
  for (let s = 0; s < n; s++) {
    if (bg[s] || seen[s]) continue;
    const part = [s];
    seen[s] = 1;
    let sx = 0, sy = 0;
    for (let k = 0; k < part.length; k++) {
      sx += part[k] % w; sy += (part[k] / w) | 0;
      for (const j of around(part[k], w, n)) if (!bg[j] && !seen[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length > 60) cells[Math.floor((sy / part.length / h) * 2) * 3 + Math.floor((sx / part.length / w) * 3)].push(part);
  }
  for (const [k, parts] of cells.entries()) {
    const big = Math.max(0, ...parts.map((p) => p.length));
    if (big < n / 30 || big > n / 5) throw new Error(`case ${k + 1} (${NAMES[k]}) : autocollant introuvable ou collé à un autre`);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (const p of parts) for (const i of p) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, out = Buffer.alloc(cw * ch * 4);
    for (const p of parts) for (const i of p) rgba.copy(out, (((i / w) | 0) - y0) * cw * 4 + ((i % w) - x0) * 4, i * 4, i * 4 + 4);
    await sharp(out, { raw: { width: cw, height: ch, channels: 4 } }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(OUT, `cat-${NAMES[k]}.webp`));
  }
  console.log("6 images de catégories : faites");
})().catch((e) => { console.error(e.message); process.exit(1); });
