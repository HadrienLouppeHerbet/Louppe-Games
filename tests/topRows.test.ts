import assert from "node:assert/strict";
import { test } from "node:test";
import { topAndMine } from "../lib/topRows.ts";

const list = Array.from({ length: 12 }, (_, i) => ({ id: `e${i + 1}` }));
const ids = (r: { shown: { id: string }[] }) => r.shown.map((x) => x.id).join(",");

test("top 5 seul quand je suis dedans ou absent", () => {
  assert.equal(ids(topAndMine(list, (r) => r.id === "e3")), "e1,e2,e3,e4,e5");
  assert.equal(ids(topAndMine(list, () => false)), "e1,e2,e3,e4,e5");
  assert.equal(topAndMine(list, () => false).gap, false);
});

test("ma ligne ajoutée après le top 5, avec « … » si elle n'est pas juste après", () => {
  const six = topAndMine(list, (r) => r.id === "e6");
  assert.equal(ids(six), "e1,e2,e3,e4,e5,e6");
  assert.equal(six.gap, false);
  const ten = topAndMine(list, (r) => r.id === "e10");
  assert.equal(ids(ten), "e1,e2,e3,e4,e5,e10");
  assert.equal(ten.gap, true);
});

test("liste courte", () => {
  assert.equal(ids(topAndMine(list.slice(0, 3), (r) => r.id === "e2")), "e1,e2,e3");
});
