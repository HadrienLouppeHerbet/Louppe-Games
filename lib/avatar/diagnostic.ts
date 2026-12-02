/**
 * Diagnostic des avatars — partie sans image (utilisable côté serveur, navigateur et tests) :
 * catalogue de tous les fichiers du pack, contrôles des métadonnées, avatars de test reproductibles,
 * statistiques enrichies, proportions, README de l'archive.
 * Rien ici ne modifie le pack, les avatars ni les règles de composition : on lit et on décrit.
 */
import { ANCHORS, BASE_LAYERS, CONFLICTS, HAT_MASK, ITEMS, LAYER_ORDER, type Box, type PackItem, type PackLayer } from "./pack.ts";
import { AV_SIZE, choices, DEFAULT_AVATAR, findItem, hasConflict, SLOTS, type AvatarConfig, type Category, type SlotName } from "./avatar.ts";
import { AVATAR_FILES, BUILD_INFO } from "./avatar-files.generated.ts";
import { GRIP_MASKS, GRIP_OVERLAYS } from "./adjustments.generated.ts";
import { MEASURED_PROPORTIONS } from "./diagnostic-proportions.ts";
import { avatarRef, buildAvatarReport, withAvatars, type ExportStudent } from "./export.ts";

export const PACK_VERSION = "Avatar MFR Premium V3.1";
export const DIAGNOSTIC_VERSION = "1.0";
export { BUILD_INFO };

/** Cadrages d'affichage (copie de components/AvatarView.tsx, vérifiée par le test du diagnostic). */
export const DISPLAY_VIEWS = { full: [0, 0, AV_SIZE], tete: [113, 20, 286] } as const;

/* ------------------------------ catalogue des fichiers ------------------------------ */

/** Dossier de l'archive pour chaque type de calque (01_Assets_Originaux/<dossier>/<chemin d'origine>). */
export const LAYER_FOLDER: Record<PackLayer | "mask" | "unused", string> = {
  face: "01_visages", eyes: "02_yeux", brows: "03_sourcils", nose: "04_nez", mouth: "05_bouches",
  hair_front: "06_coiffures_avant", hair_back: "07_coiffures_arriere", facial_hair: "08_barbes_moustaches",
  torso: "09_bustes_vetements", hands: "10_mains", glasses: "11_lunettes", face_accessory: "12_accessoires_visage",
  hat: "13_chapeaux", hand_left: "14_accessoires_main_gauche", hand_right: "15_accessoires_main_droite",
  mask: "16_masques", ears: "17_autres/oreilles", neck: "17_autres/cou", unused: "17_autres/non_references",
};

export const CATEGORY_SLOT = Object.fromEntries(SLOTS.flatMap((s) => s.cats.map((c) => [c, s.name]))) as Record<Category, SlotName>;

export type AssetUse = { itemId: string | null; category: Category | "base" | "mask"; slot: SlotName | null; layer: PackLayer | "mask" };
export type AssetFile = { path: string; folder: string; zipPath: string; uses: AssetUse[]; referenced: boolean };

