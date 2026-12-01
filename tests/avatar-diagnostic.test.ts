import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cleanAvatar, choices, hasConflict, SLOTS } from "../lib/avatar/avatar.ts";
import { AVATAR_FILES } from "../lib/avatar/avatar-files.generated.ts";
import { assetCatalog, currentProportions, DISPLAY_VIEWS, enrichedStats, readme, staticChecks, testAvatars } from "../lib/avatar/diagnostic.ts";
import { DIAGNOSTIC_SOURCES } from "../lib/avatar/diagnostic-sources.generated.ts";
import { crc32, ZipWriter } from "../lib/avatar/zip.ts";

test("archive ZIP : CRC32 standard, en-têtes et répertoire central lisibles", async () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const z = new ZipWriter();
  await z.add("README.md", "bonjour");
  await z.add("dossier/é.bin", new Uint8Array([1, 2, 3]));
  await assert.rejects(z.add("README.md", "x"), /double/);
  const bytes = new Uint8Array(await z.finish().arrayBuffer());
  const dv = new DataView(bytes.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  const end = bytes.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50);
  assert.equal(dv.getUint16(end + 10, true), 2);
  const cd = dv.getUint32(end + 16, true);
  assert.equal(dv.getUint32(cd, true), 0x02014b50);
  const nameLen = dv.getUint16(cd + 28, true);
  assert.equal(new TextDecoder().decode(bytes.slice(cd + 46, cd + 46 + nameLen)), "README.md");
});

test("catalogue : tous les PNG de public/avatar, chemins d'archive uniques", () => {
  const cat = assetCatalog();
  const pngs = AVATAR_FILES.filter((f) => f.path.endsWith(".png"));
  assert.equal(cat.length, pngs.length);
  assert.equal(new Set(cat.map((f) => f.zipPath)).size, cat.length);
  assert.ok(cat.every((f) => f.zipPath.startsWith("01_Assets_Originaux/")));
});

test("avatars de test : au moins 200, reproductibles, valides, tout le catalogue couvert", () => {
  const a = testAvatars(), b = testAvatars();
  assert.ok(a.length >= 200);
  assert.deepEqual(a, b);
  const used = new Set(a.flatMap((t) => SLOTS.map((s) => t.config[s.name]).filter(Boolean)));
  for (const s of SLOTS) for (const it of choices(s.name)) assert.ok(used.has(it.id), `${it.id} jamais testé`);
  for (const t of a) {
    assert.equal(hasConflict(t.config), false, t.ref);
    assert.ok(cleanAvatar(t.config), t.ref);
  }
  for (const tag of ["visage-large", "coiffure-volumineuse", "chapeau-volumineux", "double-accessoire", "styles-melanges", "superposition-complexe"])
    assert.ok(a.some((t) => t.tags.includes(tag)), tag);
});

test("cadrages : copie conforme de components/AvatarView.tsx", () => {
  const src = readFileSync("components/AvatarView.tsx", "utf8");
  const m = /tete: \[(\d+), (\d+), (\d+)\]/.exec(src)!;
  assert.deepEqual([...DISPLAY_VIEWS.tete], m.slice(1).map(Number));
});

test("contrôles, proportions et README", () => {
  const checks = staticChecks();
  assert.ok(checks.some((c) => c.code === "chapeau-sans-masque"));
  assert.ok(checks.some((c) => c.code === "ancre-manquante" && /menton/.test(c.detail)));
  const p = currentProportions();
  assert.equal(p.verification.largeurBuste.theorie, 1.13);
  assert.ok(JSON.stringify(p.verification.largeurBuste.mesure).includes("1.1325"));
  const r = readme({ generatedAt: "x", users: 1, tests: 200, assets: 451, missing: 0, sections: ["01_Assets_Originaux"], equalRender: "identique", anomalies: { confirmed: 1, suspected: 2 } });
  for (const s of ["Ordre des calques", "Conventions de nommage", "Systèmes de coordonnées", "Informations manquantes", "Limitations du diagnostic", "Avatars de test"]) assert.ok(r.includes(s), s);
  const st = enrichedStats([{ classe: "Formateurs", avatar: testAvatars()[0].config }, { classe: "3e A", avatar: testAvatars()[1].config }]);
  assert.equal(st.elevesEtFormateurs.formateurs.avecAvatar, 1);
  assert.equal(st.elevesEtFormateurs.eleves.avecAvatar, 1);
});

test("sources copiées : moteur présent, aucun secret", () => {
  const paths = DIAGNOSTIC_SOURCES.map((s) => s.path);
  for (const p of ["lib/avatar/avatar.ts", "lib/avatar/render.ts", "components/AvatarView.tsx", "app/profil/page.tsx"]) assert.ok(paths.includes(p), p);
  const all = DIAGNOSTIC_SOURCES.map((s) => s.content).join("\n");
  assert.ok(!/(password|secret|api[_-]?key|token)\s*[:=]\s*["'`][^"'`\s]{12,}["'`]/i.test(all));
  assert.ok(!all.includes(process.env.ADMIN_PASSWORD ?? "§§ aucun §§"));
});
