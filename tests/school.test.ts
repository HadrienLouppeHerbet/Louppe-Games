import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanAvatar, choices, conflictWith, DEFAULT_AVATAR, layersOf, randomAvatar, SLOTS } from "../lib/avatar/avatar.ts";
import { BASE_LAYERS, HAT_MASK, ITEMS, LAYER_ORDER } from "../lib/avatar/pack.ts";
import { IDENTITY, transformFor } from "../lib/avatar/transforms.ts";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { changePassword, checkStudentPassword, rawSchool, createClass, deleteClass, findStudent, publicList, register, resetPassword, setAvatar } from "../lib/school.ts";

test("classes, registration, passwords", async () => {
  const c = await createClass("4e A");
  await assert.rejects(() => createClass("4E a"));
  await assert.rejects(() => register({ prenom: "Léa", nom: "Martin", name: "Léa MARTIN" }, "nope", "abcd"));
  await assert.rejects(() => register({ prenom: "Léa", nom: "Martin", name: "Léa MARTIN" }, c.id, "abc"));
  const st = await register({ prenom: "Léa", nom: "Martin", name: "Léa MARTIN" }, c.id, "soleil");
  await assert.rejects(() => register({ prenom: "Léa", nom: "Martin", name: "Léa MARTIN" }, c.id, "autre1"));
  assert.ok(checkStudentPassword((await findStudent(st.id))!, "soleil"));
  assert.ok(!checkStudentPassword((await findStudent(st.id))!, "Soleil"));
  // nothing readable in the database
  const raw = JSON.stringify(await rawSchool());
  assert.ok(!/Léa|MARTIN|Martin/.test(raw), raw);
  const list = await publicList();
  assert.deepEqual(list.classes[0].students, [{ id: st.id, name: "Léa MARTIN" }]);
  assert.ok(!JSON.stringify(list).includes(st.hash));
  const pw = await resetPassword(st.id);
  assert.match(pw, /^[a-z]+-\d{3}$/);
  assert.ok(checkStudentPassword((await findStudent(st.id))!, pw));
  await assert.rejects(() => changePassword(st.id, "soleil", "nouveau"));
  await changePassword(st.id, pw, "nouveau");
  assert.ok(checkStudentPassword((await findStudent(st.id))!, "nouveau"));
  await assert.rejects(() => deleteClass(c.id)); // still has a student
  await assert.rejects(() => setAvatar(st.id, { ...DEFAULT_AVATAR, face: "../../etc" }));
  const a = randomAvatar();
  assert.deepEqual(await setAvatar(st.id, a), cleanAvatar(a));
});

test("avatar: pack files exist, random avatars are valid, old format is dropped", () => {
  for (const s of SLOTS) for (const it of choices(s.name)) for (const p of Object.values(it.layers)) assert.ok(existsSync(`public/avatar/${p}`), p);
  for (const m of Object.values(HAT_MASK)) assert.ok(existsSync(`public/avatar/${m}`), m);
  for (let i = 0; i < 200; i++) assert.ok(cleanAvatar(randomAvatar()));
  assert.ok(cleanAvatar(DEFAULT_AVATAR));
  assert.equal(cleanAvatar({}), null);
  assert.equal(cleanAvatar({ visage: "visages/01", yeux: "yeux/01" }), null); // ancien pack
  // une seule coiffure / un seul torse : les deux catégories partagent l'emplacement
  assert.ok(cleanAvatar({ ...DEFAULT_AVATAR, hair: "hair_f_03", torso: "torso_f_02" }));
  assert.equal(cleanAvatar({ ...DEFAULT_AVATAR, hair: "torso_f_02" }), null);
  // élément retiré du pack V3 (yeux 09–12, sourcils 01–04, bouches 13–16) : remplacé, l'avatar est conservé
  assert.deepEqual(cleanAvatar({ ...DEFAULT_AVATAR, eyes: "eyes_10", brows: "brows_01", mouth: "mouth_13" }), cleanAvatar(DEFAULT_AVATAR));
});