/** Tous les fichiers PNG : ceux du pack (avec leurs usages) puis ceux présents dans public/avatar sans être utilisés. */
export function assetCatalog(): AssetFile[] {
  const map = new Map<string, AssetFile>();
  const add = (path: string, use: AssetUse) => {
    const folder = LAYER_FOLDER[use.layer];
    const f = map.get(path) ?? { path, folder, zipPath: `01_Assets_Originaux/${folder}/${path}`, uses: [], referenced: true };
    f.uses.push(use);
    map.set(path, f);
  };
  for (const cat of Object.keys(ITEMS) as Category[])
    for (const it of ITEMS[cat])
      for (const [layer, path] of Object.entries(it.layers)) add(path!, { itemId: it.id, category: cat, slot: CATEGORY_SLOT[cat], layer: layer as PackLayer });
  add(BASE_LAYERS.neck, { itemId: null, category: "base", slot: null, layer: "neck" });
  add(BASE_LAYERS.hands, { itemId: null, category: "base", slot: null, layer: "hands" });
  for (const [hat, path] of Object.entries(HAT_MASK)) {
    add(path, { itemId: hat, category: "mask", slot: "hat", layer: "mask" });
    add(path.replace(/^masques\//,"masques_v32/"), { itemId: hat, category: "mask", slot: "hat", layer: "mask" }); // V3.2, celui utilisé
  }
  // V3.2 : calques « prise » des objets tenus et masques des prises par tenue
  for (const cat of Object.keys(ITEMS) as Category[])
    for (const it of ITEMS[cat])
      for (const [layer, path] of Object.entries(it.layers)) {
        if ((layer === "hand_left" || layer === "hand_right") && GRIP_OVERLAYS[path!]) add(GRIP_OVERLAYS[path!], { itemId: it.id, category: cat, slot: CATEGORY_SLOT[cat], layer });
        if (layer === "torso" && GRIP_MASKS[path!]) add(GRIP_MASKS[path!], { itemId: it.id, category: "mask", slot: "torso", layer: "mask" });
      }
  for (const f of AVATAR_FILES)
    if (!map.has(f.path) && f.path.toLowerCase().endsWith(".png"))
      map.set(f.path, { path: f.path, folder: LAYER_FOLDER.unused, zipPath: `01_Assets_Originaux/${LAYER_FOLDER.unused}/${f.path}`, uses: [], referenced: false });
  return [...map.values()];
}

/** Groupe d'un élément : valeur réelle du pack, et groupe déduit (avec sa source). */
export function groupOf(cat: Category, it: PackItem) {
  const raw = it.group ?? null;
  if (raw) return { raw, deduced: raw === "garcon" ? "masculin" : raw === "fille" ? "féminin" : raw, source: "champ « group » du pack" };
  if (cat.endsWith("_m")) return { raw, deduced: "masculin", source: `catégorie ${cat}` };
  if (cat.endsWith("_f")) return { raw, deduced: "féminin", source: `catégorie ${cat}` };
  return { raw, deduced: "mixte", source: "aucun groupe : proposé à tous" };
}

/** Ancres du pack qui concernent un calque (null s'il n'y en a pas). */
export function anchorsFor(layer: PackLayer | "mask"): Record<string, unknown> | null {
  const A = ANCHORS as Record<string, unknown>;
  const m: Partial<Record<string, string[]>> = {
    eyes: ["eyes"], brows: ["brows"], nose: ["nose"], mouth: ["mouth"], neck: ["neck", "head_neck"], face: ["head_neck"], ears: ["head_neck"],
    hands: ["hands"], hand_left: ["hands"], hand_right: ["hands"],
  };
  const keys = m[layer];
  return keys ? Object.fromEntries(keys.map((k) => [k, A[k]])) : null;
}

/** Repères demandés pour l'audit : présents ou absents du système. */
export const REQUESTED_ANCHORS: { name: string; key: string | null; note: string }[] = [
  { name: "Centre de la tête", key: null, note: "absent du pack (non défini)" },
  { name: "Position des yeux", key: "eyes", note: "ANCHORS.eyes (gauche, droite)" },
  { name: "Position des sourcils", key: "brows", note: "ANCHORS.brows" },
  { name: "Position du nez", key: "nose", note: "ANCHORS.nose" },
  { name: "Position de la bouche", key: "mouth", note: "ANCHORS.mouth" },
  { name: "Position du menton", key: null, note: "absent du pack ; seul « head_neck » (raccord tête-cou) existe" },
  { name: "Position du cou", key: "neck", note: "ANCHORS.neck et ANCHORS.head_neck" },
  { name: "Position des épaules", key: null, note: "absent du pack" },
  { name: "Position des poignets", key: null, note: "absent du pack" },
  { name: "Position des mains", key: "hands", note: "ANCHORS.hands (gauche, droite à l'écran)" },
  { name: "Point d'attache des accessoires", key: null, note: "absent : les accessoires de main sont des PNG déjà positionnés sur la main" },
  { name: "Point d'attache des chapeaux", key: null, note: "absent : les chapeaux sont des PNG déjà positionnés ; seuls des masques de cheveux existent" },
];

/* ------------------------------ contrôles des métadonnées ------------------------------ */

export type Anomaly = { code: string; level: "confirmée" | "suspectée" | "information"; element: string | null; detail: string };

const EXPECTED_LAYERS: Record<Category, PackLayer[]> = {
  face: ["face", "ears"], eyes: ["eyes"], brows: ["brows"], mouth: ["mouth"], nose: ["nose"], hair_m: ["hair_front", "hair_back"], hair_f: ["hair_front", "hair_back"],
  torso_m: ["torso"], torso_f: ["torso"], hat: ["hat"], glasses: ["glasses"], hand_item: ["hand_left", "hand_right"], facial_hair: ["facial_hair"], face_accessory: ["face_accessory"],
};

/** Contrôles qui ne demandent pas d'ouvrir les images. */
export function staticChecks(): Anomaly[] {
  const out: Anomaly[] = [];
  const ids = new Map<string, number>();
  for (const cat of Object.keys(ITEMS) as Category[])
    for (const it of ITEMS[cat]) {
      ids.set(it.id, (ids.get(it.id) ?? 0) + 1);
      for (const l of Object.keys(it.layers) as PackLayer[])
        if (!EXPECTED_LAYERS[cat].includes(l)) out.push({ code: "categorie-incorrecte", level: "confirmée", element: it.id, detail: `calque « ${l} » inattendu dans la catégorie ${cat}` });
      for (const l of Object.keys(it.layers)) if (!it.boxes[l as PackLayer]) out.push({ code: "boite-manquante", level: "confirmée", element: it.id, detail: `pas de rectangle englobant dans pack.ts pour le calque ${l}` });
      if (!Object.keys(it.layers).length) out.push({ code: "element-sans-calque", level: "confirmée", element: it.id, detail: "aucun fichier PNG" });
      const g = it.group;
      if (g && g !== "garcon" && g !== "fille") out.push({ code: "groupe-inconnu", level: "confirmée", element: it.id, detail: `groupe « ${g} »` });
      if ((cat.endsWith("_m") && g === "fille") || (cat.endsWith("_f") && g === "garcon"))
        out.push({ code: "groupe-contradictoire", level: "confirmée", element: it.id, detail: `catégorie ${cat} mais groupe « ${g} »` });
    }
  for (const [id, n] of ids) if (n > 1) out.push({ code: "identifiant-duplique", level: "confirmée", element: id, detail: `${n} éléments ont cet identifiant` });
  for (const s of SLOTS) {
    const labels = new Map<string, string[]>();
    for (const it of choices(s.name)) labels.set(it.label.toLowerCase(), [...(labels.get(it.label.toLowerCase()) ?? []), it.id]);
    for (const [label, list] of labels) if (list.length > 1) out.push({ code: "nom-duplique", level: "confirmée", element: list.join(", "), detail: `même nom affiché « ${label} » dans l'emplacement ${s.fr}` });
  }
  // boîtes identiques entre éléments différents (métadonnées probablement génériques)
  const sameBox = new Map<string, string[]>();
  for (const cat of Object.keys(ITEMS) as Category[])
    for (const it of ITEMS[cat]) for (const [l, b] of Object.entries(it.boxes)) sameBox.set(`${cat}:${l}:${b}`, [...(sameBox.get(`${cat}:${l}:${b}`) ?? []), it.id]);
  for (const [k, list] of sameBox)
    if (list.length > 1) out.push({ code: "boites-identiques", level: "suspectée", element: list.join(", "), detail: `même rectangle englobant dans pack.ts (${k.split(":").slice(1).join(" ")}) : à comparer à la zone réellement mesurée` });
  // fichiers partagés par plusieurs éléments
  for (const f of assetCatalog())
    if (f.uses.length > 1 && f.uses.some((u) => u.layer !== "ears"))
      out.push({ code: "fichier-partage", level: "information", element: f.uses.map((u) => u.itemId).join(", "), detail: `${f.path} utilisé par plusieurs éléments` });
  for (const f of assetCatalog()) if (!f.referenced) out.push({ code: "fichier-non-reference", level: "information", element: f.path, detail: "présent dans public/avatar mais jamais utilisé par le moteur" });
  for (const h of ITEMS.hat) if (!HAT_MASK[h.id]) out.push({ code: "chapeau-sans-masque", level: "suspectée", element: h.id, detail: "pas de masque : les mèches ne peuvent pas être cachées sous ce chapeau (l'option n'est pas proposée)" });
  for (const k of Object.keys(HAT_MASK)) if (!ITEMS.hat.some((h) => h.id === k)) out.push({ code: "masque-orphelin", level: "confirmée", element: k, detail: "masque pour un chapeau inexistant" });
  if (!CONFLICTS.length) out.push({ code: "incompatibilites-vides", level: "information", element: null, detail: "la liste CONFLICTS du pack est vide : seule la règle cache-œil + lunettes est appliquée" });
  for (const a of REQUESTED_ANCHORS) if (!a.key) out.push({ code: "ancre-manquante", level: "confirmée", element: null, detail: `${a.name} : ${a.note}` });
  for (const cat of ["hair_f"] as Category[])
    for (const it of ITEMS[cat]) if (!it.layers.hair_back) out.push({ code: "coiffure-sans-arriere", level: "information", element: it.id, detail: "pas de calque arrière" });
  return out;
}

/* ------------------------------ avatars de test reproductibles ------------------------------ */

export const TEST_SEED = 20261201;

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const area = (b?: Box) => (b ? (b[2] - b[0]) * (b[3] - b[1]) : 0);
const itemArea = (it: PackItem) => Object.values(it.boxes).reduce((s, b) => s + area(b as Box), 0);
const byArea = (list: PackItem[]) => [...list].sort((a, b) => itemArea(b) - itemArea(a) || a.id.localeCompare(b.id));

export type TestAvatar = { ref: string; tags: string[]; config: AvatarConfig };

/** Au moins 200 avatars de test, graine fixe : tout le catalogue + des cas difficiles. */
export function testAvatars(seed = TEST_SEED): TestAvatar[] {
  const rng = mulberry32(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  const ids = (cat: Category, group?: string) => ITEMS[cat].filter((i) => !group || !i.group || i.group === group);
  const base = (girl: boolean): AvatarConfig => {
    const g = girl ? "fille" : "garcon";
    return {
      face: pick(ids("face", g)).id, eyes: pick(ids("eyes", g)).id, brows: pick(ids("brows", g)).id, nose: pick(ids("nose")).id, mouth: pick(ids("mouth", g)).id,
      hair: pick(ids(girl ? "hair_f" : "hair_m")).id, torso: pick(ids(girl ? "torso_f" : "torso_m")).id,
      facial_hair: null, face_accessory: null, glasses: null, hat: null, hand_left: null, hand_right: null,
    };
  };
  const out: TestAvatar[] = [];
  const push = (tags: string[], av: AvatarConfig) => {
    // un défaut connu (cache-œil + lunettes) n'est pas un cas réaliste : on retire les lunettes
    if (hasConflict(av)) av = { ...av, glasses: null };
    if (hasConflict(av)) av = { ...av, face_accessory: null };
    out.push({ ref: `T${String(out.length + 1).padStart(3, "0")}`, tags, config: av });
  };

  // 1. couverture : chaque élément de chaque emplacement au moins une fois (tour de rôle)
  const K = Math.max(...SLOTS.map((s) => choices(s.name).length));
  for (let k = 0; k < K; k++) {
    const av = base(k % 2 === 1);
    for (const s of SLOTS) {
      const list = choices(s.name);
      if (s.name === "hand_right") av[s.name] = list[(k + 7) % list.length].id;
      else if (!s.optional || k < list.length) av[s.name] = list[k % list.length].id;
    }
    push(["couverture"], av);
  }
  // éléments perdus à cause d'une correction de conflit
  const used = new Set(out.flatMap((t) => SLOTS.map((s) => t.config[s.name]).filter(Boolean) as string[]));
  for (const s of SLOTS) for (const it of choices(s.name)) if (!used.has(it.id)) push(["couverture", "rattrapage"], { ...base(it.group === "fille"), [s.name]: it.id });

  // 2. cas difficiles (14 avatars par cas)
  const N = 14;
  const faces = ITEMS.face;
  const faceBy = (re: RegExp) => faces.filter((f) => re.test(f.label));
  const hairs = [...ITEMS.hair_m, ...ITEMS.hair_f];
  const scen: [string, (i: number) => AvatarConfig][] = [
    ["visage-large", (i) => ({ ...base(i % 2 === 1), face: faceBy(/large|carré|robuste|hexagonal|trapèze|mâchoire/i)[i % faceBy(/large|carré|robuste|hexagonal|trapèze|mâchoire/i).length].id })],
    ["visage-etroit", (i) => ({ ...base(i % 2 === 1), face: faceBy(/fin|amande|allongé|rectang/i)[i % faceBy(/fin|amande|allongé|rectang/i).length].id })],
    ["visage-rond", (i) => ({ ...base(i % 2 === 1), face: faceBy(/rond|arrondi|joues/i)[i % faceBy(/rond|arrondi|joues/i).length].id })],
    ["visage-allonge", (i) => ({ ...base(i % 2 === 1), face: faceBy(/allong|ovale|rectang|poire/i)[i % faceBy(/allong|ovale|rectang|poire/i).length].id })],
    ["coiffure-courte", (i) => ({ ...base(false), hair: [...ITEMS.hair_m].sort((a, b) => itemArea(a) - itemArea(b))[i % 8].id })],
    ["coiffure-longue", (i) => ({ ...base(true), hair: [...ITEMS.hair_f].sort((a, b) => (b.boxes.hair_back?.[3] ?? 0) - (a.boxes.hair_back?.[3] ?? 0))[i % 8].id })],
    ["coiffure-volumineuse", (i) => ({ ...base(i % 2 === 1), hair: byArea(hairs)[i % 8].id })],
    ["vetement-garcon", (i) => ({ ...base(false), torso: ITEMS.torso_m[(i * 2) % ITEMS.torso_m.length].id })],
    ["vetement-fille", (i) => ({ ...base(true), torso: ITEMS.torso_f[(i * 2) % ITEMS.torso_f.length].id })],
    ["lunettes", (i) => ({ ...base(i % 2 === 1), glasses: ITEMS.glasses[(i + 3) % ITEMS.glasses.length].id })],
    ["grande-barbe", (i) => ({ ...base(false), facial_hair: byArea(ITEMS.facial_hair)[i % 6].id })],
    ["chapeau-volumineux", (i) => ({ ...base(i % 2 === 1), hair: byArea(hairs)[i % 5].id, hat: byArea(ITEMS.hat)[i % 6].id })],
    ["accessoire-encombrant", (i) => ({ ...base(i % 2 === 1), hand_left: byArea(ITEMS.hand_item)[i % 5].id, hand_right: byArea(ITEMS.hand_item)[(i + 1) % 5].id })],
    ["double-accessoire", (i) => ({ ...base(i % 2 === 1), hand_left: pick(ITEMS.hand_item).id, hand_right: pick(ITEMS.hand_item).id, glasses: pick(ITEMS.glasses).id, face_accessory: pick(ITEMS.face_accessory).id })],
    ["styles-melanges", (i) => {
      const girl = i % 2 === 1;
      const other = girl ? "garcon" : "fille";
      return { ...base(girl), hair: pick(ITEMS[girl ? "hair_m" : "hair_f"]).id, torso: pick(ITEMS[girl ? "torso_m" : "torso_f"]).id, eyes: pick(ids("eyes", other)).id };
    }],
    ["superposition-complexe", (i) => ({
      ...base(i % 2 === 1), hair: byArea(hairs)[i % 10].id, hat: pick(ITEMS.hat).id, glasses: pick(ITEMS.glasses).id, facial_hair: pick(ITEMS.facial_hair).id,
      face_accessory: pick(ITEMS.face_accessory).id, hand_left: pick(ITEMS.hand_item).id, hand_right: pick(ITEMS.hand_item).id, tuck: i % 3 !== 0,
    })],
  ];
  for (const [tag, make] of scen) for (let i = 0; i < N; i++) push([tag], make(i));
  return out;
}

/* ------------------------------ statistiques ------------------------------ */

/** Rôle supposé d'après le nom de la classe (le site n'enregistre pas si un compte inscrit est celui d'un formateur). */
export const STAFF_CLASS = /formateur|formatrice|enseignant|prof|staff|équipe|equipe|adulte/i;

export function enrichedStats(students: ExportStudent[]) {
  const avs = withAvatars(students);
  const base = buildAvatarReport(students);
  const label = (id: string | null | undefined) => (id ? `${id} (${findItem(id)?.item.label ?? "?"})` : "aucun");
  const pairs = (a: SlotName, b: SlotName | SlotName[]) => {
    const m = new Map<string, number>();
    for (const x of avs)
      for (const s of Array.isArray(b) ? b : [b]) {
        if (!x.avatar[s] && Array.isArray(b)) continue;
        const k = `${label(x.avatar[a])} + ${label(x.avatar[s])}`;
        m.set(k, (m.get(k) ?? 0) + 1);
      }
    return [...m.entries()].sort((p, q) => q[1] - p[1]).slice(0, 25).map(([combo, count]) => ({ combo, count }));
  };
  const top = (slots: SlotName[]) => Object.fromEntries(slots.map((s) => [s, base.utilisation[s].items.filter((i) => i.count > 0).slice(0, 10)]));
  const staff = students.filter((s) => STAFF_CLASS.test(s.classe));
  const pupils = students.filter((s) => !STAFF_CLASS.test(s.classe));
  return {
    ...base,
    popularite: {
      vetements: top(["torso"]),
      coiffures: top(["hair"]),
      accessoires: top(["hat", "glasses", "face_accessory", "facial_hair", "hand_left", "hand_right"]),
      expressions: top(["eyes", "brows", "mouth", "nose"]),
    },
    associations: {
      formeVisageEtCoiffure: pairs("face", "hair"),
      vetementEtAccessoires: pairs("torso", ["hat", "glasses", "hand_left", "hand_right", "face_accessory"]),
    },
    groupes: {
      controle: staticChecks().filter((a) => a.code.startsWith("groupe")),
      note: "Les visages, yeux, sourcils et bouches ont un groupe « garcon » ou « fille » ; nez, chapeaux, lunettes, barbes et accessoires n'en ont pas (proposés à tous) ; coiffures et tenues sont séparées par catégorie (hair_m / hair_f, torso_m / torso_f).",
    },
    elevesEtFormateurs: {
      methode: `Le site ne distingue pas les comptes de formateurs : un avatar est compté « formateur » si le nom de sa classe correspond à ${STAFF_CLASS}. Classement supposé, à vérifier.`,
      eleves: { comptes: pupils.length, avecAvatar: withAvatars(pupils).length, rapport: pupils.length ? buildAvatarReport(pupils).utilisation : null },
      formateurs: { comptes: staff.length, avecAvatar: withAvatars(staff).length, rapport: staff.length ? buildAvatarReport(staff).utilisation : null },
    },
  };
}

/* ------------------------------ proportions ------------------------------ */

export function currentProportions() {
  const M = MEASURED_PROPORTIONS;
  const d = M.parDossier as Record<string, { sxMedian: number; syMedian: number; sxMin: number; sxMax: number; syMin: number; syMax: number }>;
  const head = ["visages", "oreilles", "yeux", "sourcils", "nez", "bouches", "cheveux_garcon", "cheveux_fille", "chapeaux", "lunettes", "barbes", "accessoires_visage"];
  const torso = ["vetements_garcon", "vetements_fille", "hoodies"];
  return {
    resume:
      "Aucune transformation n'est appliquée au moment de l'affichage : chaque PNG 512 × 512 est posé en (0, 0), sans redimensionnement, rotation ni décalage. Les proportions V3.1 ont été appliquées une fois pour toutes dans les fichiers PNG (commit 81c51c8). Seule la taille d'affichage finale change (mise à l'échelle uniforme de l'avatar entier) et, pour les pastilles, le cadrage.",
    parametresTheoriquesV31: { tete: 0.85, largeurBuste: 1.13, hauteurBuste: 1.2, mains: 1.04, degagementCou_px: 1 },
    verification: {
      methode: M.source,
      precision: M.precision,
      tete: { theorie: 0.85, mesureMediane: head.map((f) => ({ dossier: f, sx: d[f]?.sxMedian, sy: d[f]?.syMedian })), conclusion: "conforme (0,85 à 0,88 selon les éléments, les petits éléments étant les plus imprécis à mesurer)" },
      largeurBuste: { theorie: 1.13, mesure: torso.map((f) => ({ dossier: f, sx: d[f]?.sxMedian })), conclusion: "conforme (1,1325)" },
      hauteurBuste: { theorie: 1.2, mesure: torso.map((f) => ({ dossier: f, sy: d[f]?.syMedian })), conclusion: "conforme (1,2047 à 1,2059)" },
      mains: { theorie: 1.04, mesure: M.mainsSeparees, conclusion: "≈ 1,05 mesuré, conforme à la précision près ; l'écart entre les deux mains a augmenté (positions écartées)" },
      accessoiresDeMain: { theorie: null, mesure: d.accessoires_main, conclusion: "NON agrandis (×1,00) : seulement déplacés (≈ ±16 px horizontalement, −10,5 px verticalement) pour suivre les mains. Écart possible avec les mains agrandies de 4 à 5 %." },
      cou: { theorie: "dégagement de 1 px", mesure: { ancreRaccordTete: (ANCHORS as Record<string, unknown>).head_neck, ancreCou: (ANCHORS as Record<string, unknown>).neck, png: d.base }, conclusion: "les ancres head_neck (y = 286,2) et neck (y = 287,2) sont bien écartées de 1 px ; le PNG du cou a été agrandi (×1,14 × 1,23) et remonté de 32,5 px" },
      masques: { mesure: d.masques, conclusion: "masques des chapeaux non redimensionnés (×1,00) alors que les chapeaux et cheveux ont été réduits à 85 % : à vérifier visuellement (planche 5)" },
    },
    ancresV3: M.ancresV3,
    ancresV31: ANCHORS,
    contextes: {
      editeur: { fichier: "components/AvatarView.tsx (LayerStack)", rendu: "empilement d'<img> en position absolue, largeur et hauteur 100 % d'un carré, cadrage « full » [0, 0, 512]", masque: "CSS mask-image (mask-size 100 % 100 %) sur les calques de cheveux", vignettes: "app/profil/page.tsx : sous-ensemble de calques et cadrage carré autour des rectangles englobants du pack (focus)" },
      jeuxEtProfils: { fichier: "components/AvatarView.tsx (Who, StudentBar…)", rendu: "mêmes calques que l'éditeur, cadrage « tete » [113, 20, 286] pour les pastilles", tailles: "22 à 40 px selon l'endroit" },
      exportPng: { fichier: "lib/avatar/render.ts", rendu: "canvas 512 × 512, drawImage en (0, 0, 512, 512), masque par « destination-in »" },
      premierExport: { fichier: "components/admin/AvatarExport.tsx", rendu: "copie du rendu canvas, cellule 256 px" },
      identiques: "Mêmes calques, même ordre, mêmes positions (0, 0) et aucune transformation dans tous les contextes. Différences possibles : lissage du navigateur lors de la réduction d'échelle (CSS contre canvas) et cadrage des pastilles.",
      verificationAutomatique: "Le diagnostic compare pixel à pixel le moteur d'export (render.ts) et le rendu des planches ; il ne peut PAS capturer l'affichage CSS de l'éditeur (pas d'accès aux pixels d'une page HTML depuis le navigateur).",
    },
    vues: DISPLAY_VIEWS,
  };
}

/* ------------------------------ README ------------------------------ */

export function readme(info: { generatedAt: string; users: number; tests: number; assets: number; missing: number; sections: string[]; equalRender: string; anomalies: { confirmed: number; suspected: number } }) {
  return `# Diagnostic des avatars — Louppe Games

Archive générée le ${info.generatedAt} depuis l'espace formateur (bouton « Exporter le diagnostic complet des avatars »).
Version du diagnostic : ${DIAGNOSTIC_VERSION}.${BUILD_INFO.builtAt ? ` Site compilé le ${BUILD_INFO.builtAt}` : " Site compilé en local"}${BUILD_INFO.commit ? ` (commit ${BUILD_INFO.commit.slice(0, 7)})` : ""}.

Sections présentes dans cette archive : ${info.sections.join(", ")}.

## Versions

- **Pack graphique** : ${PACK_VERSION} (PNG dans \`public/avatar\`, catalogue généré dans \`lib/avatar/pack.ts\` à partir de \`manifest.json\` + \`proportions_V3_1.json\`). Ces deux fichiers JSON d'origine ne sont **pas** dans le dépôt du site : seule leur traduction \`pack.ts\` l'est.
- **Moteur de rendu** : celui du site au commit indiqué ci-dessus (\`lib/avatar/avatar.ts\` → \`layersOf\`, \`components/AvatarView.tsx\`, \`lib/avatar/render.ts\`). Il n'a pas de numéro de version propre.

## Contenu

| Dossier | Contenu |
|---|---|
| \`01_Assets_Originaux/\` | Les fichiers PNG d'origine, octet pour octet, rangés par catégorie puis selon leur chemin d'origine (${info.assets} fichiers${info.missing ? `, ${info.missing} introuvables` : ""}). \`17_autres/non_references\` : fichiers présents mais jamais utilisés. |
| \`02_Code_Source/\` | Les fichiers sources liés aux avatars (rôle de chacun dans \`INDEX.md\`), et les règles CSS extraites. Aucun secret (contrôle automatique à la compilation). |
| \`03_Configurations/\` | \`assets-diagnostic.json\` (chaque élément et chaque fichier), \`proportions-actuelles.json\`, \`pack-config.json\` (configuration brute du moteur), \`proportions-v3-v31-mesures.json\`. |
| \`04_Avatars_Utilisateurs/\` | Un dossier par avatar enregistré (${info.users}), numérotés A001… comme dans le premier export. |
| \`05_Planches_Comparatives/\` | Les 10 planches (identifiants sous chaque aperçu). |
| \`06_Avatars_Test/\` | ${info.tests} avatars de test reproductibles (PNG + \`configurations.json\` + planches). |
| \`07_Statistiques/\` | Statistiques d'utilisation enrichies (\`statistiques.json\`) et résumé (\`statistiques.md\`). |
| \`08_Rapports_Anomalies/\` | \`anomalies.json\` et \`anomalies.md\` (${info.anomalies.confirmed} confirmées, ${info.anomalies.suspected} suspectées). |

## Assemblage d'un avatar

1. Un avatar enregistré est un objet JSON : un identifiant d'élément par emplacement (\`face\`, \`eyes\`, \`brows\`, \`nose\`, \`mouth\`, \`hair\`, \`torso\`, et les facultatifs \`facial_hair\`, \`face_accessory\`, \`glasses\`, \`hat\`, \`hand_left\`, \`hand_right\`), plus \`tuck\` (cacher les mèches sous le chapeau, vrai par défaut).
2. \`layersOf(avatar)\` parcourt l'ordre des calques ci-dessous et prend, pour chaque calque, le PNG de l'élément choisi (le cou et les mains sont communs à tous).
3. Chaque PNG est un canevas **512 × 512** dessiné en **(0, 0)**, sans redimensionnement, rotation ni décalage. Les positions sont donc « cuites » dans les PNG.
4. Si un chapeau a un masque et que \`tuck\` n'est pas faux, les calques \`hair_back\` et \`hair_front\` sont découpés par ce masque (zones opaques du masque = cheveux visibles).
5. Validation à l'enregistrement et au chargement (\`cleanAvatar\`) : identifiants inconnus refusés ou remplacés par l'élément par défaut, et refus du cache-œil avec des lunettes.

## Ordre des calques (du fond vers l'avant)

${LAYER_ORDER.map((l, i) => `${i + 1}. \`${l}\``).join("\n")}

## Transformations

Aucune à l'exécution (échelle 1, rotation 0, décalage 0, origine (0, 0)). Les proportions V3.1 ont été appliquées dans les PNG ; leur vérification mesurée est dans \`03_Configurations/proportions-actuelles.json\`. Seule la taille d'affichage change (l'avatar entier est mis à l'échelle de façon uniforme), et les pastilles « tête » affichent le carré [x = 113, y = 20, côté 286].

## Conventions de nommage

- Éléments : \`<catégorie>_<numéro>\` (ex. \`face_01\`, \`hair_f_12\`, \`hand_item_03\`). Le même accessoire de main a deux fichiers (gauche et droite).
- Avatars d'utilisateurs : \`A001\`… (ordre : classe, puis l'ordre de la liste du formateur) ; avatars de test : \`T001\`….
- Calques isolés : \`calques/<ordre>_<calque>.png\`.

## Systèmes de coordonnées

Pixels du canevas 512 × 512, origine en haut à gauche, x vers la droite, y vers le bas. « Gauche » et « droite » des mains : côté écran. Rectangles englobants : [x0, y0, x1, y1] avec x1 et y1 exclus. Zone mesurée : pixels d'opacité > 0 (et > 8/255 pour la valeur « nette »).

## Informations manquantes

- Fichiers \`manifest.json\` et \`proportions_V3_1.json\` du pack d'origine (absents du site).
- Ancres absentes du système : centre de la tête, menton, épaules, poignets, attache des accessoires, attache des chapeaux.
- Aucune liste d'incompatibilités mesurées (\`CONFLICTS\` est vide) ; seule la règle « cache-œil + lunettes » existe.
- Le site ne sait pas si un compte inscrit appartient à un formateur : la séparation élèves / formateurs est supposée d'après le nom de la classe.

## Limitations du diagnostic

- Le rendu CSS de l'éditeur ne peut pas être capturé en image depuis le navigateur : seule l'égalité entre le moteur d'export PNG et le rendu des planches est vérifiée (${info.equalRender}).
- Les anomalies « suspectées » viennent de mesures géométriques (dépassements, écarts aux ancres, mèches au-dessus d'un chapeau…) : elles doivent être confirmées à l'œil.
- **Aucune erreur détectée ne veut pas dire qu'un avatar est graphiquement réussi** : les planches sont là pour l'examen visuel.
- Les rapports de proportions V3 → V3.1 ont été mesurés une fois, à partir de l'historique git (le site n'a pas accès aux anciens PNG).

## Avatars de test

Générés par \`testAvatars()\` (\`lib/avatar/diagnostic.ts\`), graine fixe ${TEST_SEED} (générateur mulberry32) : d'abord une série « couverture » où chaque élément de chaque emplacement apparaît au moins une fois, puis 14 avatars pour chacun de ces cas : visages larges, étroits, ronds, allongés (classés d'après leur nom), coiffures courtes, longues, volumineuses (d'après les rectangles du pack), tenues garçon et fille, lunettes, grandes barbes, grands chapeaux, accessoires encombrants, doubles accessoires, styles mélangés, superpositions complexes. Rendus avec le vrai moteur (\`renderAvatar\`).
`;
}

/** Configuration brute du moteur (pour 03_Configurations/pack-config.json). */
export function packConfig() {
  return { packVersion: PACK_VERSION, canvas: AV_SIZE, layerOrder: LAYER_ORDER, anchors: ANCHORS, baseLayers: BASE_LAYERS, hatMasks: HAT_MASK, conflicts: CONFLICTS, slots: SLOTS, defaultAvatar: DEFAULT_AVATAR, views: DISPLAY_VIEWS, items: ITEMS };
}

export { avatarRef };
