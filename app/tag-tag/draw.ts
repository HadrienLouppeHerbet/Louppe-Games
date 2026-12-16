import type { View } from "@/lib/tagtag/game";
import { W, H, blocks } from "@/lib/tagtag/maps/ferme";
import { runners } from "./persos";
type C = CanvasRenderingContext2D;
function art(c: C) {
  function poly(color: string, ...v: number[]) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(v[0], v[1]);
    for (let i = 2; i < v.length; i += 2) c.lineTo(v[i], v[i + 1]);
    c.closePath();
    c.fill();
  }
  function box(col: string, x: number, y: number, w: number, h: number, r = 0) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function dot(col: string, x: number, y: number, r: number, h = r) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, r, h, 0, 0, Math.PI * 2);
    c.fill();
  }
  return { box, poly, dot };
}
function landscape() {
  const tile = document.createElement("canvas");
  tile.width = W;
  tile.height = H;
  const c = tile.getContext("2d", { willReadFrequently: true })!,
    { box, poly, dot } = art(c);
  let seed = 45;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  box("#a2d96d", 0, 0, W, H);
  for (let i = 0; i < 650; i++) {
    const x = rand() * W,
      y = rand() * H;
    poly(i % 2 ? "#80c75a44" : "#c8eb7f66", x - 82, y + 21, x, y - 54, x + 66, y + 15, x + 35, y + 46);
  }
  for (const [w, col] of [
    [88, "#82c360"],
    [80, "#f3d288"],
    [66, "#ffde99"],
  ] as const) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(0, 875);
    c.bezierCurveTo(580, 940, 410, 789, 790, 872);
    c.bezierCurveTo(1080, 941, 1190, 805, W, 875);
    c.moveTo(780, 0);
    c.bezierCurveTo(888, 468, 681, 505, 780, 870);
    c.bezierCurveTo(865, 1243, 710, 1340, 780, H);
    c.moveTo(310, 0);
    c.lineTo(310, H);
    c.moveTo(W - 310, 0);
    c.lineTo(W - 310, H);
    c.moveTo(0, 300);
    c.lineTo(W, 300);
    c.moveTo(0, H - 300);
    c.lineTo(W, H - 300);
    c.stroke();
  }
  for (let i = 0; i < 5100; i++) {
    const x = rand() * W,
      y = rand() * H;
    if (c.getImageData(x, y, 1, 1).data[0] > 222) {
      dot("#d9965055", x, y, rand() * 6 + 1, 2);
      continue;
    }
    if (i % 11 === 0) {
      for (let j = 0; j < 3; j++) {
        const u = x + rand() * 22,
          v = y + rand() * 18;
        dot("#75b654", u, v + 2, 4, 3);
        dot(i % 3 ? "#fff9d8" : "#ffaf92", u, v, 3);
        dot("#ed9922", u, v, 1.3);
      }
    } else poly(i % 2 ? "#73b95588" : "#dbf59099", x, y, x - 5, y - 7, x, y - 3, x + 4, y - 10, x + 4, y);
  }
  for (const b of blocks) {
    const { x, y, w, h, k } = b;
    c.save();
    c.translate(x, y);
    box("#34755555", 6, 10, w + 5, h, 14);
    if (k === "pond") {
      box("#bd925a", 0, 0, w, h, 24);
      box("#ffedb4", 0, -4, w, h, 24);
      box("#248fa6", 6, 1, w - 12, h - 12, 20);
      box("#49cbd4", 6, 8, w - 12, h - 19, 18);
      poly("#75e2df", 10, h - 32, w - 10, 23, w - 11, h - 33, 22, h - 14);
      for (let j = 0; j < 9; j++) box("#b0f4e9", 15 + rand() * (w - 44), 18 + rand() * (h - 40), 13, 3, 2);
      for (let j = 0; j < 3; j++) {
        const u = 22 + j * 13,
          v = h - 25 - (j % 2) * 13;
        dot("#269876", u, v + 2, 9, 6);
        dot("#92d751", u, v, 9, 6);
        if (j === 1) dot("#fff8e2", u, v - 3, 5);
      }
    } else if (k === "barn") {
      box("#a74731", 0, 0, w, h, 6);
      box("#ed7950", 4, 0, w - 8, h - 8);
      for (let j = 9; j < w; j += 13) box("#cc563e", j, 20, 3, h - 28);
      box("#fff0bc", 53, 46, 60, 55);
      box("#813c31", 58, 51, 50, 53);
      for (const j of [14, 121]) {
        box("#fff4c3", j, 54, 30, 30);
        box("#365869", j + 4, 58, 22, 22);
        box("#fff4c3", j + 13, 58, 4, 22);
      }
      poly("#713536", -6, 43, 15, -18, w - 15, -18, w + 6, 43, w + 6, 49, -6, 49);
      poly("#df4834", -6, 41, 15, -21, w - 15, -21, w + 6, 41);
      for (let j = 0; j < 3; j++) box("#ff7950", 5 - j * 5, j * 18 - 12, w - 10 + j * 10, 5);
      box("#ffb15e", 12, -23, w - 24, 8, 4);
      poly("#ffedbb", 60, 54, 105, 98, 105, 103, 60, 61);
      poly("#ffedbb", 105, 54, 60, 98, 60, 103, 105, 61);
    } else if (k === "hay") {
      box("#b96c32", 0, 0, w, h, 7);
      for (let u = 0; u < w - 10; u += 54)
        for (let v = 0; v < h - 10; v += 54) {
          box("#e49b31", u, v - 6, 52, 54, 7);
          box("#ffd657", u, v - 9, 52, 43, 6);
          for (const j of [9, 37]) box("#af6536", u + j, v - 9, 5, 55);
          for (let j = 0; j < 6; j++) box("#ffe99c", u + 16 + rand() * 11, v + rand() * 26 - 6, 9, 3);
        }
    } else {
      box("#23654b", 0, 0, w, h, 14);
      const tree = k === "tree";
      for (let u = 0; u < w - 9; u += tree ? 90 : 54)
        for (let v = 0; v < h - 9; v += tree ? 90 : 54) {
          const a = tree ? 44 : 31,
            X = u + (w / 2) * (tree ? 1 : 0) + (tree ? 0 : 28),
            Y = v + (tree ? 19 : 20);
          for (let j = 0; j < 9; j++) {
            const t = (j * 2 * Math.PI) / 9,
              q = ((j + 1) * 2 * Math.PI) / 9;
            poly(
              ["#20835a", "#25784d", "#379344", "#4da842", "#67ba38", "#91d544", "#b9e651", "#67bd39", "#48ae47"][
                j
              ],
              X - 5,
              Y - 8,
              X + a * Math.cos(t),
              Y + a * Math.sin(t),
              X + a * Math.cos(q),
              Y + a * Math.sin(q),
            );
          }
          if (tree)
            for (const [i, j] of [
              [-25, 0],
              [6, -19],
              [16, 12],
            ]) {
              dot("#af3e27", X + i, Y + j + 2, 6);
              dot("#ff6d38", X + i, Y + j, 6);
              dot("#ffdc82", X + i - 2, Y + j - 2, 2);
            }
        }
    }
    c.restore();
  }
  for (let i = 0; i < 4; i++) {
    const width = i % 2 ? H : W;
    box("#864725", 0, 0, width, 10);
    box("#e4a350", 0, 0, width, 6);
    for (let x = 0; x < width; x += 46) {
      box("#8d4e31", x, 0, 14, 16, 3);
      box("#ffcb75", x, 0, 14, 10, 3);
    }
    c.translate(width, 0);
    c.rotate(Math.PI / 2);
  }
  return tile;
}
export function renderer(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!,
    tile = landscape(),
    { box, dot, poly } = art(c);
  const draw = runners();
  const pos = new Map<number, { x: number; y: number; j: number }>();
  let round = 0;
  /** `watch` : écran de classe du formateur, le joueur suivi porte son prénom (pas « TOI ») */
  return (r: View, id: number, time: number, now: number, en: boolean, watch = false) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    c.setTransform(d, 0, 0, d, 0, 0);
    // le plus petit côté de l'écran montre 450 unités : même surface visible en portrait, en paysage et sur PC
    const scale = Math.min(w, h) / 450;
    if (round !== r.round) {
      pos.clear();
      round = r.round;
    }
    const names = new Map(r.players.map((p) => [p.n, p.name]));
    const dressOf = new Map(r.players.map((p) => [p.n, p]));
    const NONE = { g: 0, c: 0 };
    const ps = r.seen.map((s) => {
      const p = { ...s, name: names.get(s.n) ?? "" };
      let q = pos.get(p.n);
      if (!q || q.j !== p.j) q = { x: p.x, y: p.y, j: p.j };
      const dx = p.x - q.x,
        dy = p.y - q.y;
      const speed = Math.hypot(dx, dy);
      q.x += dx * 0.42;
      q.y += dy * 0.42;
      pos.set(p.n, q);
      return { ...p, ...q, dx, dy, speed };
    });
    const me = ps.find((p) => p.n === id);
    if (!me) return;
    c.save();
    c.translate(w / 2, h / 2);
    c.scale(scale, scale);
    c.translate(-me.x, -me.y);
    box("#3a9c92", -600, -1500, W + 1200, H + 3000);
    for (let i = -500; i < W + 500; i += 95)
      for (let j = -900; j < H + 900; j += 68) box("#76cbb3", i + Math.cos(j + time / 700) * 22, j, 25, 4, 2);
    box("#ffd793", -12, -12, W + 24, H + 29, 12);
    c.drawImage(tile, 0, 0);
    for (const p of ps.sort((a, b) => a.y - b.y)) {
      const cat = p.n === r.cat,
        self = p.n === id,
        x = p.x,
        y = p.y,
        clr = cat ? "#ef413c" : self ? "#1365bc" : "#20344a";
      dot("#25412755", x, y + 16, 24, 8);
      if (cat || self) {
        dot(clr, x, y + 14, 26, 10);
        dot("#fff6de", x, y + 13, 22, 7);
      }
      // pieds en y + 18 (sur l'ombre), silhouette d'environ 66 unités
      if (!draw(c, p.n, dressOf.get(p.n) ?? NONE, cat, x, y + 18, 76, p.dx, p.dy, p.speed > 1, time)) dot(clr, x, y, 18);
      c.font = "900 14px system-ui";
      c.textAlign = "center";
      const label =
        (cat ? (en ? "IT · " : "CHAT · ") : "") +
        (self && !watch ? (en ? "YOU" : "TOI") : p.name.split(" ")[0].slice(0, 11));
      const len = c.measureText(label).width + 18;
      box("#fff9dc", x - len / 2 - 2, y - 81, len + 4, 26, 12);
      box(clr, x - len / 2, y - 79, len, 22, 10);
      poly(clr, x - 6, y - 58, x + 6, y - 58, x, y - 51);
      c.fillStyle = "white";
      c.fillText(label, x, y - 63);
      if (cat && r.lock > now) {
        c.strokeStyle = "#fff";
        c.lineWidth = 3;
        c.beginPath();
        c.arc(x, y - 14, 40, 0, (Math.PI * 2 * (r.lock - now)) / 1450);
        c.stroke();
      }
    }
    c.restore();
    const size = Math.min(w, h) * 0.31,
      z = size / W,
      half = w / scale / 2;
    c.save();
    c.translate(w - size - 18, h - (size * H) / W - 30);
    box("#16333ee6", -6, -6, size + 12, H * z + 12, 12);
    box("#9fc66c", 0, 0, size, H * z, 5);
    for (const b of blocks)
      box(
        b.k === "pond" ? "#35a5ba" : b.k === "barn" ? "#bc573e" : "#538942",
        b.x * z,
        b.y * z,
        b.w * z,
        b.h * z,
        1,
      );
    c.strokeStyle = "white";
    c.lineWidth = 1;
    c.strokeRect(
      Math.max(0, me.x - half) * z,
      Math.max(0, me.y - h / scale / 2) * z,
      (Math.min(W, me.x + half) - Math.max(0, me.x - half)) * z,
      (Math.min(H, me.y + h / scale / 2) - Math.max(0, me.y - h / scale / 2)) * z,
    );
    for (const p of ps.sort((a, b) => Number(a.n === r.cat) - Number(b.n === r.cat))) {
      const rad = p.n === r.cat || p.n === id ? 5 : 3;
      dot("#fff", p.x * z, p.y * z, rad + 1);
      dot(p.n === r.cat ? "#f33732" : p.n === id ? "#1266ff" : "#183447", p.x * z, p.y * z, rad);
    }
    c.restore();
  };
}
