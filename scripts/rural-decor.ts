/**
 * Rural Empire : repère le décor dessiné sur les cartes (maisons, arbres, buissons, rochers…) pour que les habitants
 * qui se promènent ne marchent pas dessus. À relancer quand une carte de public/games/rural/cartes change :
 *
 *   node --experimental-strip-types scripts/rural-decor.ts
 *
 * Chaque parcelle est découpée en DECOR_SUB × DECOR_SUB petites cases de marche. Une petite case est « décor » si un
 * personnage debout en son centre (32 px de haut) aurait un objet dessiné sous les pieds ou devant lui. Un objet = une
 * zone pleine de détails (écart à l'image floutée) de la taille d'une maison, d'un arbre ou d'un buisson : les traits
 * fins (bords des chemins et des champs), les touffes d'herbe et les grandes zones (forêts, bords de carte) ne comptent pas.
 * Résultat : lib/rural/decor.ts.
 */
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { DECOR_SUB } from "../lib/rural/decorGrid.ts";
import { GRID, MAPS, TERRITORY_IDS } from "../lib/rural/config.ts";

// mêmes repères que components/rural/Rural.tsx (image de carte 2048 × 1280, parcelle 256 × 128)
const W = 256, H = 128, OX = 1024, OY = 256;
/** écart à l'image floutée au-delà duquel un pixel est un « détail » */
const DETAIL = 28;
/** un pixel est « plein » si au moins cette part de son voisinage 5 × 5 est du détail (élimine les traits fins) */
const SOLID = 0.6;
/** zone couverte par un personnage autour de ses pieds (px de carte) : largeur ±, hauteur au-dessus, marge en dessous */
const BODY = { half: 14, up: 34, down: 6 };
/** objets gardés : surface en pixels (les touffes et les fleurs sont plus petites), largeur et hauteur maximales (au-delà :
 *  bords de chemin, de champ ou de carte, forêts entières), part minimale de leur cadre qu'ils remplissent (un contour
 *  de chemin ou de champ est presque vide, une maison ou un arbre est plein) */
const OBJ = { minArea: 60, maxSize: 160, minFill: 0.3 };

async function decorOf(file: string, lift: Record<number, number>): Promise<string[]> {
  const p = `public/games/rural/cartes/${file}.webp`;
  const img = await sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const blur = await sharp(p).removeAlpha().blur(10).raw().toBuffer();
  const { width: w, height: h } = img.info;
  const d = img.data;
  const detail = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    let m = 0;
    for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(d[i * 3 + c] - blur[i * 3 + c]));
    detail[i] = m > DETAIL ? 1 : 0;
  }
  // somme cumulée 2D : compter les détails d'un carré en temps constant
  const sum = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    sum[(y + 1) * (w + 1) + x + 1] = detail[y * w + x] + sum[y * (w + 1) + x + 1] + sum[(y + 1) * (w + 1) + x] - sum[y * (w + 1) + x];
  const count = (x0: number, y0: number, x1: number, y1: number) => {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
    return sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
  };
  const solid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) solid[y * w + x] = detail[y * w + x] && count(x - 2, y - 2, x + 3, y + 3) >= 25 * SOLID ? 1 : 0;
  // objets = zones pleines connexes ; on garde ceux de taille « maison, arbre, buisson, rocher »
  const label = new Int32Array(w * h).fill(-1);
  const bottom: number[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!solid[i] || label[i] !== -1) continue;
    const id = bottom.length, px: number[] = [];
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack.push(i); label[i] = id;
    while (stack.length) {
      const j = stack.pop()!, x = j % w, y = (j - x) / w;
      px.push(j);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w])
        if (k >= 0 && k < w * h && solid[k] && label[k] === -1) { label[k] = id; stack.push(k); }
    }
    const keep = px.length >= OBJ.minArea && x1 - x0 <= OBJ.maxSize && y1 - y0 <= OBJ.maxSize && px.length >= OBJ.minFill * (x1 - x0 + 1) * (y1 - y0 + 1);
    bottom.push(keep ? y1 : -1);
    if (!keep) for (const j of px) label[j] = -2;
  }
  const N = GRID * DECOR_SUB;
  const rows: string[] = [];
  for (let sy = 0; sy < N; sy++) {
    let row = "";
    for (let sx = 0; sx < N; sx++) {
      const x = Math.floor(sx / DECOR_SUB), y = Math.floor(sy / DECOR_SUB);
      const u = ((sx % DECOR_SUB) + 0.5) / DECOR_SUB - 0.5, v = ((sy % DECOR_SUB) + 0.5) / DECOR_SUB - 0.5;
      const cx = Math.round(OX + ((x - y) * W) / 2 + ((u - v) * W) / 2);
      const cy = Math.round(OY + ((x + y + 1) * H) / 2 - (lift[y * GRID + x] ?? 0) + ((u + v) * H) / 2);
      // bloqué si un objet recouvre le corps du personnage ET descend jusqu'à ses pieds ou plus bas (sous lui ou devant lui) ;
      // un objet entièrement au-dessus de ses pieds est derrière lui : le personnage passe simplement devant
      let blocked = false;
      for (let py = cy - BODY.up; py <= cy + BODY.down && !blocked; py++)
        for (let px = cx - BODY.half; px <= cx + BODY.half && !blocked; px++) {
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const id = label[py * w + px];
          if (id >= 0 && bottom[id] >= cy - 4) blocked = true;
        }
      row += blocked ? "#" : ".";
    }
    rows.push(row);
  }
  return rows;
}

const out: Record<string, string[]> = {};
for (const land of TERRITORY_IDS) for (const m of MAPS[land]) {
  out[m.file] = await decorOf(m.file, m.lift ?? {});
  console.log(m.file, out[m.file].join("").split("#").length - 1, "petites cases de décor");
}
writeFileSync(
  "lib/rural/decor.ts",
  `/**\n * Décor dessiné sur chaque carte (maisons, arbres, buissons…) : « # » = petite case où les habitants ne marchent pas.\n * Fichier généré par scripts/rural-decor.ts (ne pas modifier à la main). Grille de GRID × DECOR_SUB petites cases de côté.\n */\nexport const DECOR: Record<string, string[]> = ${JSON.stringify(out, null, 2)};\n`,
);
