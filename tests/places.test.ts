import assert from "node:assert/strict";
import { test } from "node:test";
import { placeOfEntry, placesBy, type HistoryEntry } from "../lib/history.ts";
import { applyGame, type Points } from "../lib/points.ts";

test("rangs d'après un score, ex æquo au même rang", () => {
  assert.deepEqual(placesBy([12, 40, 12, 3], (x) => x, true), [2, 4, 2, 1]); // rami : le moins de points gagne
  assert.deepEqual(placesBy([50, 80, 80], (x) => x), [3, 1, 1]); // train : le plus de butin gagne
});

test("place des anciennes parties de l'historique", () => {
  const e = (x: Partial<HistoryEntry>): HistoryEntry => ({ game: "rummy", room: "T", at: 0, result: "lose", players: 4, ...x });
  assert.equal(placeOfEntry(e({ place: 3 })), 3);
  assert.equal(placeOfEntry(e({ game: "rural", detail: "🐄 Les Vaches · 2e · 120 pts" })), 2);
  assert.equal(placeOfEntry(e({ game: "rural", detail: "🐄 Les Vaches · 1re · 300 pts", result: "win" })), 1);
  assert.equal(placeOfEntry(e({ game: "werewolf" })), 2);
  assert.equal(placeOfEntry(e({ result: "win" })), 1);
  assert.equal(placeOfEntry(e({ players: 2 })), 2);
  assert.equal(placeOfEntry(e({})), undefined);
});

test("les points cumulent la somme des places", () => {
  const p: Points = { total: 0, games: {} };
  applyGame(p, "rummy", "win", false, 1);
  applyGame(p, "rummy", "lose", false, 3);
  applyGame(p, "rummy", "lose", false);
  applyGame(p, "rummy", "lose", true, 2); // contre les robots : pas compté
  assert.deepEqual(p.games.rummy, { pts: 128, games: 3, wins: 1, placeSum: 4, placed: 2 }); // (10 + 3 + 3) × 8 (Rami)
});
