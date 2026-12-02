"use client";
/**
 * Espace formateur : « Exporter le diagnostic complet des avatars ».
 * Toute l'archive est fabriquée dans le navigateur du formateur, avec les vrais PNG du site et le vrai moteur
 * (layersOf + renderAvatar). Rien n'est modifié : ni les PNG, ni les avatars, ni les règles de composition.
 */
import { useState } from "react";
import { VIEWS } from "@/components/AvatarView";
import { api } from "@/lib/client";
import { assetUrl, AV_SIZE, findItem, layersOf, SLOTS, type AvatarConfig, type DrawLayer } from "@/lib/avatar/avatar";
import { ANCHORS, CONFLICTS, HAT_MASK, ITEMS, LAYER_ORDER, type Box, type PackItem, type PackLayer } from "@/lib/avatar/pack";
import { renderAvatar } from "@/lib/avatar/render";
import {
  anchorsFor, assetCatalog, avatarRef, BUILD_INFO, CATEGORY_SLOT, currentProportions, DISPLAY_VIEWS, enrichedStats, groupOf, packConfig, PACK_VERSION, readme,
  REQUESTED_ANCHORS, staticChecks, STAFF_CLASS, testAvatars, type Anomaly, type AssetFile,
} from "@/lib/avatar/diagnostic";
import { MEASURED_PROPORTIONS } from "@/lib/avatar/diagnostic-proportions";
import { withAvatars, type ExportStudent } from "@/lib/avatar/export";
import type { Category } from "@/lib/avatar/avatar";
import { ZipWriter } from "@/lib/avatar/zip";
import { encodePng } from "@/lib/avatar/png";

type SectionId = "01" | "02" | "03" | "04" | "05" | "06" | "07" | "08";
const SECTIONS: { id: SectionId; dir: string; label: string }[] = [
  { id: "01", dir: "01_Assets_Originaux", label: "PNG d'origine du pack" },
  { id: "02", dir: "02_Code_Source", label: "Code source du moteur" },
  { id: "03", dir: "03_Configurations", label: "Configurations et mesures" },
  { id: "04", dir: "04_Avatars_Utilisateurs", label: "Avatars des utilisateurs (un dossier chacun)" },
  { id: "05", dir: "05_Planches_Comparatives", label: "10 planches comparatives" },
  { id: "06", dir: "06_Avatars_Test", label: "Avatars de test (≥ 200)" },
  { id: "07", dir: "07_Statistiques", label: "Statistiques" },
  { id: "08", dir: "08_Rapports_Anomalies", label: "Rapport d'anomalies" },
];

/* ------------------------------ images ------------------------------ */

type PngInfo = { signature: boolean; width: number; height: number; bitDepth: number; colorType: number; colorTypeName: string; tRNS: boolean; alphaChannel: boolean };
const COLOR_TYPES: Record<number, string> = { 0: "niveaux de gris", 2: "RVB", 3: "palette", 4: "niveaux de gris + alpha", 6: "RVBA" };

/** Lit l'en-tête PNG (IHDR) et cherche un bloc tRNS. */
function pngInfo(b: Uint8Array): PngInfo | null {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v);
  if (!sig || b.length < 33) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let tRNS = false;
  for (let p = 8; p + 8 <= b.length; ) {
    const len = dv.getUint32(p);
    const type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    if (type === "tRNS") tRNS = true;
    if (type === "IDAT" || type === "IEND") break;
    p += 12 + len;
  }
  const colorType = b[25];
  return { signature: sig, width: dv.getUint32(16), height: dv.getUint32(20), bitDepth: b[24], colorType, colorTypeName: COLOR_TYPES[colorType] ?? `inconnu (${colorType})`, tRNS, alphaChannel: colorType === 4 || colorType === 6 };
}

type Measure = {
  bbox: Box | null; // opacité > 0
  bboxNet: Box | null; // opacité > 8
  opaque: number; // pixels opacité 255
  semi: number; // 0 < opacité < 255
  visible: number; // opacité > 0
  edges: { haut: boolean; droite: boolean; bas: boolean; gauche: boolean };
  opaqueCorners: number;
};

function measureData(d: Uint8ClampedArray, w: number, h: number): Measure {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, nx0 = w, ny0 = h, nx1 = -1, ny1 = -1, opaque = 0, semi = 0, visible = 0;
  const edges = { haut: false, droite: false, bas: false, gauche: false };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = d[(y * w + x) * 4 + 3];
      if (!a) continue;
      visible++;
      if (a === 255) opaque++;
      else semi++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (a > 8) {
        if (x < nx0) nx0 = x;
        if (x > nx1) nx1 = x;
        if (y < ny0) ny0 = y;
        if (y > ny1) ny1 = y;
        if (y === 0) edges.haut = true;
        if (y === h - 1) edges.bas = true;
        if (x === 0) edges.gauche = true;
        if (x === w - 1) edges.droite = true;
      }
    }
  const corner = (x: number, y: number) => (d[(y * w + x) * 4 + 3] === 255 ? 1 : 0);
  return {
    bbox: x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1],
    bboxNet: nx1 < 0 ? null : [nx0, ny0, nx1 + 1, ny1 + 1],
    opaque, semi, visible, edges,
    opaqueCorners: corner(0, 0) + corner(w - 1, 0) + corner(0, h - 1) + corner(w - 1, h - 1),
  };
}

const canvas = (w: number, h = w) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
/** Libère tout de suite la mémoire d'un canevas (sinon elle s'accumule jusqu'au ramasse-miettes et fait planter l'onglet). */
const free = (...cs: (HTMLCanvasElement | null | undefined)[]) => {
  for (const c of cs) if (c) c.width = c.height = 0;
};
const ctx2d = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;
const pixels = (c: HTMLCanvasElement) => ctx2d(c).getImageData(0, 0, c.width, c.height).data;
const toPng = encodePng; // bien plus rapide que canvas.toBlob (voir lib/avatar/png.ts)
const json = (v: unknown) => JSON.stringify(v, null, 2);
const tick = () => new Promise((r) => setTimeout(r, 0));

// image du pack : élément <img> (le navigateur gère et libère lui-même les pixels décodés, contrairement à 451 ImageBitmap gardés en mémoire)
type Asset = { file: AssetFile; status: number; bytes: Uint8Array | null; bmp: HTMLImageElement | null; png: PngInfo | null; m: Measure | null; error?: string };

