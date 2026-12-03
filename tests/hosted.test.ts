import assert from "node:assert/strict";
import { test } from "node:test";
import { createHosted, hostedName, isHost, MAX_HOSTED, purgeHosted, touchHosted, unregisterHosted } from "../lib/hosted.ts";
import { createRepo } from "../lib/rooms.ts";
import { kv } from "../lib/store.ts";

type Room = { id: string; name: string; createdAt: number; updatedAt: number; host?: string | null };
const repo = createRepo<Room>("testgame");
let n = 0;
const make = (host: string) => async () => {
  const r: Room = { id: `r${++n}`, name: "Salle", createdAt: Date.now(), updatedAt: 0, host };
  await repo.saveRoom(r);
  return r;
};
const reset = async () => {
  for (const r of await repo.listRooms()) {
    await repo.deleteRoom(r.id);
    await unregisterHosted("testgame", r.id);
  }
};

test("student rooms: one per student, at most 5 in all", async () => {
  await reset();
  const a = await createHosted("testgame", "Léa Martin", make("Léa Martin"));
  await assert.rejects(createHosted("testgame", "léa martin", make("léa martin")), /déjà une salle/);
  for (let i = 1; i < MAX_HOSTED; i++) await createHosted("testgame", `Élève ${i}`, make(`Élève ${i}`));
  await assert.rejects(createHosted("testgame", "Tom Petit", make("Tom Petit")), /déjà 5 salles/);
  // l'hôte ferme sa salle : une place se libère
  await repo.deleteRoom(a.id);
  await unregisterHosted("testgame", a.id);
  await createHosted("testgame", "Tom Petit", make("Tom Petit"));
  await reset();
});

test("student rooms: deleted after 2 h without student action", async () => {
  await reset();
  const r = await createHosted("testgame", "Léa Martin", make("Léa Martin"));
  await touchHosted("testgame", r);
  // plus aucune action depuis 2 h : la clé de vie a expiré
  await kv.del(`hosted:alive:testgame:${r.id}`);
  await kv.del("hosted:purge");
  await purgeHosted();
  assert.equal(await repo.getRoom(r.id), null);
  assert.equal((await repo.listRooms()).length, 0);
  // la place est libérée
  await createHosted("testgame", "Léa Martin", make("Léa Martin"));
  await reset();
});

test("student rooms: host check and default name", () => {
  assert.ok(isHost({ host: "Léa Martin" }, "léa martin"));
  assert.ok(!isHost({ host: "Léa Martin" }, "Tom Petit"));
  assert.ok(!isHost({ host: null }, "Léa Martin"));
  assert.equal(hostedName("", "Léa Martin"), "Salle de Léa");
  assert.equal(hostedName("  Les   champions ", "Léa Martin"), "Les champions");
});
