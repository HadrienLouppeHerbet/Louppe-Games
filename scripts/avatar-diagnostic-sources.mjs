/**
 * Prépare le diagnostic des avatars (lancé avant chaque compilation, voir « prebuild » dans package.json) :
 *  - lib/avatar/avatar-files.generated.ts : la liste de TOUS les fichiers présents dans public/avatar ;
 *  - lib/avatar/diagnostic-sources.generated.ts : une copie des fichiers sources liés aux avatars,
 *    servie uniquement au formateur (route /api/admin/avatar-diagnostic), jamais au navigateur des élèves.
 * Le script s'arrête si un fichier copié ressemble à un secret (mot de passe, clé, jeton écrit en clair).
 */
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = process.cwd();
const rel = (p) => relative(root, p).split(sep).join("/");

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/* ---------- fichiers du pack ---------- */
const files = walk(join(root, "public/avatar")).map((p) => ({ path: relative(join(root, "public/avatar"), p).split(sep).join("/"), bytes: statSync(p).size })).sort((a, b) => a.path.localeCompare(b.path));
let commit = process.env.VERCEL_GIT_COMMIT_SHA || "";
try {
  commit ||= execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
} catch {}
const build = { commit: commit || null, builtAt: new Date().toISOString() };
writeFileSync(
  join(root, "lib/avatar/avatar-files.generated.ts"),
  `/* Généré par scripts/avatar-diagnostic-sources.mjs — ne pas modifier à la main. */\n/* eslint-disable */\nexport const AVATAR_FILES: { path: string; bytes: number }[] = ${JSON.stringify(files)};\n/** version du site au moment de la compilation (commit git précédent la compilation) */\nexport const BUILD_INFO: { commit: string | null; builtAt: string } = ${JSON.stringify(build)};\n`,
);

/* ---------- sources liées aux avatars ---------- */
const SOURCES = [
  ["lib/avatar/pack.ts", "Catalogue du pack (généré depuis manifest.json + proportions_V3_1.json) : ordre des calques, ancres, éléments, boîtes, masques."],
  ["lib/avatar/avatar.ts", "Moteur : emplacements, layersOf (composition des calques), incompatibilités, validation (cleanAvatar), avatar par défaut et aléatoire."],
  ["components/AvatarView.tsx", "Affichage à l'écran (éditeur, jeux, profils) : empilement d'<img> en CSS, cadrages « full » et « tete »."],
  ["lib/avatar/render.ts", "Export PNG 512 × 512 (canvas) du bouton « ⬇️ PNG » de l'éditeur."],
  ["app/profil/page.tsx", "Éditeur d'avatar (page « Mon avatar ») : choix des éléments, vignettes, sauvegarde."],
  ["app/api/profil/route.ts", "Route serveur d'enregistrement de l'avatar."],
  ["lib/school.ts", "Stockage des élèves inscrits : sauvegarde (setAvatar) et chargement (decode + cleanAvatar) de l'avatar."],
  ["lib/auth.ts", "Session élève : l'avatar enregistré est joint à la session."],
  ["lib/gameApi.ts", "Jeux : l'avatar est copié dans le joueur (« look ») à l'entrée dans une salle."],
  ["components/StudentBar.tsx", "Barre du haut : pastille « tête » de l'avatar."],
  ["components/common.tsx", "Salle d'attente des jeux (liste des joueurs avec leur avatar)."],
  ["lib/avatar/export.ts", "Premier export (rapport JSON anonyme)."],
  ["components/admin/AvatarExport.tsx", "Premier export (planche PNG) — contient sa propre copie de la composition par canvas."],
  ["lib/avatar/diagnostic.ts", "Diagnostic : analyses sans image (catalogue, contrôles, avatars de test, statistiques, README)."],
  ["components/admin/AvatarDiagnostic.tsx", "Diagnostic : génération de l'archive dans le navigateur du formateur."],
  ["lib/avatar/zip.ts", "Diagnostic : écriture de l'archive ZIP."],
  ["scripts/avatar-diagnostic-sources.mjs", "Ce script."],
];

// règles CSS des avatars (extraites de feuilles plus larges)
const CSS = ["app/globals.css", "app/games.css"];
const cssRe = /avatar|\.part\b|\.part[-\s{]|part-grid|slot-tabs|\.tuck|head-mini|who-av|\.credit|\.cart/;

const SECRET = [
  /(password|passwd|secret|api[_-]?key|token|private[_-]?key)\s*[:=]\s*["'`][^"'`\s]{12,}["'`]/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(sk|pk|rk)_(live|test)_[0-9a-zA-Z]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
];

const out = [];
for (const [path, role] of SOURCES) {
  const content = readFileSync(join(root, path), "utf8");
  for (const re of SECRET) if (re.test(content)) throw new Error(`Secret possible dans ${path} (${re}) : diagnostic annulé.`);
  out.push({ path, role, content });
}
for (const path of CSS) {
  const lines = readFileSync(join(root, path), "utf8").split(/\r?\n/);
  const kept = lines.map((l, i) => [i + 1, l]).filter(([, l]) => cssRe.test(l));
  out.push({ path: `${path}.avatar-extrait.css`, role: `Règles CSS des avatars extraites de ${path} (numéro de ligne d'origine en commentaire).`, content: kept.map(([n, l]) => `/* ${path}:${n} */ ${l}`).join("\n") + "\n" });
}

writeFileSync(
  join(root, "lib/avatar/diagnostic-sources.generated.ts"),
  `/* Généré par scripts/avatar-diagnostic-sources.mjs — ne pas modifier à la main. Réservé au serveur (route formateur). */\n/* eslint-disable */\nexport const DIAGNOSTIC_SOURCES: { path: string; role: string; content: string }[] = ${JSON.stringify(out)};\n`,
);
console.log(`diagnostic avatars : ${files.length} fichiers du pack, ${out.length} sources copiées (${rel(join(root, "lib/avatar"))})`);
