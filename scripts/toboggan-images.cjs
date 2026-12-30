/**
 * Splash Toboggan : découpe les images faites avec ChatGPT.   node scripts/toboggan-images.cjs
 * Sources (hors git), dans asets/splash-toboggan/ :
 *   06-personnages-hommes-femmes.png, 07-personnages-animaux.png (planches validées, fond de piscine) → public/toboggan/face-<nageur>.webp
 *   dos-humains.png, dos-animaux.png (4 × 3, fond magenta) → dos-<nageur>.webp
 *   obstacles.png (4 × 2, fond magenta) → obstacle-<carte>.webp et piece.webp ; decors.png (7 × 2, fond magenta) → decor-<carte>-1|2.webp
 *   chocs/<nageur>.png (5 × 3, fond magenta : choc de face, à gauche, à droite) → choc-<nageur>.webp
 *   sols/<carte>.png (vu du dessus) → sol-<carte>.webp ; petits-decors.png (7 × 2, fond magenta) → petit-<carte>-1|2.webp
 *   fond-<carte>.png (panorama) → fond-<carte>.webp (dans le jeu) et carte-<carte>.webp (vignette)
 *   08-icone-du-jeu.png → public/games/toboggan.webp ; boite.png → public/games/boites/toboggan.webp
 */
const path = require("node:path"), fs = require("node:fs"), sharp = require("sharp");
const { cut } = require("./magenta.cjs");
const SRC = path.join(__dirname, "../asets/splash-toboggan"), PUB = path.join(__dirname, "../public"), OUT = path.join(PUB, "toboggan");
const MAPS = ["piscine", "jungle", "pirates", "banquise", "volcan", "neon", "espace"], NONE = "#0000";
const HUMANS = ["h1", "h2", "h3", "h4", "h5", "h6", "f1", "f2", "f3", "f5", "f4", "f6"];
const ANIMALS = ["canard", "grenouille", "labrador", "chat", "loutre", "manchot", "capybara", "crocodile", "vache", "requin", "axolotl", "dragon"];
/** nageurs qui ont du rose ou du violet, à ne pas confondre avec le fond */
const ROSY = ["h4", "h6", "f3", "f4", "f5", "f6", "crocodile", "vache", "axolotl"];
const src = (f) => path.join(SRC, f), raw = (x) => sharp(x).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const save = (img, name, w, h, quality = 86) => img.resize(w, h, { fit: "inside", withoutEnlargement: true }).webp({ quality }).toFile(path.join(OUT, `${name}.webp`));

