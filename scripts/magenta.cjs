/** Planches de personnages sur fond magenta (#FF00FF) : le fond part, et le contour perd sa teinte rose. */
const sharp = require("sharp");
const around = (i, w, n) => [i % w > 0 && i - 1, i % w < w - 1 && i + 1, i >= w && i - w, i < n - w && i + w].filter((x) => x !== false);

async function cut(file) {
  const { data, info: { width: w, height: h } } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h, rgba = Buffer.alloc(n * 4), bg = new Uint8Array(n), stack = [];
  const pink = (i) => Math.min(data[i * 3], data[i * 3 + 2]) - data[i * 3 + 1];
  for (let i = 0; i < n; i++) if (pink(i) > 200) { bg[i] = 1; stack.push(i); }
  while (stack.length) for (const j of around(stack.pop(), w, n)) if (!bg[j] && pink(j) > 140) { bg[j] = 1; stack.push(j); }
  let edge = [...bg.keys()].filter((i) => bg[i]);
  const near = new Uint8Array(n);
  for (let k = 0; k < 4; k++) edge = edge.flatMap((i) => around(i, w, n).filter((j) => !bg[j] && !near[j] && (near[j] = 1)));
  for (let i = 0; i < n; i++) {
    const p = near[i] ? Math.max(0, pink(i)) : 0, a = bg[i] ? 0 : 1 - p / 255;
    for (const c of [0, 1, 2]) rgba[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((data[i * 3 + c] - (c === 1 ? 0 : 255 * (1 - a))) / a))) : 0;
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  return sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
module.exports = { cut };