/* ------------------------------ composant ------------------------------ */

export default function AvatarDiagnostic({ students }: { students: ExportStudent[] }) {
  const [on, setOn] = useState<Set<SectionId>>(new Set(SECTIONS.map((s) => s.id)));
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const toggle = (id: SectionId) => setOn((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));

  async function run() {
    setBusy(true);
    setErr(null);
    setDone(null);
    try {
      const { blob, name, files } = await buildArchive(students, on, setStep);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setDone(`${name} : ${files} fichiers, ${(blob.size / 1024 / 1024).toFixed(1)} Mo.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  return (
    <div className="card stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}>🔬 Diagnostic complet des avatars</h3>
        <button className="btn small" disabled={busy || !on.size} onClick={run}>{busy ? "⏳ Génération…" : "Exporter le diagnostic complet des avatars"}</button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Archive ZIP pour un audit par une IA : PNG d'origine, code du moteur, mesures de chaque élément, dossier détaillé de chaque avatar (A001…), 10 planches, plus de 200 avatars de test, statistiques et anomalies.
        Rien n'est modifié. Les élèves restent anonymes. La génération prend quelques minutes et produit une archive de plusieurs centaines de Mo : décochez des parties pour des exports séparés.
      </p>
      <div className="row small" style={{ gap: "4px 14px" }}>
        {SECTIONS.map((s) => (
          <label key={s.id} className="row" style={{ gap: 4 }}>
            <input type="checkbox" checked={on.has(s.id)} disabled={busy} onChange={() => toggle(s.id)} /> {s.id} · {s.label}
          </label>
        ))}
      </div>
      {step && <div className="small pulse">⏳ {step}</div>}
      {done && <div className="small gold">✅ Téléchargé : {done}</div>}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

/* ------------------------------ génération ------------------------------ */

async function buildArchive(students: ExportStudent[], on: Set<SectionId>, say: (s: string) => void) {
  const zip = new ZipWriter();
  const has = (id: SectionId) => on.has(id);
  const now = new Date();
  const anomalies: Anomaly[] = [...staticChecks()];
  const flag = (code: string, level: Anomaly["level"], element: string | null, detail: string) => anomalies.push({ code, level, element, detail });

  /* ---------- 1. chargement et mesure de tous les PNG ---------- */
  const catalog = assetCatalog();
  const assets = new Map<string, Asset>();
  let n = 0;
  for (const file of catalog) {
    if (++n % 20 === 0) say(`Chargement et mesure des PNG du pack : ${n} / ${catalog.length}`);
    const a: Asset = { file, status: 0, bytes: null, bmp: null, png: null, m: null };
    try {
      const res = await fetch(assetUrl(file.path), { cache: "no-store" });
      a.status = res.status;
      if (res.ok) {
        a.bytes = new Uint8Array(await res.arrayBuffer());
        a.png = pngInfo(a.bytes);
        const img = new Image();
        img.src = URL.createObjectURL(new Blob([a.bytes as BlobPart], { type: "image/png" }));
        await img.decode();
        a.bmp = img;
        const c = canvas(img.naturalWidth, img.naturalHeight);
        ctx2d(c).drawImage(img, 0, 0);
        a.m = measureData(pixels(c), c.width, c.height);
        free(c);
      }
    } catch (e) {
      a.error = (e as Error).message;
    }
    assets.set(file.path, a);
  }
  const bmp = (p: string) => {
    const b = assets.get(p)?.bmp;
    if (!b) throw new Error(`PNG introuvable : ${p}`);
    return b;
  };

  // contrôles des fichiers
  for (const a of assets.values()) {
    const p = a.file.path;
    if (!a.bytes) {
      flag("png-introuvable", "confirmée", p, `HTTP ${a.status || "erreur"} ${a.error ?? ""}`.trim());
      continue;
    }
    if (!a.png) flag("png-invalide", "confirmée", p, "signature PNG absente");
    else {
      if (a.png.width !== AV_SIZE || a.png.height !== AV_SIZE) flag("dimensions", "confirmée", p, `${a.png.width} × ${a.png.height} au lieu de ${AV_SIZE} × ${AV_SIZE} (il sera étiré à l'affichage)`);
      if (!a.png.alphaChannel && !a.png.tRNS) flag("transparence-absente", "confirmée", p, `PNG ${a.png.colorTypeName} sans canal alpha ni tRNS`);
    }
    // un masque est opaque par construction (zone où les cheveux restent visibles) : pas de contrôle de fond ni de bord
    const isMask = a.file.uses.length > 0 && a.file.uses.every((u) => u.layer === "mask");
    if (a.m && !isMask) {
      if (!a.m.visible) flag("png-vide", "confirmée", p, "aucun pixel visible");
      if (a.m.opaqueCorners) flag("fond-opaque", "confirmée", p, `${a.m.opaqueCorners} coin(s) totalement opaque(s) : fond non transparent ?`);
      const e = Object.entries(a.m.edges).filter(([, v]) => v).map(([k]) => k);
      const torsoBottom = a.file.uses.some((u) => u.layer === "torso" || u.layer === "neck") && e.length === 1 && e[0] === "bas";
      if (e.length && a.file.referenced)
        flag(torsoBottom ? "touche-le-bord" : "depasse-du-cadre", torsoBottom ? "information" : "suspectée", p, `pixels visibles sur le bord ${e.join(", ")} du canevas : l'image est peut-être coupée${torsoBottom ? " (attendu pour le bas d'un buste)" : ""}`);
    }
    // rectangle du pack (sert aux vignettes de l'éditeur) contre zone mesurée
    for (const u of a.file.uses) {
      if (!u.itemId || u.layer === "mask") continue;
      const it = findItem(u.itemId)?.item;
      const pb = it?.boxes[u.layer as PackLayer];
      const mb = a.m?.bboxNet;
      if (pb && mb) {
        const diff = Math.max(...pb.map((v, i) => Math.abs(v - mb[i])));
        if (diff > 3) flag("rectangle-incoherent", "confirmée", u.itemId, `${u.layer} : rectangle du pack [${pb}] ≠ zone mesurée [${mb}] (écart max ${diff} px)`);
      }
    }
  }

  /* ---------- rendu calque par calque (mêmes opérations que lib/avatar/render.ts) ---------- */
  const drawLayer = (ctx: CanvasRenderingContext2D, l: { src: string; mask?: string }) => {
    if (!l.mask) {
      ctx.drawImage(bmp(l.src), 0, 0, AV_SIZE, AV_SIZE);
      return;
    }
    const tmp = canvas(AV_SIZE);
    const t = ctx2d(tmp);
    t.drawImage(bmp(l.src), 0, 0, AV_SIZE, AV_SIZE);
    t.globalCompositeOperation = "destination-in";
    t.drawImage(bmp(l.mask), 0, 0, AV_SIZE, AV_SIZE);
    ctx.drawImage(tmp, 0, 0);
    free(tmp);
  };
  const compose = (layers: { src: string; mask?: string }[]) => {
    const c = canvas(AV_SIZE);
    const ctx = ctx2d(c);
    for (const l of layers) drawLayer(ctx, l);
    return c;
  };
  /** Recadre (et libère la source, sauf keep). */
  const crop = (src: HTMLCanvasElement, view: readonly [number, number, number], size: number, keep = false) => {
    const c = canvas(size);
    ctx2d(c).drawImage(src, view[0], view[1], view[2], view[2], 0, 0, size, size);
    if (!keep) free(src);
    return c;
  };
  /** Ajoute un canevas en PNG à l'archive, puis le libère. */
  const addPng = async (path: string, c: HTMLCanvasElement) => {
    await zip.add(path, await toPng(c));
    free(c);
  };

  /* ---------- 2. code source ---------- */
  if (has("02")) {
    say("Copie du code source…");
    const { sources } = await api<{ sources: { path: string; role: string; content: string }[] }>("/api/admin/avatar-diagnostic");
    for (const s of sources) await zip.add(`02_Code_Source/${s.path}`, s.content);
    await zip.add("02_Code_Source/INDEX.md", `# Code source lié aux avatars\n\n${sources.map((s) => `- \`${s.path}\` : ${s.role}`).join("\n")}\n`);
  }

  /* ---------- 1. assets originaux ---------- */
  if (has("01")) {
    say("Copie des PNG d'origine…");
    for (const a of assets.values()) if (a.bytes) await zip.add(a.file.zipPath, a.bytes);
  }

  /* ---------- statistiques (servent aussi aux usages) ---------- */
  const stats = enrichedStats(students);
  const usage = (id: string) => {
    for (const s of SLOTS) {
      const it = stats.utilisation[s.name]?.items.find((i) => i.id === id);
      if (it) return { utilisations: it.count, pourcent: it.percent };
    }
    return { utilisations: 0, pourcent: 0 };
  };

  /* ---------- 3. configurations ---------- */
  if (has("03")) {
    say("Fiches techniques des éléments…");
    const layerInfo = (path: string, layer: PackLayer | "mask", it?: PackItem) => {
      const a = assets.get(path)!;
      const w = a.png?.width ?? a.bmp?.width ?? null, h = a.png?.height ?? a.bmp?.height ?? null;
      const pb = it?.boxes[layer as PackLayer] ?? null;
      return {
        calque: layer,
        fichier: path,
        cheminArchive: a.file.zipPath,
        trouve: !!a.bytes,
        octets: a.bytes?.length ?? null,
        png: a.png,
        dimensionsOriginales: w && h ? [w, h] : null,
        dimensionsApresTransformation: [AV_SIZE, AV_SIZE],
        zoneOccupee: a.m?.bbox ?? null,
        zoneOccupeeNette: a.m?.bboxNet ?? null,
        rectangleDuPack: pb,
        pixelsVisibles: a.m?.visible ?? null,
        pixelsSemiTransparents: a.m?.semi ?? null,
        bordsTouches: a.m ? Object.entries(a.m.edges).filter(([, v]) => v).map(([k]) => k) : null,
        positionXY: [0, 0],
        decalageXY: [0, 0],
        echelleX: w ? AV_SIZE / w : null,
        echelleY: h ? AV_SIZE / h : null,
        rotation: 0,
        origineTransformation: [0, 0],
        pointsAncrage: layer === "mask" ? null : anchorsFor(layer),
        ordreSuperposition: layer === "mask" ? null : LAYER_ORDER.indexOf(layer as PackLayer) + 1,
      };
    };
    const items = (Object.keys(ITEMS) as Category[]).flatMap((cat) =>
      ITEMS[cat].map((it) => ({
        id: it.id,
        nom: it.label,
        categorie: cat,
        emplacement: CATEGORY_SLOT[cat],
        groupe: groupOf(cat, it),
        calques: Object.entries(it.layers).map(([l, p]) => layerInfo(p!, l as PackLayer, it)),
        masquesAppliques:
          cat === "hair_m" || cat === "hair_f"
            ? "masque du chapeau choisi, si ce chapeau en a un et que « tuck » n'est pas faux"
            : cat === "hat"
              ? HAT_MASK[it.id] ? { masque: HAT_MASK[it.id], effet: "découpe hair_back et hair_front (zones opaques = cheveux visibles)" } : null
              : null,
        reglesSpecifiques: [
          ...(it.eyePatch ? ["cache-œil : refusé avec des lunettes"] : []),
          ...(cat === "hand_item" ? ["un fichier par main (gauche / droite à l'écran) ; chaque main peut porter un objet différent"] : []),
          ...(cat === "face" ? ["les oreilles sont un calque à part, propre à chaque visage"] : []),
        ],
        incompatibilitesConnues: [
          ...CONFLICTS.filter((c) => c[1] === it.id || c[3] === it.id).map((c) => `${c[0]}:${c[1]} ≠ ${c[2]}:${c[3]}`),
          ...(it.eyePatch ? ["toutes les lunettes"] : []),
          ...(cat === "glasses" ? ITEMS.face_accessory.filter((f) => f.eyePatch).map((f) => f.id) : []),
        ],
        ...usage(it.id),
      })),
    );
    const base = [
      { id: "base_cou", nom: "Cou (commun à tous)", categorie: "base", calques: [layerInfo("base/cou.png", "neck")] },
      { id: "base_mains", nom: "Mains (communes à tous)", categorie: "base", calques: [layerInfo("base/mains.png", "hands")] },
    ];
    const masks = Object.entries(HAT_MASK).map(([hat, p]) => ({ id: `mask_${hat}`, nom: `Masque du chapeau ${hat}`, categorie: "masque", calques: [layerInfo(p, "mask")] }));
    const unused = [...assets.values()].filter((a) => !a.file.referenced).map((a) => ({ fichier: a.file.path, png: a.png, zoneOccupee: a.m?.bbox ?? null }));
    await zip.add("03_Configurations/assets-diagnostic.json", json({
      pack: PACK_VERSION,
      genereLe: now.toISOString(),
      explications: {
        transformations: "Aucune transformation à l'exécution : position (0, 0), échelle = 512 / taille du PNG (donc 1), rotation 0. Les valeurs sont celles du moteur réel (lib/avatar/render.ts et components/AvatarView.tsx).",
        zoneOccupee: "[x0, y0, x1, y1] mesuré sur le PNG : opacité > 0 ; « nette » : opacité > 8/255.",
        rectangleDuPack: "valeur enregistrée dans pack.ts (sert au cadrage des vignettes de l'éditeur).",
        null: "null = l'information n'existe pas dans le système actuel.",
      },
      elements: items,
      calquesCommuns: base,
      masques: masks,
      fichiersNonReferences: unused,
    }));
    await zip.add("03_Configurations/proportions-actuelles.json", json(currentProportions()));
    await zip.add("03_Configurations/pack-config.json", json(packConfig()));
    await zip.add("03_Configurations/proportions-v3-v31-mesures.json", json(MEASURED_PROPORTIONS));
  }

  /* ---------- géométrie : écarts aux ancres, accessoires de main ---------- */
  const center = (b: Box | null) => (b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : null);
  const A = ANCHORS as unknown as Record<string, number[] | number[][]>;
  const mid = (k: string) => {
    const v = A[k];
    return Array.isArray(v[0]) ? [((v[0] as number[])[0] + (v[1] as number[])[0]) / 2, ((v[0] as number[])[1] + (v[1] as number[])[1]) / 2] : (v as number[]);
  };
  for (const [cat, anchor] of [["eyes", "eyes"], ["brows", "brows"], ["nose", "nose"], ["mouth", "mouth"]] as const)
    for (const it of ITEMS[cat]) {
      const c = center(assets.get(it.layers[cat]!)?.m?.bboxNet ?? null);
      if (!c) continue;
      const [ax, ay] = mid(anchor);
      const d = Math.hypot(c[0] - ax, c[1] - ay);
      if (d > 12) flag("ecart-ancre", "suspectée", it.id, `centre du dessin (${c.map((v) => v.toFixed(1))}) à ${d.toFixed(1)} px de l'ancre ${anchor} (${ax}, ${ay})`);
    }
  const hands = A.hands as number[][];
  for (const it of ITEMS.hand_item)
    for (const [side, i] of [["hand_left", 0], ["hand_right", 1]] as const) {
      const b = assets.get(it.layers[side]!)?.m?.bboxNet ?? null;
      if (!b) continue;
      const [hx, hy] = hands[i];
      const inside = hx >= b[0] - 6 && hx <= b[2] + 6 && hy >= b[1] - 6 && hy <= b[3] + 6;
      if (!inside) flag("accessoire-loin-de-la-main", "suspectée", `${it.id} (${side})`, `l'ancre de la main (${hx}, ${hy}) est hors du dessin [${b}]`);
    }
  // lunettes et barbes plus larges que les visages (oreilles comprises)
  const faceSpan = ITEMS.face.map((f) => {
    const b = [assets.get(f.layers.face!)?.m?.bboxNet, assets.get(f.layers.ears ?? "")?.m?.bboxNet].filter(Boolean) as Box[];
    return { id: f.id, x0: Math.min(...b.map((v) => v[0])), x1: Math.max(...b.map((v) => v[2])), y1: Math.max(...b.map((v) => v[3])) };
  });
  for (const it of ITEMS.glasses) {
    const b = assets.get(it.layers.glasses!)?.m?.bboxNet;
    if (!b) continue;
    const wider = faceSpan.filter((f) => b[0] < f.x0 - 2 || b[2] > f.x1 + 2);
    if (wider.length) flag("lunettes-trop-larges", "suspectée", it.id, `dépassent la tête (oreilles comprises) de ${wider.length} visage(s) sur ${faceSpan.length} : ${wider.slice(0, 8).map((f) => f.id).join(", ")}${wider.length > 8 ? "…" : ""}`);
  }
  for (const it of ITEMS.facial_hair) {
    const b = assets.get(it.layers.facial_hair!)?.m?.bboxNet;
    if (!b) continue;
    const below = faceSpan.filter((f) => b[3] > f.y1 + 20);
    if (below.length) flag("barbe-sous-le-menton", "suspectée", it.id, `descend de plus de 20 px sous le bas de ${below.length} visage(s)`);
  }

  /* ---------- références de rendu ---------- */
  const firstOf = (cat: Category, g: string) => ITEMS[cat].find((i) => i.group === g)?.id ?? ITEMS[cat][0].id;
  const refHead = (girl: boolean): AvatarConfig => {
    const g = girl ? "fille" : "garcon";
    return { face: firstOf("face", g), eyes: firstOf("eyes", g), brows: firstOf("brows", g), nose: ITEMS.nose[0].id, mouth: firstOf("mouth", g), hair: (girl ? ITEMS.hair_f : ITEMS.hair_m)[0].id, torso: (girl ? ITEMS.torso_f : ITEMS.torso_m)[0].id };
  };
  const only = (av: AvatarConfig, keep: PackLayer[]) => layersOf(av).filter((l) => keep.includes(l.layer));
  const HEAD: PackLayer[] = ["ears", "face", "nose", "facial_hair", "mouth", "eyes", "brows", "glasses", "face_accessory"];

  /* ---------- 4. avatars des utilisateurs ---------- */
  const users = withAvatars(students);
  let equal = "non vérifié (section 04 non exportée)";
  // vignettes des avatars des utilisateurs pour la planche 9 (pas les rendus 512 × 512 complets)
  const userThumb = new Map<string, HTMLCanvasElement>();
  if (has("04") || has("05")) {
    let maxDiff = 0, diffPixels = 0;
    for (const [i, u] of users.entries()) {
      say(`Avatars des utilisateurs : ${i + 1} / ${users.length}`);
      await tick();
      const ref = avatarRef(i);
      const final = await renderAvatar(u.avatar); // le vrai moteur d'export
      if (has("05")) userThumb.set(ref, crop(final, DISPLAY_VIEWS.full, 240, true));
      // contrôle : le rendu calque par calque du diagnostic = le moteur
      const mine = compose(layersOf(u.avatar));
      const p1 = pixels(final), p2 = pixels(mine);
      for (let k = 0; k < p1.length; k++) {
        const d = Math.abs(p1[k] - p2[k]);
        if (d) {
          diffPixels++;
          if (d > maxDiff) maxDiff = d;
        }
      }
      free(mine);
      if (!has("04")) {
        free(final);
        continue;
      }
      const dir = `04_Avatars_Utilisateurs/${ref}`;
      const layers = layersOf(u.avatar);
      await zip.add(`${dir}/avatar.png`, await toPng(final)); // gardé jusqu'aux superpositions ci-dessous
      const elements = SLOTS.map((s) => {
        const f = findItem(u.avatar[s.name]);
        return { emplacement: s.name, id: u.avatar[s.name] ?? null, nom: f?.item.label ?? null, categorie: f?.cat ?? null, groupe: f ? groupOf(f.cat, f.item) : null };
      });
      await zip.add(`${dir}/configuration.json`, json({
        ref,
        classe: u.classe,
        roleSuppose: STAFF_CLASS.test(u.classe) ? "formateur (d'après le nom de la classe)" : "élève",
        configurationEnregistree: u.avatar,
        elements,
        ordreDeRendu: layers.map((l, k) => `${k + 1}. ${l.layer} — ${l.src}${l.mask ? ` (masque ${l.mask})` : ""}`),
        transformations: layers.map((l, k) => ({
          ordre: k + 1, calque: l.layer, fichier: l.src, masque: l.mask ?? null,
          position: [0, 0], echelle: [AV_SIZE / (assets.get(l.src)?.bmp?.width ?? AV_SIZE), AV_SIZE / (assets.get(l.src)?.bmp?.height ?? AV_SIZE)], rotation: 0, origine: [0, 0],
          zoneOccupee: assets.get(l.src)?.m?.bboxNet ?? null, ancres: anchorsFor(l.layer),
        })),
      }));
      await zip.add(`${dir}/elements.txt`, elements.map((e) => `${e.emplacement}: ${e.id ?? "—"}${e.nom ? ` (${e.nom})` : ""}`).join("\n") + "\n");
      for (const [k, l] of layers.entries()) {
        const c = canvas(AV_SIZE);
        drawLayer(ctx2d(c), l);
        await addPng(`${dir}/calques/${String(k + 1).padStart(2, "0")}_${l.layer}.png`, c);
      }
      await addPng(`${dir}/ancrages.png`, anchorOverlay(final));
      await addPng(`${dir}/rectangles.png`, boxesOverlay(final, layers, assets));
      const headC = compose(layers.filter((l) => !["torso", "neck", "hands", "hand_left", "hand_right"].includes(l.layer)));
      await addPng(`${dir}/depassements.png`, overflowOverlay(final, headC));
      free(headC, final);
    }
    equal = users.length
      ? diffPixels ? `écart de ${diffPixels} valeurs de pixels (max ${maxDiff}/255) entre le moteur et le rendu calque par calque` : `identique au pixel près sur les ${users.length} avatars des utilisateurs`
      : "aucun avatar d'utilisateur pour comparer";
    if (diffPixels) flag("rendu-different", maxDiff > 3 ? "confirmée" : "information", null, `moteur d'export (render.ts) et rendu calque par calque : ${equal}`);
  }

  /* ---------- 5. planches ---------- */
  if (has("05")) {
    const sheetDir = "05_Planches_Comparatives";
    const head = DISPLAY_VIEWS.tete, wide = [56, 0, 400] as const, full = DISPLAY_VIEWS.full;
    type Cell = { c: HTMLCanvasElement; label: string; sub?: string };
    const add = async (file: string, title: string, cells: Cell[], cols: number, size = 220) => {
      say(`Planche : ${title}`);
      await tick();
      await addPng(`${sheetDir}/${file}`, sheet(title, cells, cols, size));
      free(...cells.map((x) => x.c));
    };
    // 1. visages
    await add("01_visages.png", "Planche 1 — Visages vierges (oreilles + visage)", ITEMS.face.map((f) => ({ c: crop(compose(layersOf({ face: f.id }).filter((l) => l.layer === "face" || l.layer === "ears")), head, 220), label: f.id, sub: f.label })), 10);
    // 2. expressions
    const expr: Cell[] = [];
    for (const cat of ["eyes", "brows", "nose", "mouth"] as const)
      for (const it of ITEMS[cat]) {
        const av = { ...refHead(it.group === "fille"), [cat]: it.id };
        expr.push({ c: crop(compose(only(av, HEAD)), head, 220), label: it.id, sub: it.label });
      }
    await add("02_expressions.png", "Planche 2 — Yeux, sourcils, nez, bouches (sur visage de référence)", expr, 12);
    // 3. coiffures : arrière seul, avant seul, complet
    const hairCells: Cell[] = [];
    for (const it of [...ITEMS.hair_m, ...ITEMS.hair_f]) {
      const av = { ...refHead(it.id.startsWith("hair_f")), hair: it.id };
      const back = it.layers.hair_back ? [{ src: it.layers.hair_back }] : [];
      const front = it.layers.hair_front ? [{ src: it.layers.hair_front }] : [];
      const face = only(av, HEAD);
      hairCells.push({ c: crop(compose([...back, ...face]), wide, 200), label: it.id, sub: back.length ? "arrière" : "arrière : aucun" });
      hairCells.push({ c: crop(compose([...face, ...front]), wide, 200), label: it.id, sub: "avant" });
      hairCells.push({ c: crop(compose(only(av, ["hair_back", ...HEAD, "hair_front"])), wide, 200), label: it.id, sub: `complet · ${it.label}` });
    }
    await add("03_coiffures.png", "Planche 3 — Coiffures : calque arrière, calque avant, ensemble", hairCells, 12, 200);
    // 4. vêtements
    await add("04_vetements.png", "Planche 4 — Bustes et vêtements (tête de référence par morphologie)",
      [...ITEMS.torso_m, ...ITEMS.torso_f].map((it) => ({ c: crop(compose(layersOf({ ...refHead(it.id.startsWith("torso_f")), torso: it.id })), full, 220), label: it.id, sub: it.label })), 10);
    // 5. chapeaux sur coiffures courte, longue, volumineuse
    const area = (b?: Box) => (b ? (b[2] - b[0]) * (b[3] - b[1]) : 0);
    const short = [...ITEMS.hair_m].sort((a, b) => area(a.boxes.hair_front) - area(b.boxes.hair_front))[0];
    const long = [...ITEMS.hair_f].sort((a, b) => (b.boxes.hair_back?.[3] ?? 0) - (a.boxes.hair_back?.[3] ?? 0))[0];
    const big = [...ITEMS.hair_m, ...ITEMS.hair_f].filter((h) => h.id !== long.id && h.id !== short.id).sort((a, b) => area(b.boxes.hair_front) + area(b.boxes.hair_back) - area(a.boxes.hair_front) - area(a.boxes.hair_back))[0];
    const hatCells: Cell[] = [];
    for (const h of ITEMS.hat)
      for (const [kind, hair] of [["courte", short], ["longue", long], ["volumineuse", big]] as const) {
        const av = { ...refHead(hair.id.startsWith("hair_f")), hair: hair.id, hat: h.id };
        const layers = layersOf(av);
        hatCells.push({ c: crop(compose(layers.filter((l) => l.layer !== "torso" && l.layer !== "neck" && l.layer !== "hands")), wide, 200), label: h.id, sub: `${kind} (${hair.id})${HAT_MASK[h.id] ? "" : " · sans masque"}` });
        // mèches visibles au-dessus du milieu du chapeau, hors du chapeau
        const hb = assets.get(h.layers.hat!)?.m?.bboxNet;
        if (hb) {
          const hairC = compose(layers.filter((l) => l.layer === "hair_back" || l.layer === "hair_front"));
          const hatC = compose([{ src: h.layers.hat! }]);
          const ph = pixels(hairC), pt = pixels(hatC);
          const yMid = Math.round((hb[1] + hb[3]) / 2);
          let poke = 0;
          for (let y = 0; y < yMid; y++) for (let x = 0; x < AV_SIZE; x++) { const k = (y * AV_SIZE + x) * 4 + 3; if (ph[k] > 8 && pt[k] <= 8) poke++; }
          free(hairC, hatC);
          if (poke > 60) flag("meches-au-dessus-du-chapeau", "suspectée", `${h.id} + ${hair.id}`, `${poke} pixels de cheveux visibles au-dessus du milieu du chapeau${HAT_MASK[h.id] ? " malgré le masque" : " (chapeau sans masque)"}`);
        }
      }
    await add("05_chapeaux.png", "Planche 5 — Chapeaux sur coiffure courte, longue, volumineuse (mèches cachées : oui)", hatCells, 12, 200);
    // 6. lunettes
    const pickFaces = (re: RegExp[], g?: string) => re.map((r) => ITEMS.face.find((f) => r.test(f.label) && (!g || f.group === g)) ?? ITEMS.face[0]);
    const testFaces = pickFaces([/fin allongé|allongé/i, /^large|large arrondi/i, /^rond/i]);
    await add("06_lunettes.png", `Planche 6 — Lunettes sur 3 visages (${testFaces.map((f) => `${f.id} ${f.label}`).join(", ")})`,
      ITEMS.glasses.flatMap((g) => testFaces.map((f) => ({ c: crop(compose(only({ ...refHead(f.group === "fille"), face: f.id, glasses: g.id }, HEAD)), head, 200), label: g.id, sub: `${g.label} · ${f.id}` }))), 12, 200);
    // 7. barbes
    const maleFaces = ITEMS.face.filter((f) => f.group === "garcon");
    const beardFaces = [maleFaces[0], maleFaces.find((f) => /carré|mâchoire|large/i.test(f.label)) ?? maleFaces[1], maleFaces.find((f) => /fin|allong|amande/i.test(f.label)) ?? maleFaces[2]];
    await add("07_barbes.png", `Planche 7 — Barbes sur 3 visages masculins (${beardFaces.map((f) => f.id).join(", ")})`,
      ITEMS.facial_hair.flatMap((b) => beardFaces.map((f) => ({ c: crop(compose(only({ ...refHead(false), face: f.id, facial_hair: b.id }, HEAD)), head, 200), label: b.id, sub: `${b.label} · ${f.id}` }))), 12, 200);
    // 8. accessoires de main
    const accCells: Cell[] = [];
    for (const it of ITEMS.hand_item)
      for (const girl of [false, true])
        for (const side of ["hand_left", "hand_right"] as const)
          accCells.push({ c: crop(compose(layersOf({ ...refHead(girl), [side]: it.id })), full, 200), label: it.id, sub: `${it.label} · ${side === "hand_left" ? "gauche" : "droite"} · ${girl ? "torso_f" : "torso_m"}` });
    await add("08_accessoires.png", "Planche 8 — Accessoires de main, à gauche et à droite, sur deux tenues", accCells, 12, 200);
    // 9. avatars existants
    await add("09_avatars_existants.png", "Planche 9 — Avatars créés par les utilisateurs", users.map((u, i) => ({ c: userThumb.get(avatarRef(i)) ?? crop(compose(layersOf(u.avatar)), full, 240), label: avatarRef(i), sub: u.classe })), 10, 240);
    // 10. points d'ancrage
    const sample = users.length ? users.slice(0, 6).map((u, i) => ({ av: u.avatar, label: avatarRef(i) })) : [false, true].map((g) => ({ av: refHead(g), label: g ? "réf. fille" : "réf. garçon" }));
    const missing = REQUESTED_ANCHORS.filter((a) => !a.key).map((a) => a.name).join(", ");
    await add("10_points_ancrage.png", `Planche 10 — Points d'ancrage du pack. ABSENTS du système : ${missing}`, sample.map((s) => ({ c: anchorOverlay(compose(layersOf(s.av))), label: s.label, sub: "ancres du pack V3.1" })), 3, 512);
  }

  /* ---------- 6. avatars de test ---------- */
  if (has("06")) {
    const tests = testAvatars();
    // planches de 100 avatars, faites au fur et à mesure (on ne garde pas 275 vignettes en mémoire)
    let cells: { c: HTMLCanvasElement; label: string; sub?: string }[] = [];
    let first = 1;
    const flush = async () => {
      if (!cells.length) return;
      const last = first + cells.length - 1;
      await addPng(`06_Avatars_Test/planche_${String(Math.ceil(last / 100)).padStart(2, "0")}.png`, sheet(`Avatars de test ${first} à ${last}`, cells, 10, 200));
      free(...cells.map((x) => x.c));
      first = last + 1;
      cells = [];
    };
    const croppedHead: { ref: string; outside: number }[] = [];
    for (const [i, t] of tests.entries()) {
      if (i % 10 === 0) {
        say(`Avatars de test : ${i + 1} / ${tests.length}`);
        await tick();
      }
      const c = await renderAvatar(t.config);
      await zip.add(`06_Avatars_Test/png/${t.ref}.png`, await toPng(c));
      cells.push({ c: crop(c, DISPLAY_VIEWS.full, 200), label: t.ref, sub: t.tags.join(", ") });
      // éléments de la tête coupés dans les pastilles (cadrage « tete »)
      const headOnly = compose(layersOf(t.config).filter((l) => !["torso", "neck", "hands", "hand_left", "hand_right"].includes(l.layer)));
      const p = pixels(headOnly);
      const [vx, vy, vs] = VIEWS.tete;
      let out = 0;
      for (let y = 0; y < AV_SIZE; y++) for (let x = 0; x < AV_SIZE; x++) if (p[(y * AV_SIZE + x) * 4 + 3] > 8 && (x < vx || y < vy || x >= vx + vs || y >= vy + vs)) out++;
      free(headOnly);
      if (out > 200) croppedHead.push({ ref: t.ref, outside: out });
      if (cells.length === 100) await flush();
    }
    await flush();
    await zip.add("06_Avatars_Test/configurations.json", json({ graine: 20261201, generateur: "testAvatars() — lib/avatar/diagnostic.ts", nombre: tests.length, avatars: tests }));
    for (const c of croppedHead.sort((a, b) => b.outside - a.outside).slice(0, 40))
      flag("coupe-dans-les-pastilles", "suspectée", c.ref, `${c.outside} pixels de la tête (cheveux, chapeau…) hors du cadrage « tete » [${VIEWS.tete}] utilisé dans les jeux`);
  }

  /* ---------- 7. statistiques ---------- */
  if (has("07")) {
    await zip.add("07_Statistiques/statistiques.json", json(stats));
    const u = stats.utilisation as Record<string, { slot: string; items: { id: string; label: string; count: number; percent: number }[] }>;
    await zip.add("07_Statistiques/statistiques.md", `# Statistiques des avatars (${stats.resume.avecAvatar} avatars sur ${stats.resume.eleves} comptes)\n\n` +
      `- Avatars laissés par défaut : ${stats.resume.avatarParDefautInchange}\n- Styles garçon et fille mélangés : ${stats.resume.stylesMelanges.nombre} (${stats.resume.stylesMelanges.pourcent} %)\n- Accessoires par avatar : ${stats.resume.accessoiresParAvatar}\n` +
      `- Élèves : ${stats.elevesEtFormateurs.eleves.avecAvatar} avatars · formateurs (supposés d'après la classe) : ${stats.elevesEtFormateurs.formateurs.avecAvatar}\n\n` +
      SLOTS.map((s) => `## ${s.fr}\n\nPlus choisis : ${u[s.name].items.filter((i) => i.count).slice(0, 5).map((i) => `${i.id} ${i.label} (${i.count})`).join(", ") || "—"}\n\nJamais choisis (${u[s.name].items.filter((i) => !i.count).length}) : ${u[s.name].items.filter((i) => !i.count).map((i) => i.id).join(", ") || "—"}\n`).join("\n"));
  }
  for (const s of SLOTS) {
    const list = stats.utilisation[s.name].items;
    const never = list.filter((i) => !i.count);
    if (stats.resume.avecAvatar && never.length) flag("jamais-utilise", "information", s.name, `${never.length} élément(s) jamais choisi(s) : ${never.map((i) => i.id).join(", ")}`);
    const top = list[0];
    if (top && stats.resume.avecAvatar >= 5 && top.percent >= 30) flag("tres-populaire", "information", top.id, `${top.label} : ${top.percent} % des avatars (${s.fr})`);
  }

  /* ---------- 8. anomalies ---------- */
  const confirmed = anomalies.filter((a) => a.level === "confirmée");
  const suspected = anomalies.filter((a) => a.level === "suspectée");
  if (has("08")) {
    await zip.add("08_Rapports_Anomalies/anomalies.json", json({ avertissement: "Aucune anomalie détectée ne veut pas dire qu'un avatar est graphiquement réussi : voir les planches.", confirmees: confirmed, suspectees: suspected, informations: anomalies.filter((a) => a.level === "information"), impossibles: IMPOSSIBLE }));
    const md = (list: Anomaly[]) => list.map((a) => `- **${a.code}**${a.element ? ` · \`${a.element}\`` : ""} — ${a.detail}`).join("\n") || "_aucune_";
    await zip.add("08_Rapports_Anomalies/anomalies.md", `# Anomalies des avatars\n\n> Aucune erreur détectée ne veut pas dire qu'un avatar est graphiquement réussi : les planches doivent être examinées.\n\n## Confirmées techniquement (${confirmed.length})\n\n${md(confirmed)}\n\n## Suspectées (à vérifier à l'œil) (${suspected.length})\n\n${md(suspected)}\n\n## Informations\n\n${md(anomalies.filter((a) => a.level === "information"))}\n\n## Contrôles impossibles\n\n${IMPOSSIBLE.map((s) => `- ${s}`).join("\n")}\n`);
  }

  /* ---------- README ---------- */
  const sections = SECTIONS.filter((s) => on.has(s.id)).map((s) => s.dir);
  await zip.add("README.md", readme({
    generatedAt: now.toISOString(), users: users.length, tests: testAvatars().length, assets: catalog.length,
    missing: [...assets.values()].filter((a) => !a.bytes).length, sections, equalRender: equal, anomalies: { confirmed: confirmed.length, suspected: suspected.length },
  }));
  say("Assemblage de l'archive…");
  await tick();
  const all = on.size === SECTIONS.length;
  const name = all ? "Louppe_Games_Avatar_Diagnostic_Complet.zip" : `Louppe_Games_Avatar_Diagnostic_${[...on].sort().join("-")}.zip`;
  return { blob: zip.finish(), name, files: zip.count };
}

const IMPOSSIBLE = [
  "Comparer en image le rendu CSS de l'éditeur et l'export PNG : une page HTML ne peut pas être capturée en pixels depuis le navigateur. Seule l'identité « moteur d'export » = « rendu calque par calque du diagnostic » est vérifiée.",
  "Comparer avec les fichiers d'origine du pack (manifest.json, proportions_V3_1.json) : ils ne sont pas sur le site.",
  "Repérer les centres de tête, mentons, épaules, poignets et points d'attache : ces repères n'existent pas dans le système.",
  "Savoir si un compte inscrit appartient à un formateur : le site ne l'enregistre pas (classement supposé d'après le nom de la classe).",
  "Juger l'esthétique (harmonie des couleurs, styles qui jurent) : seules des mesures géométriques sont faites.",
];

/* ------------------------------ planches et superpositions ------------------------------ */

function sheet(title: string, cells: { c: HTMLCanvasElement; label: string; sub?: string }[], cols: number, size: number) {
  const LABEL = 40, TITLE = 56;
  const rows = Math.max(1, Math.ceil(cells.length / cols));
  const c = canvas(cols * size, TITLE + rows * (size + LABEL));
  const g = ctx2d(c);
  g.fillStyle = "#f4f1e8";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#1f2a1c";
  g.font = "bold 26px system-ui, sans-serif";
  g.textBaseline = "middle";
  g.fillText(title, 16, TITLE / 2, c.width - 32);
  g.textAlign = "center";
  cells.forEach((cell, i) => {
    const x = (i % cols) * size, y = TITLE + Math.floor(i / cols) * (size + LABEL);
    g.fillStyle = i % 2 ? "#e9e4d6" : "#efeadd";
    g.fillRect(x, y, size, size + LABEL);
    g.drawImage(cell.c, x, y, size, size);
    g.fillStyle = "#1f1f1f";
    g.font = "bold 15px system-ui, sans-serif";
    g.fillText(cell.label, x + size / 2, y + size + 12, size - 6);
    if (cell.sub) {
      g.font = "12px system-ui, sans-serif";
      g.fillStyle = "#555";
      g.fillText(cell.sub, x + size / 2, y + size + 29, size - 6);
    }
  });
  return c;
}

function anchorOverlay(src: HTMLCanvasElement) {
  const c = canvas(AV_SIZE);
  const g = ctx2d(c);
  g.drawImage(src, 0, 0);
  const A = ANCHORS as unknown as Record<string, number[] | number[][]>;
  const colors: Record<string, string> = { eyes: "#e6194b", brows: "#f58231", nose: "#3cb44b", mouth: "#4363d8", neck: "#911eb4", head_neck: "#f032e6", hands: "#008080" };
  g.font = "bold 11px system-ui, sans-serif";
  for (const [k, v] of Object.entries(A)) {
    const pts = (Array.isArray(v[0]) ? v : [v]) as number[][];
    for (const [x, y] of pts) {
      g.strokeStyle = colors[k] ?? "#000";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - 7, y);
      g.lineTo(x + 7, y);
      g.moveTo(x, y - 7);
      g.lineTo(x, y + 7);
      g.stroke();
      g.fillStyle = colors[k] ?? "#000";
      g.fillText(k, x + 8, y - 6);
    }
  }
  return c;
}

