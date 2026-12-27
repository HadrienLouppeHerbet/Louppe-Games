import { test } from "node:test";
import assert from "node:assert/strict";
import { halves, lastWords, seats } from "../lib/gribouille/crowd.ts";

const P = Array.from({ length: 30 }, (_, i) => `p${i}`);

test("palissade : peu de joueurs, tout le monde est là et personne ne bouge", () => {
  const four = P.slice(0, 4);
  let s = seats([], four, [], 4);
  assert.deepEqual(s, four);
  s = seats(s, four, [{ id: "p3" }, { id: "p1" }], 4);
  assert.deepEqual(s, four);
  // un départ : les autres restent, celui de la dernière place prend la place libre
  assert.deepEqual(seats(s, ["p0", "p2", "p3"], [], 4), ["p0", "p3", "p2"]);
});

test("palissade : une classe entière, celui qui répond apparaît et les autres gardent leur place", () => {
  let s = seats([], P, [], 4);
  assert.deepEqual(s, ["p0", "p1", "p2", "p3"]);
  const feed: { id: string }[] = [];
  for (const id of ["p20", "p9", "p20", "p2", "p28", "p11"]) {
    const before = s;
    feed.push({ id });
    s = seats(s, P, feed, 4);
    assert.ok(s.includes(id), `${id} vient de répondre`);
    assert.equal(new Set(s).size, 4);
    assert.ok(s.filter((x, i) => x !== before[i]).length <= 1, "une seule place change à la fois");
  }
});

test("palissade : joueur parti, réponse d'une ancienne salle sans numéro de joueur, moins de places", () => {
  assert.ok(!seats(P.slice(0, 4), P.slice(1), [{ id: "p0" }], 4).includes("p0"));
  assert.deepEqual(seats([], ["a", "b"], [{}], 4), ["a", "b"]);
  const small = seats(P.slice(0, 6), P, [{ id: "p5" }], 4);
  assert.equal(small.length, 4);
  assert.ok(small.includes("p5"));
  assert.deepEqual(seats(["a"], [], [], 4), []);
});

test("palissade : moitiés et dernières réponses", () => {
  assert.deepEqual(halves([1, 2, 3]), [[1, 2], [3]]);
  const w = lastWords([{ id: "a", text: "tortue" }, { id: "a", text: "limace" }, { id: "b", text: "", ok: true }, { text: "vieux" }]);
  assert.deepEqual([...w], [["a", "limace"]]);
});
