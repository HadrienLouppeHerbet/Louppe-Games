import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanAvatar, choices, placement, randomAvatar, SLOTS } from "../lib/avatar/avatar.ts";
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
  await assert.rejects(() => setAvatar(st.id, { visage: "../../etc" }));
  const a = randomAvatar();
  assert.deepEqual(await setAvatar(st.id, a), cleanAvatar(a));
});

test("avatar: every part has a size and a place, random avatars are valid", () => {
  for (const s of SLOTS) for (const k of choices(s.name)) assert.ok(placement(s.name, k), k);
  for (let i = 0; i < 50; i++) assert.ok(cleanAvatar(randomAvatar()));
  assert.equal(cleanAvatar({}), null);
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
