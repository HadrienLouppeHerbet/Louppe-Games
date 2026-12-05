import assert from "node:assert/strict";
import { test } from "node:test";
import { ENDED_TTL_MS, endedLongAgo, markEnded } from "../lib/roomExpiry.ts";
import { createRepo } from "../lib/rooms.ts";
import { kv } from "../lib/store.ts";

test("salle terminée : heure de fin notée, effacée si la partie reprend, supprimée après 5 minutes", () => {
  const r: { phase: string; endedAt?: number | null; updatedAt?: number } = { phase: "end" };
  markEnded(r, 1000);
  assert.equal(r.endedAt, 1000);
  markEnded(r, 5000); // déjà terminée : l'heure de fin ne bouge pas
  assert.equal(r.endedAt, 1000);
  assert.ok(!endedLongAgo(r, 1000 + ENDED_TTL_MS - 1));
  assert.ok(endedLongAgo(r, 1000 + ENDED_TTL_MS));
  r.phase = "lobby"; // « Rejouer »
  markEnded(r, 9000);
  assert.equal(r.endedAt, null);
  assert.ok(!endedLongAgo(r, 1e12));
  // salle terminée avant la règle : depuis sa dernière activité
  assert.ok(endedLongAgo({ phase: "end", updatedAt: 0 }, ENDED_TTL_MS));
});

test("salle terminée depuis plus de 5 minutes : disparaît de la liste et n'est plus lisible", async () => {
  const repo = createRepo<{ id: string; createdAt: number; updatedAt: number; phase: string; endedAt?: number | null }>("testexp");
  await repo.saveRoom({ id: "a", createdAt: 1, updatedAt: 1, phase: "end" });
  await repo.saveRoom({ id: "b", createdAt: 2, updatedAt: 2, phase: "lobby" });
  assert.equal((await repo.listRooms()).length, 2); // vient de finir : reste visible
  const a = (await repo.getRoom("a"))!;
  a.endedAt = Date.now() - ENDED_TTL_MS - 1000;
  await kv.set("testexp:room:a", a);
  assert.equal(await repo.getRoom("a"), null);
  assert.deepEqual((await repo.listRooms()).map((r) => r.id), ["b"]);
});
