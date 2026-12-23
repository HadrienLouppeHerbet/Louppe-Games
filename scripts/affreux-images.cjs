/**
 * Les Affreux : découpe les images faites avec ChatGPT.   node scripts/affreux-images.cjs
 * Sources (hors git), dans asets/affreux/ :
 *   accueil.png (fond magenta) → public/games/affreux.webp, 560 × 560 comme les autres jeux
 *   commun.png (4 × 4), <méchant>.png (4 × 3 ; pirate, vampire, alien : le portrait dans la 1re case), fond magenta → public/affreux/<dessin>.webp
 *   lieux-<méchant>.png (4 scènes) → <méchant>-lieu0…3.webp, et fond-<méchant>.webp (la 1re scène, floue et sombre)
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/affreux");
const PUB = path.join(__dirname, "../public");
const OUT = path.join(PUB, "affreux");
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
  await sharp(await image(a.rgba, a.w, a.h).png().toBuffer()).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", "affreux.webp"));
  await sheet("commun.png", 4, 4, ["witch", "baron", "prof", "robot", "gold", "idea", "broom", "tax", "panic", "a-coin", "a-play", "a-pest", "a-fight", "a-throw", "a-move", "crown"]);
  const KEYS = {
    witch: ["onion", "slime", "shroom", "sock", "toad", "bat", "cat", "ogre", "scout", "granny", "knight", "fairy"],
    baron: ["rat", "crow", "fox", "badger", "boar", "wolf", "bear", "bull", "pig", "red", "shepherd", "hunter"],
    pirate: ["", "chest", "parrot", "crab", "cook", "octopus", "sailor", "mermaid", "customs", "admiral", "", ""],
    vampire: ["", "invite", "spider", "ghost", "butler", "gargoyle", "postman", "tourist", "garlic", "slayer", "", ""],
    alien: ["", "cow", "blob", "dogbot", "grey", "eyes", "hound", "farmer", "astronomer", "agent", "", ""],
    prof: ["legs", "body", "arms", "head", "drone", "toaster", "vacuum", "clone", "kid", "neighbour", "firefighter", "inspector"],
  };
  for (const [v, keys] of Object.entries(KEYS)) {
    await sheet(`${v}.png`, 4, 3, keys.map((k, i) => (k ? `${v}-${k}` : i ? null : v)));
    const src = path.join(SRC, `lieux-${v}.png`), { width, height } = await sharp(src).metadata(), W = width >> 1, H = height >> 1, m = 8;
    for (let i = 0; i < 4; i++) {
      const part = sharp(src).extract({ left: (i % 2) * W + m, top: (i >> 1) * H + m, width: W - 2 * m, height: H - 2 * m });
      const png = await part.png().toBuffer();
      await sharp(png).resize({ width: 600 }).webp({ quality: 78 }).toFile(path.join(OUT, `${v}-lieu${i}.webp`));
      if (!i) await sharp(png).resize({ width: 500 }).blur(9).modulate({ brightness: 0.5 }).webp({ quality: 70 }).toFile(path.join(OUT, `fond-${v}.webp`));
    }
  }
  console.log("accueil, 82 dessins, 24 lieux, 6 fonds : faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
