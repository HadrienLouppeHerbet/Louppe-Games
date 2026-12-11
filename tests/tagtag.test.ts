import test from "node:test";
import assert from "node:assert/strict";
import { ready, move, step, blocks, R, type Room } from "../lib/tagtag/game.ts";
function room(n = 3): Room {
  return {
    players: Array.from({ length: n }, (_, n) => ({ n, name: "P" + n, x: 0, y: 0, pts: 0, away: 0 })),
    cap: n,
    code: "12345",
    rounds: 5,
    seconds: 60,
    phase: "wait",
    round: 0,
    first: 0,
    cat: -1,
    until: 0,
    lock: 0,
  };
}
test("Départs jouables pour toutes les capacités", () => {
  for (let n = 2; n <= 16; n++) {
    const r = room(n);
    ready(r, 0);
    for (const p of r.players) {
      assert.ok(!blocks.some((b) => p.x > b.x - R && p.x < b.x + b.w + R && p.y > b.y - R && p.y < b.y + b.h + R));
      assert.ok(!r.players.some((q) => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 65));
    }
  }
});
test("Contact, protection et attribution à la seconde limite", () => {
  const r = room(),
    m = new Map();
  ready(r, 0);
  step(r, m, 3000, 0);
  r.players[1].x = r.players[0].x;
  r.players[1].y = r.players[0].y;
  step(r, m, 4000, 0);
  assert.equal(r.cat, 1);
  step(r, m, 5000, 0);
  assert.equal(r.cat, 1);
  step(r, m, 63000, 0);
  assert.deepEqual(
    r.players.map((p) => p.pts),
    [1, 0, 1],
  );
});
test("Cinq manches, un seul chat par manche et rotation", () => {
  const r = room(5),
    m = new Map();
  ready(r, 0);
  for (let i = 0; i < 5; i++) {
    assert.equal(r.cat, i);
    step(r, m, r.until, 0);
    step(r, m, r.until, 0);
    step(r, m, r.until, 0);
  }
  assert.equal(r.phase, "end");
  assert.deepEqual(
    r.players.map((p) => p.pts),
    [4, 4, 4, 4, 4],
  );
});
test("Glissement le long d’un obstacle et limite du terrain", () => {
  const p = room().players[0];
  p.x = 102;
  p.y = 170;
  move(p, 6, 6);
  assert.equal(p.x, 103);
  assert.equal(p.y, 176);
  p.x = 18;
  move(p, -5, 0);
  assert.equal(p.x, R);
});

test("Fin de partie : seul le vainqueur marque, selon le nombre de manches", async () => {
  const { outcomes, winnerPoints } = await import("../lib/tagtag/record.ts");
  const r = room(3);
  r.rounds = 5;
  r.players[0].pts = 4;
  r.players[1].pts = 3;
  r.players[2].pts = 4;
  const o = outcomes(r);
  assert.deepEqual(o.map((x) => x.result), ["win", "lose", "win"]);
  assert.deepEqual(o.map((x) => x.points), [winnerPoints(5), 0, winnerPoints(5)]);
  assert.deepEqual(o.map((x) => x.place), [1, 3, 1]);
  assert.ok(winnerPoints(7) > winnerPoints(1));
  for (const p of r.players) p.pts = 2; // tout le monde à égalité : personne ne gagne
  assert.ok(outcomes(r).every((x) => x.result === "draw" && x.points === 0));
});

test("Fin de partie : points et historique enregistrés pour les inscrits, rien pour les invités", async () => {
  const { recordTagGame, winnerPoints } = await import("../lib/tagtag/record.ts");
  const { getPoints } = await import("../lib/points.ts");
  const { getHistory } = await import("../lib/history.ts");
  const r = room(3);
  r.rounds = 3;
  r.players[0].pts = 3;
  r.players[1].pts = 1;
  r.players[2].pts = 2;
  await recordTagGame(r, new Map([[0, "tt-gagnant"], [1, "tt-perdant"], [2, "invite:paul"]]));
  assert.equal((await getPoints("tt-gagnant")).total, winnerPoints(3));
  assert.equal((await getPoints("tt-gagnant")).games["tag-tag"].wins, 1);
  assert.equal((await getPoints("tt-perdant")).total, 0);
  assert.equal((await getPoints("tt-perdant")).games["tag-tag"].games, 1);
  assert.equal((await getHistory("tt-perdant"))[0].result, "lose");
  assert.equal((await getHistory("invite:paul")).length, 0);
});