/** Les morceaux d'un dessin détouré : { size, box, own } (own : numéro du morceau de chaque point). */
function parts(data, w, h) {
  const own = new Int32Array(w * h), list = [];
  for (let i = 0; i < w * h; i++) {
    if (own[i] || data[i * 4 + 3] < 40) continue;
    const id = list.length + 1, stack = [i], p = { id, size: 0, x0: w, y0: h, x1: 0, y1: 0 };
    own[i] = id;
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j / w) | 0;
      p.size++; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y);
      for (const [k, ok] of [[j - 1, x > 0], [j + 1, x < w - 1], [j - w, y > 0], [j + w, y < h - 1]]) if (ok && !own[k] && data[k * 4 + 3] >= 40) { own[k] = id; stack.push(k); }
    }
    list.push(p);
  }
  return { own, list };
}
/** cut(), sans les trous que la découpe fait dans un dessin violet ou rose (la planète, les néons) : seul le magenta pur est du fond. */
async function unhole(file) {
  const { data: was } = await raw(file), { data, info: { width: w, height: h } } = await raw(await cut(file)), n = w * h, seen = new Uint8Array(n), rose = (j) => Math.min(was[j * 4], was[j * 4 + 2]) - was[j * 4 + 1];
  // le magenta du fond varie un peu d'une planche à l'autre : on le lit dans les coins
  const full = Math.min(238, ...[0, w - 1, n - w, n - 1].map(rose).filter((x) => x > 200).map((x) => x - 14));
  for (let i = 0; i < n; i++) {
    if (seen[i] || data[i * 4 + 3] > 250) continue;
    const zone = [i]; let pure = 0, holes = 0; seen[i] = 1;
    for (let k = 0; k < zone.length; k++) {
      const j = zone[k], x = j % w;
      if (!data[j * 4 + 3]) { if (rose(j) > full) pure++; holes++; }
      for (const m of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (m >= 0 && m < n && !seen[m] && data[m * 4 + 3] <= 250) { seen[m] = 1; zone.push(m); }
    }
    if (pure < holes * 0.15 || !holes) for (const j of zone) was.copy(data, j * 4, j * 4, j * 4 + 4);
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
/** Planche sur fond magenta : chaque morceau va dans la case où se trouve son milieu, un dessin peut donc dépasser un peu de sa case. */
async function sheet(file, cols, rows, names, size) {
  const { data, info: { width: w, height: h } } = await raw(await unhole(src(file))), { own, list } = parts(data, w, h);
  const cell = list.map((p) => (p.size < 60 ? -1 : Math.floor(((p.y0 + p.y1) / 2 / h) * rows) * cols + Math.floor(((p.x0 + p.x1) / 2 / w) * cols)));
  for (const [n, name] of names.entries()) {
    const mine = list.filter((_, i) => cell[i] === n), x0 = Math.min(...mine.map((p) => p.x0)), y0 = Math.min(...mine.map((p) => p.y0)), W = Math.max(...mine.map((p) => p.x1)) - x0 + 1, H = Math.max(...mine.map((p) => p.y1)) - y0 + 1, out = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y + y0) * w + x + x0; if (own[i] && cell[own[i] - 1] === n) data.copy(out, (y * W + x) * 4, i * 4, i * 4 + 4); }
    await save(sharp(out, { raw: { width: W, height: H, channels: 4 } }), name, size, size);
  }
}
/**
 * Animations de choc : les 15 dessins remis à la taille du dessin de dos et calés sur leur vague, pour que rien ne saute d'une image à l'autre.
 * Une case fait 1,5 fois la largeur du nageur (CELL dans components/toboggan/view.ts).
 */
async function shocks(name, cols = 5, rows = 3, CASE = 300, WAVE = 184) {
  const { data, info: { width: w, height: h } } = await raw(await (ROSY.includes(name) ? unhole : cut)(src(`chocs/${name}.png`))), { own, list } = parts(data, w, h), big = list.filter((p) => p.size >= 40);
  // le corps de chaque case d'abord ; étoiles et gouttes vont ensuite au corps le plus proche
  const bodies = Array.from({ length: cols * rows }, (_, n) => big.filter((p) => Math.floor((p.x0 + p.x1) / 2 / (w / cols)) === n % cols && Math.floor((p.y0 + p.y1) / 2 / (h / rows)) === ((n / cols) | 0)).sort((a, b) => b.size - a.size)[0]);
  const wrong = bodies.findIndex((b) => !b || b.size < (w * h) / 15 / 6); if (wrong >= 0) throw new Error(`${name} : dessin ${wrong + 1} illisible`);
  const home = new Int32Array(list.length + 1).fill(-1), gap = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
  for (const p of big) home[p.id] = bodies.includes(p) ? bodies.indexOf(p) : bodies.map((b, n) => [gap(p, b), n]).sort((x, y) => x[0] - y[0])[0][1];
  const waves = bodies.map((b) => { let x0 = w, x1 = 0; for (let y = Math.round(b.y1 - (b.y1 - b.y0) * 0.16); y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (own[y * w + x] === b.id) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } return [x0, x1]; });
  const k = WAVE / waves.map(([a, b]) => b - a).sort((a, b) => a - b)[7], size = Math.round(CASE / k), out = [];
  for (const [n, b] of bodies.entries()) {
    const left = Math.round((waves[n][0] + waves[n][1]) / 2 - size / 2), top = b.y1 + 1 - size, one = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const X = x + left, Y = y + top; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const i = Y * w + X; if (own[i] && home[own[i]] === n) data.copy(one, (y * size + x) * 4, i * 4, i * 4 + 4); }
    out.push({ input: await sharp(one, { raw: { width: size, height: size, channels: 4 } }).resize(CASE, CASE).png().toBuffer(), left: (n % cols) * CASE, top: ((n / cols) | 0) * CASE });
  }
  await sharp({ create: { width: cols * CASE, height: rows * CASE, channels: 4, background: NONE } }).composite(out).webp({ quality: 84 }).toFile(path.join(OUT, `choc-${name}.webp`));
}
/** Un sol qui se répète sans couture : chaque bord se fond dans le bord d'en face. */
async function soil(map) {
  const { data, info: { width: w, height: h } } = await raw(src(`sols/${map}.png`)), B = Math.round(w * 0.05);
  const fold = (from, W, H, across) => { const N = (across ? W : H) - B, out = Buffer.alloc((across ? N * H : W * N) * 4), ow = across ? N : W; for (let y = 0; y < (across ? H : N); y++) for (let x = 0; x < ow; x++) { const t = across ? x : y, i = (y * W + x) * 4, j = across ? i + N * 4 : i + N * W * 4, m = t < B ? t / B : 1; for (let c = 0; c < 4; c++) out[(y * ow + x) * 4 + c] = from[i + c] * m + (m < 1 ? from[j + c] * (1 - m) : 0); } return out; };
  const a = fold(data, w, h, true), b = fold(a, w - B, h, false);
  await sharp(b, { raw: { width: w - B, height: h - B, channels: 4 } }).removeAlpha().resize(1024, 1024).webp({ quality: 80 }).toFile(path.join(OUT, `sol-${map}.webp`));
}
/** Enregistre un morceau seul, avec un liseré blanc net refait autour. */
async function rimmed(data, w, h, own, p, name, wide, tall, RIM = 7) {
  const W = p.x1 - p.x0 + 1 + RIM * 2, H = p.y1 - p.y0 + 1 + RIM * 2, rim = Buffer.alloc(W * H * 4, 255), art = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = (dx, dy) => { const X = x + dx + p.x0 - RIM, Y = y + dy + p.y0 - RIM; return X >= 0 && Y >= 0 && X < w && Y < h && own[Y * w + X] === p.id; };
    let d = 99; for (let dy = -RIM; dy <= RIM; dy++) for (let dx = -RIM; dx <= RIM; dx++) { const e = Math.hypot(dx, dy); if (e < d && e <= RIM && at(dx, dy)) d = e; }
    rim[(y * W + x) * 4 + 3] = Math.max(0, Math.min(255, (RIM - d) * 255));
    if (at(0, 0)) { const i = ((y + p.y0 - RIM) * w + x + p.x0 - RIM) * 4; data.copy(art, (y * W + x) * 4, i, i + 4); }
  }
  const size = { raw: { width: W, height: H, channels: 4 } };
  await save(sharp(await sharp(rim, size).composite([{ input: art, ...size }]).png().toBuffer()), name, wide, tall);
}
/** Petits objets serrés sur la planche, certains roses : on enlève le magenta pur puis les liserés blancs collés ; chaque dessin, fermé par son trait noir, est alors seul. */
async function crowded(file, cols, rows, names, size) {
  const { data, info: { width: w, height: h } } = await raw(src(file)), n = w * h, out = new Uint8Array(n), stack = [], rose = (i) => Math.min(data[i * 4], data[i * 4 + 2]) - data[i * 4 + 1];
  for (let i = 0; i < n; i++) if (rose(i) > 236) { out[i] = 1; stack.push(i); }
  const gone = (i) => Math.min(data[i * 4], data[i * 4 + 2]) > 165 && (rose(i) > 200 || data[i * 4 + 1] > 165 || (data[i * 4 + 1] > 120 && Math.abs(data[i * 4] - data[i * 4 + 2]) < 26));
  while (stack.length) { const i = stack.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !out[j] && gone(j)) { out[j] = 1; stack.push(j); } }
  for (let i = 0; i < n; i++) if (out[i]) data[i * 4 + 3] = 0;
  const { own, list } = parts(data, w, h);
  for (const [k, name] of names.entries()) await rimmed(data, w, h, own, list.filter((p) => Math.floor((p.x0 + p.x1) / 2 / (w / cols)) === k % cols && Math.floor((p.y0 + p.y1) / 2 / (h / rows)) === ((k / cols) | 0)).sort((a, b) => b.size - a.size)[0], name, size, size);
}
/**
 * Planche validée, sur l'eau : on enlève l'eau, puis le liseré blanc ; les dessins, fermés par leur trait noir, ne se touchent alors plus.
 * On garde le plus gros de chaque case, sans la pastille du numéro (`badge` : son centre et son rayon), et on lui refait un liseré net.
 * `keep` : zone à laisser telle quelle (la serviette de l'axolotl, rayée bleu et blanc comme l'eau).
 */
