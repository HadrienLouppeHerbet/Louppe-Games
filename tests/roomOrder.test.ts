import assert from "node:assert/strict";
import { test } from "node:test";
import { byNum, freeNum, RESTART_MS, restartAt, restartDue } from "../lib/roomOrder.ts";
import { advance, createRoom, join, type Room } from "../lib/rummy/logic.ts";

test("numéro de salle : le plus petit libre", () => {
  assert.equal(freeNum([]), 1);
  assert.equal(freeNum([1, 2, 3]), 4);
  assert.equal(freeNum([1, 3, 4]), 2); // la salle 2 supprimée : sa place est reprise
  assert.equal(freeNum([2, null, undefined]), 1);
});

test("tri des salles : par numéro, sans égalité possible", () => {
  const rooms = [
    { id: "c", num: 3, createdAt: 5 },
    { id: "b", num: null, createdAt: 1 },
    { id: "a", num: 1, createdAt: 5 },
    { id: "d", num: 2, createdAt: 5 },
  ];
  assert.deepEqual([...rooms].sort(byNum).map((r) => r.id), ["a", "d", "c", "b"]);
  // même heure de création, sans numéro : l'ordre reste fixe (identifiant)
  const same = [{ id: "z", createdAt: 1 }, { id: "y", createdAt: 1 }];
  assert.deepEqual([...same].sort(byNum).map((r) => r.id), ["y", "z"]);
});

test("relance : due 20 s après la fin seulement", () => {
  const r = { phase: "end", endedAt: 1000 };
  assert.equal(restartAt(r), 1000 + RESTART_MS);
  assert.equal(restartDue(r, 1000 + RESTART_MS - 1), false);
  assert.equal(restartDue(r, 1000 + RESTART_MS), true);
  assert.equal(restartAt({ phase: "draw", endedAt: 1000 }), null);
});

test("Rami : nouvelle partie automatique 20 s après le bilan", () => {
  const r = createRoom({ name: "T", maxPlayers: 4 });
  join(r, "Alice A");
  join(r, "Bob B");
  r.phase = "end";
  (r as Room & { endedAt?: number }).endedAt = 1000;
  assert.equal(advance(r, 1000 + RESTART_MS - 1), false);
  assert.equal(r.phase, "end");
  assert.equal(advance(r, 1000 + RESTART_MS), true);
  assert.equal(r.phase, "draw");
  assert.equal(r.round, 1);
});

test("Rami : pas de relance s'il ne reste qu'un joueur", () => {
  const r = createRoom({ name: "T", maxPlayers: 4 });
  join(r, "Alice A");
  r.phase = "end";
  (r as Room & { endedAt?: number }).endedAt = 1000;
  assert.equal(advance(r, 1000 + RESTART_MS), false);
  assert.equal(r.phase, "end");
});
