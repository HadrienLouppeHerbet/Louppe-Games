/**
 * Tag-Tag, cartes à calques (MFR, zone d'activités) : prépare les images du jeu et les données de la carte
 * à partir du dossier fourni par ChatGPT (calques/, assets/, carte.json).
 *   node scripts/tagtag-mfr.cjs        → la MFR  (asets/jeu-du-chat/mfr-v3/MFR, Tag-Tag-MFR-Calques-v3.zip)
 *   node scripts/tagtag-mfr.cjs zone   → la zone d'activités (asets/jeu-du-chat/zone-v3/Zone, Tag-Tag-Zone-Calques-v3.zip)
 * → public/tag-tag/<carte>/*.webp (calques 2048 px, objets, mini-cartes) et lib/tagtag/maps/<carte>Data.ts
 * Les arbres ont deux images (trunkAsset, foliageAsset) : le jeu rend le feuillage transparent quand un joueur passe dessous.
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const CARTES = {
  mfr: { src: "mfr-v3/MFR", out: "mfr", data: "mfrData.ts", name: "MFR", title: "Carte de la MFR du Perche" },
  zone: { src: "zone-v3/Zone", out: "zone", data: "zoneData.ts", name: "ZONE", title: "Carte de la zone d'activités animale" },
};
const CARTE = CARTES[process.argv[2] ?? "mfr"];
if (!CARTE) throw new Error("Carte inconnue : " + process.argv[2]);
const SRC = path.join(__dirname, "../asets/jeu-du-chat", CARTE.src);
const OUT = path.join(__dirname, "../public/tag-tag", CARTE.out);
const DATA = path.join(__dirname, "../lib/tagtag/maps", CARTE.data);
const MAP_PX = 2048;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const carte = JSON.parse(fs.readFileSync(path.join(SRC, "carte.json"), "utf8"));
  for (const name of ["sol", "toits", "plancher", "murs"])
    await sharp(path.join(SRC, "calques", name + ".webp")).resize(MAP_PX).webp({ quality: 82, alphaQuality: 90 }).toFile(path.join(OUT, name + ".webp"));
  // objets : assez de pixels pour un affichage net (≈ 2,5 px par unité de carte), sans agrandir la source
  const widest = {};
  for (const o of carte.objects)
    for (const a of o.foliageAsset ? [o.trunkAsset, o.foliageAsset] : [o.asset]) widest[a] = Math.max(widest[a] ?? 0, o.w);
  for (const [asset, w] of Object.entries(widest)) {
    const src = path.join(SRC, "assets", asset + ".png");
    const meta = await sharp(src).metadata();
    await sharp(src).resize(Math.min(meta.width, Math.ceil(w * 2.5))).webp({ quality: 85, alphaQuality: 90 }).toFile(path.join(OUT, asset + ".webp"));
  }
  // mini-cartes : extérieur (sol + toits) et intérieur (plancher + murs)
  const mini = 320;
  const lay = async (a, b, bg) =>
    sharp({ create: { width: MAP_PX, height: MAP_PX, channels: 4, background: bg } })
      .composite([{ input: await sharp(path.join(OUT, a + ".webp")).toBuffer() }, { input: await sharp(path.join(OUT, b + ".webp")).toBuffer() }])
      .png()
      .toBuffer();
  await sharp(await lay("sol", "toits", "#102333")).resize(mini).webp({ quality: 80 }).toFile(path.join(OUT, "mini-ext.webp"));
  await sharp(await lay("plancher", "murs", "#102333")).resize(mini).webp({ quality: 80 }).toFile(path.join(OUT, "mini-int.webp"));

  const { size, player, radius, bounds, wings, doors, rooms, walls, objects } = carte;
  const ts = `/* Fichier généré par scripts/tagtag-mfr.cjs à partir de asets/jeu-du-chat/${CARTE.src}/carte.json : ne pas modifier à la main. */
/** ${CARTE.title} : grille de ${size} unités, origine en haut à gauche. */
export const ${CARTE.name} = ${JSON.stringify({ size, player, radius, bounds, wings, doors, rooms, walls, objects })} as const;
`;
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  fs.writeFileSync(DATA, ts);
  let total = 0;
  for (const f of fs.readdirSync(OUT)) total += fs.statSync(path.join(OUT, f)).size;
  console.log(fs.readdirSync(OUT).length, "images,", Math.round(total / 1024), "Ko");
})();
