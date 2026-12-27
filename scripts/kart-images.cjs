/**
 * Grand Prix de la ferme : découpe les images faites avec ChatGPT.   node scripts/kart-images.cjs
 * Sources (hors git), dans asets/kart/ :
 *   accueil.png (fond magenta) → public/games/kart.webp, 560 × 560 comme les autres jeux
 *   bonus.png (2 × 2, fond magenta) → public/kart/turbo|mud|bale.webp ; bouclier.png (fond magenta) → public/kart/shield.webp
 *   circuits.png (3 bandes) → public/kart/ferme|neige|foret.webp ; ecole.png → public/kart/ecole.webp
 *   solo.png, multi.png → public/kart/solo|multi.webp (menu « Seul ou à plusieurs ? »)
 */
const path = require("node:path"), fs = require("node:fs"), sharp = require("sharp");
const SRC = path.join(__dirname, "../asets/kart"), PUB = path.join(__dirname, "../public"), OUT = path.join(PUB, "kart");

/** Le magenta relié au bord part ; sur le contour (4 pixels), on retire la teinte rose. */
async function cut(input) {
  const { data, info: { width: w, height: h } } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true }), n = w * h, bg = new Uint8Array(n), stack = [], rgba = Buffer.alloc(n * 4);
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  const around = (i) => [i % w > 0 ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w].filter((x) => x >= 0 && x < n);
  // `holes` : le magenta pur enfermé dans le dessin part aussi
  const push = (i) => { if (!bg[i] && pink(i) > 150) { bg[i] = 1; stack.push(i); } };
  for (let i = 0; i < n; i++) if (pink(i) > 215 || i < w || i >= n - w || i % w === 0 || i % w === w - 1) push(i);
  while (stack.length) around(stack.pop()).forEach(push);
  const near = new Uint8Array(n);
  let edge = [...bg.keys()].filter((i) => bg[i]);
  for (let k = 0; k < 4; k++) edge = edge.flatMap((i) => around(i).filter((j) => !bg[j] && !near[j] && (near[j] = 1)));
  for (let i = 0; i < n; i++) {
    const p = near[i] ? Math.max(0, pink(i)) : 0, a = bg[i] ? 0 : 1 - p / 255;
    for (const c of [0, 1, 2]) rgba[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((data[i * 3 + c] - (c === 1 ? 0 : 255 * (1 - a))) / a))) : 0;
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  return sharp(await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()).trim({ threshold: 1 });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [from, to] of [["accueil", "kart"]])
    await (await cut(path.join(SRC, from + ".png"))).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(PUB, "games", to + ".webp"));
  const { width: w, height: h } = await sharp(path.join(SRC, "bonus.png")).metadata(), W = w >> 1, H = h >> 1;
  for (const [i, name] of ["turbo", "mud", "bale"].entries()) {
    const cell = await sharp(path.join(SRC, "bonus.png")).extract({ left: (i % 2) * W, top: (i >> 1) * H, width: W, height: H }).png().toBuffer();
    await (await cut(cell)).resize(200, 200, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`));
  }
  await (await cut(path.join(SRC, "bouclier.png"))).resize(200, 200, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(OUT, "shield.webp"));
  for (const [i, name] of ["ferme", "neige", "foret"].entries())
    await sharp(path.join(SRC, "circuits.png")).extract({ left: [2, 522, 1032][i], top: 90, width: 494, height: 560 }).webp({ quality: 82 }).toFile(path.join(OUT, `${name}.webp`));
  await sharp(path.join(SRC, "ecole.png")).resize(494, 560, { fit: "cover" }).webp({ quality: 82 }).toFile(path.join(OUT, "ecole.webp"));
  for (const name of ["solo", "multi"]) await sharp(path.join(SRC, name + ".png")).resize(900, 600, { fit: "cover" }).webp({ quality: 84 }).toFile(path.join(OUT, name + ".webp"));
  console.log("1 accueil, 4 bonus, 4 circuits, 2 choix du menu : faits");
})().catch((e) => { console.error(e.message); process.exit(1); });
