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

test("classes : moyenne par élève qui a joué, une grande classe n'est pas avantagée", () => {
  const cls = classRanking(rows, ALL);
  assert.deepEqual(cls.map((c) => [c.id, c.pts, c.total, c.students, c.rank]), [["C2", 30, 60, 2, 1], ["C1", 30, 60, 2, 2]]);
  assert.equal(placeOf(cls, "C3"), null);
  // C4 : un seul élève à 45 pts, devant C1 et C2 (60 pts à deux)
  const more: RowLike[] = [...rows, { id: "f", name: "Fay", classe: "C4", games: { imposter: g(45, 5, 1) } }];
  assert.deepEqual(classRanking(more, ALL).map((c) => [c.id, c.pts]), [["C4", 45], ["C2", 30], ["C1", 30]]);
  // par jeu : seuls les élèves qui y ont joué comptent
  assert.deepEqual(classRanking(rows, "rummy").map((c) => [c.id, c.pts, c.students]), [["C1", 25, 2], ["C2", 20, 1]]);
});

test("classes : seuls les 10 meilleurs élèves de chaque classe comptent", () => {
  // C5 : 10 élèves à 50 pts et 5 élèves à 2 pts, qui ne font pas baisser la moyenne
  const big: RowLike[] = Array.from({ length: 15 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, classe: "C5", games: { rummy: g(i < 10 ? 50 : 2) } }));
  const [c5] = classRanking(big, ALL);
  assert.deepEqual([c5.pts, c5.total, c5.students], [50, 500, 10]);
});

test("classement moyen par partie", async () => {
  const { avgPlace } = await import("../lib/leaderView.ts");
  const r: RowLike = { id: "x", name: "X", classe: "C", games: { rummy: { pts: 20, games: 3, wins: 1, placeSum: 6, placed: 3 }, imposter: { pts: 10, games: 1, wins: 1, placeSum: 1, placed: 1 }, train: { pts: 3, games: 1, wins: 0 } } };
  assert.equal(avgPlace(statsFor(r, "rummy")), 2);
  assert.equal(avgPlace(statsFor(r, ALL)), 7 / 4);
  assert.equal(avgPlace(statsFor(r, "train")), null);
});