const BOX_COLORS = ["#e6194b", "#3cb44b", "#ffe119", "#4363d8", "#f58231", "#911eb4", "#42d4f4", "#f032e6", "#bfef45", "#fabed4", "#469990", "#dcbeff", "#9a6324", "#800000", "#aaffc3", "#808000", "#000075"];

function boxesOverlay(src: HTMLCanvasElement, layers: DrawLayer[], assets: Map<string, Asset>) {
  const LEG = 18 * Math.ceil(layers.length / 2) + 10;
  const c = canvas(AV_SIZE, AV_SIZE + LEG);
  const g = ctx2d(c);
  g.fillStyle = "#ffffff";
  g.fillRect(0, AV_SIZE, AV_SIZE, LEG);
  g.drawImage(src, 0, 0);
  g.font = "12px system-ui, sans-serif";
  layers.forEach((l, i) => {
    const b = assets.get(l.src)?.m?.bboxNet;
    const col = BOX_COLORS[i % BOX_COLORS.length];
    if (b) {
      g.strokeStyle = col;
      g.lineWidth = 1.5;
      g.strokeRect(b[0] + 0.5, b[1] + 0.5, b[2] - b[0] - 1, b[3] - b[1] - 1);
    }
    g.fillStyle = col;
    const lx = (i % 2) * 256 + 8, ly = AV_SIZE + 14 + Math.floor(i / 2) * 18;
    g.fillRect(lx, ly - 9, 10, 10);
    g.fillStyle = "#222";
    g.fillText(`${i + 1}. ${l.layer} ${b ? `[${b.join(",")}]` : "(vide)"}`, lx + 14, ly);
  });
  return c;
}

