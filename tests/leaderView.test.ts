import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL, classRanking, placeOf, statsFor, studentRanking, type RowLike } from "../lib/leaderView.ts";

const g = (pts: number, games = 1, wins = 0) => ({ pts, games, wins });
const rows: RowLike[] = [
  { id: "a", name: "Ana", classe: "C1", games: { rummy: g(30, 3, 2), imposter: g(10, 1, 1) } },
  { id: "b", name: "Bob", classe: "C1", games: { rummy: g(20, 2, 1) } },
  { id: "c", name: "Cid", classe: "C2", games: { imposter: g(40, 4, 3) } },
  { id: "d", name: "Dan", classe: "C2", games: { rummy: g(20, 2, 2) } },
  { id: "e", name: "Eve", classe: "C3", games: {} },
];

test("points par jeu et tous jeux confondus", () => {
  assert.deepEqual(statsFor(rows[0], ALL), { pts: 40, games: 4, wins: 3, placeSum: 0, placed: 0 });
  assert.deepEqual(statsFor(rows[1], "imposter"), { pts: 0, games: 0, wins: 0, placeSum: 0, placed: 0 });
});

test("classement : seuls ceux qui ont joué, points puis victoires", () => {
  const all = studentRanking(rows, ALL);
  assert.deepEqual(all.map((r) => r.id + r.rank), ["a1", "c1", "d3", "b4"]);
  const rummy = studentRanking(rows, "rummy");
  assert.deepEqual(rummy.map((r) => r.id), ["a", "d", "b"]);
});

test("ma place et l'écart avec la place au-dessus", () => {
  const rummy = studentRanking(rows, "rummy");
  const b = placeOf(rummy, "b")!;
  assert.equal(b.me.rank, 3);
  assert.deepEqual(b.toNext, { pts: 1, rank: 2 }); // même points que Dan mais moins de victoires
  const d = placeOf(rummy, "d")!;
  assert.deepEqual(d.toNext, { pts: 10, rank: 1 });
  assert.equal(placeOf(rummy, "a")!.toNext, null);
  assert.equal(placeOf(rummy, "e"), null);
  assert.equal(placeOf(rummy, null), null);
});

test("classes : somme des élèves qui ont joué", () => {
  const cls = classRanking(rows, ALL);
  assert.deepEqual(cls.map((c) => [c.id, c.pts, c.students, c.rank]), [["C2", 60, 2, 1], ["C1", 60, 2, 2]]);
  assert.equal(placeOf(cls, "C3"), null);
});

test("classement moyen par partie", async () => {
  const { avgPlace } = await import("../lib/leaderView.ts");
  const r: RowLike = { id: "x", name: "X", classe: "C", games: { rummy: { pts: 20, games: 3, wins: 1, placeSum: 6, placed: 3 }, imposter: { pts: 10, games: 1, wins: 1, placeSum: 1, placed: 1 }, train: { pts: 3, games: 1, wins: 0 } } };
  assert.equal(avgPlace(statsFor(r, "rummy")), 2);
  assert.equal(avgPlace(statsFor(r, ALL)), 7 / 4);
  assert.equal(avgPlace(statsFor(r, "train")), null);
});
