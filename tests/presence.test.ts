import assert from "node:assert/strict";
import { test } from "node:test";
import { markSeen, withIdle } from "../lib/presence.ts";

test("salle active ou endormie : temps depuis le dernier passage d'un joueur", async () => {
  const room = { id: "p1" };
  // personne n'est encore passé
  assert.equal((await withIdle("test", room, { name: "A" }, 61_000)).idleMs, null);
  await markSeen("test", "p1", 100_000);
  const v = await withIdle("test", room, { name: "A" }, 130_000);
  assert.equal(v.idleMs, 30_000);
  assert.equal(v.name, "A");
  // moins de 20 s après : pas de nouvelle écriture
  await markSeen("test", "p1", 110_000);
  assert.equal((await withIdle("test", room, {}, 130_000)).idleMs, 30_000);
  await markSeen("test", "p1", 125_000);
  assert.equal((await withIdle("test", room, {}, 130_000)).idleMs, 5_000);
});
