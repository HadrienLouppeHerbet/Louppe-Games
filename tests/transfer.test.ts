import assert from "node:assert/strict";
import { test } from "node:test";
import { createClass, getSchool, rawSchool, register } from "../lib/school.ts";
import { kv } from "../lib/store.ts";
import { exportAll, importAll } from "../lib/transfer.ts";

test("export with clear names, import re-encrypts with the new server's key", async () => {
  const c = await createClass("3e B");
  await register({ prenom: "Zoé", nom: "Durand", name: "Zoé DURAND" }, c.id, "soleil");
  await kv.set("points:demo", { total: 7 });
  await kv.set("room:temp", { id: "x" }, 600);
  await kv.sadd("rooms:demo", "abc");
  await kv.setnx("lock:school", "1", 5000);

  const file = JSON.parse(JSON.stringify(await exportAll()));
  assert.equal(file.unreadable, 0);
  const keys = file.entries.map((e: { key: string }) => e.key);
  assert.ok(!keys.some((k: string) => k.startsWith("lock:")));
  const school = file.entries.find((e: { key: string }) => e.key === "school:v1");
  assert.ok(JSON.stringify(school).includes("Zoé DURAND"));
  assert.ok(!JSON.stringify(school).includes("enc"));
  const temp = file.entries.find((e: { key: string }) => e.key === "room:temp");
  assert.ok(temp.ttl > 0 && temp.ttl <= 600);

  // nouveau serveur : autre clé, base contenant d'autres données
  await kv.flush();
  await kv.set("leftover", 1);
  process.env.STUDENT_DATA_KEY = "nouvelle-cle-du-vps";
  try {
    await assert.rejects(() => importAll({ format: "autre" }), /pas un export/);
    const r = await importAll(file);
    assert.equal(r.students, 1);
    assert.equal(r.unreadable, 0);
    assert.equal(await kv.get("leftover"), null);
    assert.deepEqual(await kv.get("points:demo"), { total: 7 });
    assert.deepEqual(await kv.smembers("rooms:demo"), ["abc"]);
    const raw = JSON.stringify(await rawSchool());
    assert.ok(!/Zoé|DURAND|Durand/.test(raw), raw);
    assert.equal((await getSchool()).students[0].name, "Zoé DURAND");
  } finally {
    delete process.env.STUDENT_DATA_KEY;
  }
});
