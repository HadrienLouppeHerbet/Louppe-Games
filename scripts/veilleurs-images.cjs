/**
 * Les Veilleurs du Val : découpe les images faites avec ChatGPT.   node scripts/veilleurs-images.cjs
 * Sources (hors git, fond magenta), dans asets/veilleurs/ :
 *   accueil.png → public/games/veilleurs.webp, 560 × 560 comme les autres jeux
 *   creatures.png, heros.png, marche.png (4 × 4) → public/veilleurs/<dessin>.webp
 *   nuits.png (2 × 4 scènes séparées par du magenta) → public/veilleurs/nuit-<carte>.webp
 *   plateau.png → public/veilleurs/val.webp
 *   anim1.png à anim7.png (5 × 6, deux créatures) → public/veilleurs/anim/<créature>.webp, 5 × 3 cases de 240 :
 *     attente, éblouie, disparition ; la première image sert aussi de portrait, public/veilleurs/<créature>.webp
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/veilleurs");
const PUB = path.join(__dirname, "../public");
const OUT = path.join(PUB, "veilleurs");
const around = (i, w, n) => [i % w > 0 && i - 1, i % w < w - 1 && i + 1, i >= w && i - w, i < n - w && i + w].filter((x) => x !== false);

/** Le magenta part (partout si `holes`, sinon seulement s'il est relié au bord) ; sur le contour, on retire la teinte rose. */
async function cut(file, holes, halo = []) {
  const { data, info: { width: w, height: h } } = await sharp(path.resolve(SRC, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h, rgba = Buffer.alloc(n * 4), bg = new Uint8Array(n), stack = [];
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  // halo flou dessiné autour d'une créature éclairée : on l'enlève jusqu'au contour blanc, dans ces bandes seulement
  const glow = (i) => { const y = i / n; return halo.some(([a, b]) => y > a && y < b) && data[i * 3] > 215 && Math.min(data[i * 3 + 1], data[i * 3 + 2]) < 215; };
  const push = (i) => { if (!bg[i] && (pink(i) > 150 || glow(i))) { bg[i] = 1; stack.push(i); } };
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
async function sheet(file, cols, rows, names, out = OUT) {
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
    await sharp(await image(one, w, h).png().toBuffer()).trim({ threshold: 1 }).resize({ width: 240, height: 240, fit: "inside" }).webp({ quality: 86 }).toFile(path.join(out, `${name}.webp`));
  }
}

/** Planche d'animation : 5 colonnes ; pour chaque créature, 3 lignes. Chaque image est recalée sur la première. */
const CELL = 240, GROUND = 230;
async function anim(file, names, halo) {
  const { rgba, w, h } = await cut(file, true, halo), n = w * h, seen = new Uint8Array(n), blobs = [], rows = names.length * 3;
  for (let i = 0; i < n; i++) {
    if (seen[i] || rgba[i * 4 + 3] < 60) continue;
    const b = [i];
    seen[i] = 1;
    for (let k = 0; k < b.length; k++) for (const j of around(b[k], w, n)) if (!seen[j] && rgba[j * 4 + 3] >= 60) { seen[j] = 1; b.push(j); }
    if (b.length > 30) blobs.push(b);
  }
  // la première image de chaque ligne est toujours entière : son bas donne le sol de la ligne
  const ground = Array.from({ length: rows }, (_, r) => {
    let low = 0;
    for (const b of blobs) {
      const inside = b.filter((p) => p % w < w / 5);
      if (inside.length < 9000) continue;
      const ys = inside.map((p) => Math.floor(p / w)), top = ys.reduce((a, y) => Math.min(a, y), h), end = ys.reduce((a, y) => Math.max(a, y), 0);
      if (Math.floor((((top + end) / 2) / h) * rows) === r) low = Math.max(low, end);
    }
    if (!low) throw new Error(`${file} : ligne ${r + 1} introuvable`);
    return low;
  });
  const col = (x) => Math.min(4, Math.floor((x / w) * 5)), row = (y) => { const r = ground.findIndex((g) => y <= g + 5); return r < 0 ? rows - 1 : r; };
  const cells = Array.from({ length: rows * 5 }, () => []);
  for (const b of blobs) {
    const parts = new Map();
    let sx = 0, sy = 0;
    for (const p of b) { const x = p % w, y = Math.floor(p / w), c = row(y) * 5 + col(x); sx += x; sy += y; if (!parts.has(c)) parts.set(c, []); parts.get(c).push(p); }
    const big = [...parts].filter(([, p]) => p.length > 5000);
    if (big.length > 1) for (const [c, p] of parts) cells[c].push(...p);
    else cells[row(sy / b.length) * 5 + col(sx / b.length)].push(...b);
  }
  const light = (p) => (rgba[p * 4 + 3] < 128 ? -160 : rgba[p * 4] * 0.3 + rgba[p * 4 + 1] * 0.6 + rgba[p * 4 + 2] * 0.1);
  for (const [k, name] of names.entries()) {
    const first = cells[k * 15], xs = first.map((p) => p % w), ys = first.map((p) => Math.floor(p / w));
    const min = (l) => l.reduce((a, b) => Math.min(a, b)), max = (l) => l.reduce((a, b) => Math.max(a, b));
    const x0 = min(xs), x1 = max(xs), y0 = min(ys), y1 = max(ys), cx = Math.round((x0 + x1) / 2);
    const ref = first.filter((p) => p % 3 === 0 && Math.floor(p / w) % 3 === 0), out = Buffer.alloc(CELL * 5 * CELL * 3 * 4);
    let clipped = 0;
    for (let f = 0; f < 15; f++) {
      const r = k * 3 + Math.floor(f / 5), c = f % 5, bx = Math.round((c * w) / 5), by = ground[r] - ground[k * 3];
      let best = Infinity, dx = 0, dy = 0;
      // les volutes de la fin ne ressemblent plus à la créature : on garde leur place dans la case
      if (f < 13) for (let v = -14; v <= 14; v++) for (let u = -22; u <= 22; u++) {
        let e = 0;
        for (const p of ref) { const q = p + bx + u + (by + v) * w; e += q >= 0 && q < n ? Math.abs(light(p) - light(q)) : 200; }
        if (e < best) { best = e; dx = u; dy = v; }
      }
      for (const p of cells[r * 5 + c]) {
        const x = (p % w) - bx - dx - cx + CELL / 2, y = Math.floor(p / w) - by - dy - y1 + GROUND;
        if (x < 0 || x >= CELL || y < 0 || y >= CELL) { clipped++; continue; }
        rgba.copy(out, ((Math.floor(f / 5) * CELL + y) * CELL * 5 + c * CELL + x) * 4, p * 4, p * 4 + 4);
      }
    }
    const strip = await image(out, CELL * 5, CELL * 3).png().toBuffer();
    await sharp(strip).webp({ quality: 80, alphaQuality: 90 }).toFile(path.join(OUT, "anim", `${name}.webp`));
    await sharp(strip).extract({ left: 0, top: 0, width: CELL, height: CELL }).png().toBuffer().then((b) => sharp(b).trim({ threshold: 1 }).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`)));
    console.log(name, `${x1 - x0}x${y1 - y0}`, "rogné", clipped);
  }
}

/** Scènes rectangulaires : dans chaque case, on garde le rectangle sans la bande magenta. */
async function scenes(file, cols, rows, names, out = path.join(OUT, "nuit-")) {
  const src = path.resolve(SRC, file), { data, info: { width: w, height: h } } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pink = (x, y) => { const i = (y * w + x) * 3; return Math.min(data[i], data[i + 2]) - data[i + 1] > 90; };
  for (const [k, name] of names.entries()) {
    const cx = Math.round(((k % cols) + 0.5) * (w / cols)), cy = Math.round((Math.floor(k / cols) + 0.5) * (h / rows));
    // une ligne ou une colonne est une bande si elle est presque toute magenta
    const rosy = (at) => { let c = 0; for (let i = -100; i <= 100; i += 4) if (at(i)) c++; return c > 40; };
    let l = cx, r = cx, t = cy, b = cy;
    while (l > 0 && !rosy((i) => pink(l - 1, cy + i))) l--;
    while (r < w - 1 && !rosy((i) => pink(r + 1, cy + i))) r++;
    while (t > 0 && !rosy((i) => pink(cx + i, t - 1))) t--;
    while (b < h - 1 && !rosy((i) => pink(cx + i, b + 1))) b++;
    await sharp(src).extract({ left: l + 4, top: t + 4, width: r - l - 7, height: b - t - 7 }).webp({ quality: 84 }).toFile(`${out}${name}.webp`);
    console.log(name, `${r - l}x${b - t}`);
  }
}

module.exports = { cut, image, around, sheet, scenes };

if (require.main === module) (async () => {
  fs.mkdirSync(path.join(OUT, "anim"), { recursive: true });
  const a = await cut("accueil.png", false);
  await sharp(await image(a.rgba, a.w, a.h).png().toBuffer()).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", "veilleurs.webp"));
  await sheet("creatures.png", 4, 4, [...Array(14).fill(""), "lantern", "fire"]);
  await sheet("heros.png", 4, 4, ["smith", "healer", "shepherd", "bee", "inventor", "teller", "village", "nut", "match", "hammer", "tisane", "crook", "honey", "gear", "tale", "torch"]);
  await sheet("marche.png", 4, 4, ["basket", "soup", "boots", "mirror", "lamp", "bell", "beacon", "hen", "hedgehog", "goat", "donkey", "fireflies", "hearten", "plan", "feast", "dawn"]);
  await scenes("nuits.png", 2, 4, ["path0", "path1", "path2", "surge", "fright", "chill", "gust", "calm"]);
  await sharp(path.join(SRC, "plateau.png")).webp({ quality: 80 }).toFile(path.join(OUT, "val.webp"));
  const pairs = [["puff", "soot"], ["whisper", "jingle"], ["creeper", "wolf"], ["bog", "scarecrow"], ["owl", "stag"], ["bear", "giant"], ["moon", "boss"]];
  for (const [i, names] of pairs.entries()) await anim(`anim${i + 1}.png`, names, i ? [] : [[0.165, 0.335], [0.655, 0.81]]);
  console.log("accueil, 34 dessins, 8 cartes Nuit, plateau, 14 créatures animées : faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
