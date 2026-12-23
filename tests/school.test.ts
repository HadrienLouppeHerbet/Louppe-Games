import { savedSet } from "../lib/chess/sets.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ANIMALS, cleanAvatar, DEFAULT_AVATAR, fitFor, HATS, isLegacyAvatar, randomAvatar } from "../lib/avatar/avatar.ts";
import { existsSync } from "node:fs";
import { changePassword, checkStudentPassword, rawSchool, createClass, deleteClass, deleteStudent, findStudent, publicList, register, renameStudent, resetPassword, setAvatar, setChessSet, setFav, setNewPassword } from "../lib/school.ts";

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
  await assert.rejects(() => setNewPassword(st.id, "nouveau"), /profil/); // pas de réinitialisation en cours
  const pw = await resetPassword(st.id);
  assert.equal(pw, "1234");
  assert.ok(checkStudentPassword((await findStudent(st.id))!, "1234"));
  assert.equal((await findStudent(st.id))!.mustChange, true);
  await assert.rejects(() => changePassword(st.id, "soleil", "nouveau"));
  await assert.rejects(() => setNewPassword(st.id, "1234"), /1234/);
  await setNewPassword(st.id, "nouveau");
  assert.ok(checkStudentPassword((await findStudent(st.id))!, "nouveau"));
  assert.ok(!(await findStudent(st.id))!.mustChange);
  await assert.rejects(() => setNewPassword(st.id, "encore"), /profil/); // une seule fois
  // changer son mot de passe depuis le profil efface aussi l'obligation
  await resetPassword(st.id);
  await assert.rejects(() => changePassword(st.id, "1234", "1234"), /différent/);
  await changePassword(st.id, "1234", "nouveau");
  assert.ok(!(await findStudent(st.id))!.mustChange);
  // le formateur corrige le nom
  const other = await register({ prenom: "Tom", nom: "Petit", name: "Tom PETIT" }, c.id, "soleil");
  await assert.rejects(() => renameStudent(other.id, { prenom: "Léa", nom: "Martin", name: "Léa MARTIN" }), /déjà/);
  await renameStudent(other.id, { prenom: "Thomas", nom: "Petit", name: "Thomas PETIT" });
  assert.equal((await findStudent(other.id))!.name, "Thomas PETIT");
  assert.ok(!JSON.stringify(await rawSchool()).includes("Thomas"));
  await deleteStudent(other.id);
  // ancien mot de passe : 10 erreurs au plus, puis blocage (même le bon est refusé)
  for (let i = 0; i < 10; i++) await assert.rejects(() => changePassword(st.id, "faux" + i, "autre22"), /incorrect/);
  await assert.rejects(() => changePassword(st.id, "nouveau", "autre22"), /Trop d.essais/);
  assert.ok(checkStudentPassword((await findStudent(st.id))!, "nouveau"));
  await assert.rejects(() => deleteClass(c.id)); // still has a student
  await assert.rejects(() => setAvatar(st.id, { animal: "../../etc", hat: null }));
  const a = randomAvatar();
  assert.deepEqual(await setAvatar(st.id, a), cleanAvatar(a));
  // thème des pièces d'échecs : seulement un des thèmes connus, gardé sur la fiche
  await assert.rejects(() => setChessSet(st.id, "../../etc"), /inconnu/);
  assert.equal(await setChessSet(st.id, "statues"), "statues");
  assert.equal((await findStudent(st.id))!.chessSet, "statues");
  // l'ancien thème « sorciers » est remplacé par « statues »
  assert.deepEqual(["sorciers", "classique", "x", undefined].map(savedSet), ["statues", "classique", "animaux", "animaux"]);
  // jeux favoris : pas de doublon, retrait, jeu inconnu refusé
  await setFav(st.id, "president", true);
  await setFav(st.id, "chess", true);
  assert.deepEqual(await setFav(st.id, "president", true), ["chess", "president"]);
  assert.deepEqual(await setFav(st.id, "chess", false), ["president"]);
  assert.deepEqual((await findStudent(st.id))!.favs, ["president"]);
  await assert.rejects(() => setFav(st.id, "../admin", true), /inconnu/);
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

test("classes are listed in the school's order, then A before B / 1 before 2", async () => {
  const { compareClasses } = await import("../lib/school.ts");
  const names = ["BM", "TCV", "1CF", "3B", "2CV", "4ème B", "Toil", "2CF 2", "3A", "TCF", "BTM", "1CV", "4ème A", "2CF 1", "Autre"];
  assert.deepEqual([...names].sort(compareClasses), ["4ème A", "4ème B", "3A", "3B", "2CF 1", "2CF 2", "1CF", "TCF", "2CV", "1CV", "TCV", "Toil", "BTM", "BM", "Autre"]);
  assert.deepEqual(["2nde CV", "Terminale CF", "1ère CF"].sort(compareClasses), ["1ère CF", "Terminale CF", "2nde CV"]);
});

test("avatar: animaux et accessoires présents, tirages valides, ancien format reconnu", () => {
  for (const a of ANIMALS) assert.ok(existsSync(`public/avatar-animaux/animaux/${a.id}.webp`), a.id);
  for (const h of HATS) assert.ok(existsSync(`public/avatar-animaux/accessoires/${h.id}.webp`), h.id);
  for (let i = 0; i < 200; i++) assert.ok(cleanAvatar(randomAvatar()));
  assert.deepEqual(cleanAvatar(DEFAULT_AVATAR), DEFAULT_AVATAR);
  assert.deepEqual(cleanAvatar({ animal: "renard", hat: "inconnu" }), { animal: "renard", hat: null });
  assert.equal(cleanAvatar({ animal: "dragon", hat: null }), null);
  // ancien pack (visage, yeux, coiffure…) : reconnu pour être remplacé
  assert.ok(isLegacyAvatar({ face: "face_01", eyes: "eyes_01", hair: "hair_f_03" }));
  assert.ok(!isLegacyAvatar(null) && !isLegacyAvatar({ animal: "ours", hat: null }));
  // réglage propre à une paire (lapin + casque audio) ou réglage de l'animal
  assert.equal(fitFor("lapin", "casque-audio").dy, 119);
  assert.deepEqual(fitFor("ours", "casquette"), { dx: 0, dy: 0, scale: 1 });
});

test("avatar: les élèves qui avaient un avatar de l'ancien pack reçoivent un animal au hasard (une seule fois)", async () => {
  const { kv } = await import("../lib/store.ts");
  const { getSchool } = await import("../lib/school.ts");
  const raw = (await rawSchool())!;
  const st = raw.students.find((x) => x.avatar)!;
  (st as { avatar: unknown }).avatar = { face: "face_01", eyes: "eyes_02", hair: "hair_m_04" };
  await kv.set("school:v1", raw);
  const first = (await getSchool()).students.find((x) => x.id === st.id)!.avatar;
  assert.ok(first && cleanAvatar(first));
  // enregistré : le même animal à la lecture suivante
  assert.deepEqual((await getSchool()).students.find((x) => x.id === st.id)!.avatar, first);
});

test("avatar: an animal with its own outfit (barbarian bulldog) never gets headwear", () => {
  const bull = ANIMALS.find((a) => a.noHat)!;
  assert.ok(bull);
  assert.deepEqual(cleanAvatar({ animal: bull.id, hat: HATS[0].id }), { animal: bull.id, hat: null });
  for (let i = 0; i < 200; i++) {
    const a = randomAvatar();
    if (a.animal === bull.id) assert.equal(a.hat, null);
  }
});