async function board(file, names, badge, keep) {
  const { data, info: { width: w, height: h } } = await raw(src(file)), n = w * h, seen = new Uint8Array(n), out = new Uint8Array(n);
  const wet = (i) => data[i * 4 + 2] - data[i * 4] > 34 && data[i * 4 + 2] > 150 && data[i * 4 + 1] > 90, pale = (i) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) > 150;
  const near = (i) => { const x = i % w; return [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < n - w ? i + w : -1].filter((j) => j >= 0); };
  // une flaque d'eau touche le liseré blanc ; un tissu ou des lunettes bleus touchent le trait noir
  for (let i = 0; i < n; i++) {
    if (seen[i] || !wet(i)) continue;
    const zone = [i]; let white = 0, dark = 0; seen[i] = 1;
    for (let k = 0; k < zone.length; k++) for (const j of near(zone[k])) if (wet(j)) { if (!seen[j]) { seen[j] = 1; zone.push(j); } } else if (pale(j)) white++; else dark++;
    const mx = zone.reduce((s, j) => s + (j % w), 0) / zone.length, my = zone.reduce((s, j) => s + ((j / w) | 0), 0) / zone.length;
    if (keep && mx > keep[0] && mx < keep[2] && my > keep[1] && my < keep[3]) continue;
    if (zone.length > 40 && white > dark * 1.5 || zone.length > 40000) for (const j of zone) out[j] = 1;
  }
  const stack = []; for (let i = 0; i < n; i++) if (out[i]) stack.push(i);
  while (stack.length) for (const j of near(stack.pop())) if (!out[j] && pale(j)) { out[j] = 1; stack.push(j); }
  for (const k of names.keys()) { const [bx, by, r] = badge(k); for (let y = by - r; y <= by + r; y++) for (let x = bx - r; x <= bx + r; x++) if (y < h && (x - bx) ** 2 + (y - by) ** 2 < r * r) out[y * w + x] = 1; }
  for (let i = 0; i < n; i++) if (out[i]) data[i * 4 + 3] = 0;
  const { own, list } = parts(data, w, h);
  for (const [k, name] of names.entries()) {
    const p = list.filter((q) => Math.floor((q.x0 + q.x1) / 2 / (w / 6)) === k % 6 && ((q.y0 + q.y1) / 2 > h * 0.51 ? 1 : 0) === ((k / 6) | 0)).sort((a, b) => b.size - a.size)[0];
    await rimmed(data, w, h, own, p, `face-${name}`, 420, 460);
  }
}
if (require.main === module) (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // centre et rayon des pastilles de numéro, mesurés sur les planches (1536 × 1024)
  const hx = [[161, 412, 648, 889, 1131, 1368], [161, 399, 632, 884, 1131, 1368]], ax = [[148, 388, 631, 887, 1130, 1380], [136, 371, 614, 846, 1107, 1367]];
  await board("06-personnages-hommes-femmes.png", ["h1", "h2", "h3", "h4", "h5", "h6", "f1", "f2", "f3", "f4", "f5", "f6"], (k) => [hx[(k / 6) | 0][k % 6], k < 6 ? 474 : 987, 36]);
  await board("07-personnages-animaux.png", ANIMALS, (k) => [ax[(k / 6) | 0][k % 6], k < 6 ? 486 : 960, 39], [1003, 752, 1085, 862]);
  await sheet("dos-humains.png", 4, 3, HUMANS.map((x) => `dos-${x}`), 360);
  await sheet("dos-animaux.png", 4, 3, ANIMALS.map((x) => `dos-${x}`), 360);
  await sheet("obstacles.png", 4, 2, [...MAPS.map((m) => `obstacle-${m}`), "piece"], 256);
  await sheet("decors.png", 7, 2, [1, 2].flatMap((n) => MAPS.map((m) => `decor-${m}-${n}`)), 420);
  await crowded("petits-decors.png", 7, 2, [1, 2].flatMap((n) => MAPS.map((m) => `petit-${m}-${n}`)), 256);
  for (const x of [...HUMANS, ...ANIMALS]) await shocks(x);
  for (const m of MAPS) await soil(m);
  for (const m of MAPS) {
    const f = src(`fond-${m}.png`), { width: w, height: h } = await sharp(f).metadata();
    await sharp(f).resize(2048, 682, { fit: "cover" }).webp({ quality: 80 }).toFile(path.join(OUT, `fond-${m}.webp`));
    await sharp(f).extract({ left: Math.round(w / 2 - h * 0.85), top: 0, width: Math.round(h * 1.7), height: h }).resize(640, 376).webp({ quality: 82 }).toFile(path.join(OUT, `carte-${m}.webp`));
  }
  await sharp(src("08-icone-du-jeu.png")).trim().resize(560, 560, { fit: "contain", background: NONE }).webp({ quality: 88 }).toFile(path.join(PUB, "games/toboggan.webp"));
  await sharp(src("boite.png")).resize(400, 400).webp({ quality: 84 }).toFile(path.join(PUB, "games/boites/toboggan.webp"));
  console.log("24 nageurs de face, de dos et leurs chocs, 7 cartes et leurs sols, 7 obstacles, 28 décors, pièce, menu : faits");
})().catch((e) => { console.error(e); process.exit(1); });
module.exports = { shocks, soil, crowded, MAPS, HUMANS, ANIMALS };
