/**
 * Gribouille, Petit Bac, Mission Codée : vignettes du menu faites avec ChatGPT.   node scripts/ambiance-images.cjs
 * Sources (hors git, fond magenta) : asets/ambiance/{gribouille,petitbac,codes}.png → public/games/<jeu>.webp, 560 × 560
 */
const path = require("node:path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "../asets/ambiance");
const OUT = path.join(__dirname, "../public/games");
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

(async () => {
  for (const name of ["gribouille", "petitbac", "codes"]) {
    const a = await cut(`${name}.png`, false);
    await sharp(await image(a.rgba, a.w, a.h).png().toBuffer()).trim({ threshold: 1 }).resize(560, 560, { fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(path.join(OUT, `${name}.webp`));
  }
})();