test("avatar: layer order, two-layer hair, base layers and ears, independent hands", () => {
  const av = { ...DEFAULT_AVATAR, hair: "hair_f_01", hat: "hat_01", hand_left: "hand_item_01", hand_right: "hand_item_05", face: "face_40" };
  const ls = layersOf(av);
  const order = ls.map((l) => LAYER_ORDER.indexOf(l.layer));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(ls.some((l) => l.layer === "hair_back") && ls.some((l) => l.layer === "hair_front"));
  assert.ok(ls.filter((l) => l.layer.startsWith("hair")).every((l) => l.mask === HAT_MASK.hat_01.replace("masques/", "masques_v32/")));
  assert.ok(layersOf({ ...av, tuck: false }).filter((l) => l.layer.startsWith("hair")).every((l) => !l.mask));
  assert.match(ls.find((l) => l.layer === "hand_left")!.src, /gauche\/01_/);
  // V3.2 : la loupe est suivie de sa prise (doigts sur l'objet), effacée là où la tenue passe devant
  const left = ls.filter((l) => l.layer === "hand_left");
  assert.equal(left.length, 2);
  assert.equal(left[1].src, "prises/hand_item_01_gauche.png");
  assert.match(left[1].mask ?? "", /^prises\/masques_tenues\//);
  assert.match(ls.find((l) => l.layer === "hand_right")!.src, /droite\/05_/);
  // cou et mains communs ; oreilles propres à chaque visage, sauf visages 1–4 qui ont déjà les leurs
  assert.ok(ls.some((l) => l.src === BASE_LAYERS.neck) && ls.some((l) => l.src === BASE_LAYERS.hands));
  assert.match(ls.find((l) => l.layer === "ears")!.src, /oreilles_40/);
  assert.ok(!layersOf({ ...av, face: "face_01" }).some((l) => l.layer === "ears"));
  // une coiffure dont le calque arrière est vide n'en dessine qu'un
  assert.equal(layersOf({ ...av, hair: "hair_f_15" }).filter((l) => l.layer.startsWith("hair")).length, 1);
});

test("avatar: eye patch and glasses are incompatible", () => {
  assert.equal(conflictWith({ ...DEFAULT_AVATAR, glasses: "glasses_01" }, "face_accessory", "face_accessory_01"), "glasses");
  assert.equal(conflictWith({ ...DEFAULT_AVATAR, face_accessory: "face_accessory_01" }, "glasses", "glasses_02"), "face_accessory");
  assert.equal(cleanAvatar({ ...DEFAULT_AVATAR, glasses: "glasses_01", face_accessory: "face_accessory_01" }), null);
});

test("old plain-text records are encrypted on first read", async () => {
  const { kv } = await import("../lib/store.ts");
  const raw = (await rawSchool())!;
  raw.students.push({ id: "old1", prenom: "Jean", nom: "Dupont", name: "Jean DUPONT", classId: raw.classes[0].id, salt: "x", hash: "y", avatar: null, createdAt: 0 } as never);
  await kv.set("school:v1", raw);
  const l = await publicList();
  assert.ok(l.classes[0].students.some((s) => s.name === "Jean DUPONT"));
  assert.ok(!JSON.stringify(await rawSchool()).includes("Dupont"));
});

test("history: a finished game is logged once for registered students only", async () => {
  const { logIfEnded, getHistory } = await import("../lib/history.ts");
  const { getSchool } = await import("../lib/school.ts");
  const lea = (await getSchool()).students.find((s) => s.name === "Léa MARTIN")!;
  const room = { name: "Salle 1", phase: "end", gamesPlayed: 1 } as { name: string; phase: string; gamesPlayed: number; historyLogged?: number };
  const outcomes = () => [
    { name: "Léa MARTIN", result: "win" as const, detail: "💰 300 $" },
    { name: "Invité TEST", result: "lose" as const },
  ];
  await logIfEnded("train", room, outcomes);
  await logIfEnded("train", room, outcomes); // second save of the same game: ignored
  const h = await getHistory(lea.id);
  assert.equal(h.length, 1);
  assert.equal(h[0].result, "win");
  assert.equal(h[0].players, 2);
});

test("shop: some parts show a price or a dare, faces never", async () => {
  const { priceOf, choices } = await import("../lib/avatar/avatar.ts");
  const all = (["hair", "eyes", "hat", "torso", "hand_left", "face_accessory"] as const).flatMap((s) => choices(s).map((i) => i.id));
  const priced = all.filter((k) => priceOf(k));
  assert.ok(priced.length > 10 && priced.length < all.length * 0.6);
  assert.ok(priced.some((k) => priceOf(k)!.kind === "gage") && priced.some((k) => priceOf(k)!.kind === "euros"));
  assert.ok(choices("face").every((i) => !priceOf(i.id)));
});

test("classes are listed in the school's order, then A before B / 1 before 2", async () => {
  const { compareClasses } = await import("../lib/school.ts");
  const names = ["BM", "TCV", "1CF", "3B", "2CV", "4ème B", "Toil", "2CF 2", "3A", "TCF", "BTM", "1CV", "4ème A", "2CF 1", "Autre"];
  assert.deepEqual([...names].sort(compareClasses), ["4ème A", "4ème B", "3A", "3B", "2CF 1", "2CF 2", "1CF", "TCF", "2CV", "1CV", "TCV", "Toil", "BTM", "BM", "Autre"]);
  assert.deepEqual(["2nde CV", "Terminale CF", "1ère CF"].sort(compareClasses), ["1ère CF", "Terminale CF", "2nde CV"]);
});

test("avatar V3.2: recalages valides pour chaque visage, cheveux avant/arrière synchronisés, fichiers présents", () => {
  const faces = ITEMS.face.map((f) => f.id);
  for (const face of faces)
    for (const items of Object.values(ITEMS))
      for (const it of items)
        for (const [layer, src] of Object.entries(it.layers)) {
          const t = transformFor(src!, face);
          const ok = [t.sx, t.sy, t.dx, t.dy].every(Number.isFinite) && Math.abs(t.sx - 1) < 0.25 && Math.abs(t.sy - 1) < 0.25 && Math.abs(t.dx) < 40 && Math.abs(t.dy) < 40;
          assert.ok(ok, `${face} ${src}`);
          if (layer === "hair_front" && it.layers.hair_back) assert.deepEqual(transformFor(it.layers.hair_back, face), t, `${face} ${it.id}`);
        }
  // les données sont bien branchées : recalage selon le visage, rien sans visage
  assert.notDeepEqual(transformFor(ITEMS.eyes[0].layers.eyes!, "face_01"), IDENTITY);
  assert.deepEqual(transformFor(ITEMS.eyes[0].layers.eyes!), IDENTITY);
  // tous les PNG et masques utilisés existent
  const files = new Set<string>();
  for (const face of faces)
    for (const hat of ITEMS.hat)
      for (const torso of [...ITEMS.torso_m, ...ITEMS.torso_f])
        for (const l of layersOf({ ...DEFAULT_AVATAR, face, hat: hat.id, torso: torso.id, hair: "hair_f_01", hand_left: "hand_item_01", hand_right: "hand_item_17" }))
          for (const p of [l.src, l.mask]) if (p) files.add(p);
  for (const p of files) assert.ok(existsSync(join("public/avatar", p)), p);
});