/** Dépassements : pixels sur le bord du canevas (rouge) et éléments de la tête hors du cadrage des pastilles (orange). */
function overflowOverlay(final: HTMLCanvasElement, headLayers: HTMLCanvasElement) {
  const c = canvas(AV_SIZE);
  const g = ctx2d(c);
  g.globalAlpha = 0.55;
  g.drawImage(final, 0, 0);
  g.globalAlpha = 1;
  const img = g.getImageData(0, 0, AV_SIZE, AV_SIZE);
  const f = pixels(final), h = pixels(headLayers);
  const [vx, vy, vs] = VIEWS.tete;
  for (let y = 0; y < AV_SIZE; y++)
    for (let x = 0; x < AV_SIZE; x++) {
      const k = (y * AV_SIZE + x) * 4;
      const edge = (x === 0 || y === 0 || x === AV_SIZE - 1 || y === AV_SIZE - 1) && f[k + 3] > 8;
      const out = h[k + 3] > 8 && (x < vx || y < vy || x >= vx + vs || y >= vy + vs);
      if (edge || out) {
        img.data[k] = edge ? 230 : 255;
        img.data[k + 1] = edge ? 20 : 140;
        img.data[k + 2] = edge ? 20 : 0;
        img.data[k + 3] = 255;
      }
    }
  g.putImageData(img, 0, 0);
  g.strokeStyle = "#0066ff";
  g.lineWidth = 2;
  g.setLineDash([6, 4]);
  g.strokeRect(vx, vy, vs, vs);
  g.setLineDash([]);
  g.fillStyle = "#0066ff";
  g.font = "bold 11px system-ui, sans-serif";
  g.fillText("cadrage des pastilles", vx + 4, vy + vs - 6);
  g.fillStyle = "#e61414";
  g.fillText("rouge : touche le bord du canevas", 6, 14);
  g.fillStyle = "#ff8c00";
  g.fillText("orange : tête hors du cadrage", 6, 28);
  return c;
}

