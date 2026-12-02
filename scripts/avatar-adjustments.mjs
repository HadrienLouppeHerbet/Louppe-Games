/**
 * Compacte les ajustements du pack Avatar V3.2 (archive Avatar_MFR_Premium_V3.2_Final.zip, dossier integration/lib/avatar)
 * en lib/avatar/adjustments.generated.ts : ~1,4 Mo de JSON → table des chemins + table des transformations + index par visage.
 *
 *   node scripts/avatar-adjustments.mjs <dossier integration/lib/avatar>
 *
 * Priorité (identique au transformFor de l'archive, les règles suivantes remplacent les précédentes) :
 * main < visage < cheveux < lunettes < barbe < accessoire de visage.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("Usage : node scripts/avatar-adjustments.mjs <dossier integration/lib/avatar>");
const root = join(import.meta.dirname, "..");
const json = (file) => JSON.parse(readFileSync(join(dir, file), "utf8").replace(/^[\s\S]*?=\s*/, "").replace(/;\s*$/, ""));
const handSrc = readFileSync(join(dir, "handAdjustments.ts"), "utf8");
const block = (name) => { const part = handSrc.split("export const ").find((x) => x.startsWith(name)); return JSON.parse(part.slice(part.indexOf("{"), part.lastIndexOf("}") + 1)); };

const round = (n) => Math.round(n * 1e5) / 1e5;
const key = (t) => [t.sx ?? 1, t.sy ?? 1, t.dx ?? 0, t.dy ?? 0].map(round);
const isId = (k) => k[0] === 1 && k[1] === 1 && k[2] === 0 && k[3] === 0;

const hand = block("handAdjustments");
const grips = block("gripOverlays");
const gripMaskSrc = readFileSync(join(dir, "gripMasks.ts"), "utf8");
const gripMasks = JSON.parse(gripMaskSrc.slice(gripMaskSrc.indexOf("{"), gripMaskSrc.lastIndexOf("}") + 1));

// visage → chemin → transformation finale
const merged = {};
for (const file of ["faceAdjustments", "hairAdjustments", "glassesAdjustments", "beardAdjustments", "accessoryAdjustments"])
  for (const [face, items] of Object.entries(json(file + ".ts")))
    for (const [path, t] of Object.entries(items)) {
      if (hand[path]) throw new Error("Chemin à la fois main et visage : " + path);
      const prev = (merged[face] ??= {})[path];
      merged[face][path] = key({ ...(prev && { sx: prev[0], sy: prev[1], dx: prev[2], dy: prev[3] }), ...t });
    }

const paths = [...new Set(Object.values(merged).flatMap((m) => Object.keys(m)))].sort();
const table = [];
const index = new Map();
const idx = (k) => {
  const s = k.join(",");
  if (!index.has(s)) index.set(s, table.push(k) - 1);
  return index.get(s);
};
const faces = {};
for (const face of Object.keys(merged).sort()) {
  faces[face] = paths.map((p) => {
    const k = merged[face][p];
    return !k || isId(k) ? -1 : idx(k);
  });
}
const handOut = Object.fromEntries(Object.entries(hand).filter(([, t]) => !isId(key(t))).map(([p, t]) => [p, key(t)]));

const out = `/* Généré par scripts/avatar-adjustments.mjs (pack Avatar V3.2) — ne pas modifier à la main. */
/* eslint-disable */
/** Transformations [sx, sy, dx, dy] dans le repère 512 V3.1. */
export const ADJ_TABLE: readonly (readonly [number, number, number, number])[] = ${JSON.stringify(table)};
/** Chemins du pack concernés par un ajustement selon le visage. */
export const ADJ_PATHS: readonly string[] = ${JSON.stringify(paths)};
/** Par visage, pour chaque chemin de ADJ_PATHS : indice dans ADJ_TABLE (-1 = inchangé). */
export const ADJ_BY_FACE: Readonly<Record<string, readonly number[]>> = ${JSON.stringify(faces)};
/** Objets tenus en main : même recalage quel que soit le visage. */
export const ADJ_HAND: Readonly<Record<string, readonly [number, number, number, number]>> = ${JSON.stringify(handOut)};
/** Objet tenu → calque « prise » (les doigts posés sur l'objet), dessiné juste après lui. */
export const GRIP_OVERLAYS: Readonly<Record<string, string>> = ${JSON.stringify(grips)};
/** Tenue → masque des prises (efface les doigts là où la tenue passe devant). */
export const GRIP_MASKS: Readonly<Record<string, string>> = ${JSON.stringify(gripMasks)};
`;
writeFileSync(join(root, "lib/avatar/adjustments.generated.ts"), out);
console.log(`${paths.length} chemins, ${table.length} transformations, ${Object.keys(faces).length} visages, ${Object.keys(handOut).length} objets en main, ${Object.keys(grips).length} prises — ${(out.length / 1024).toFixed(1)} Ko`);
