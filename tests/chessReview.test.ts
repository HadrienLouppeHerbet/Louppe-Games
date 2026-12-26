import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { chances, finished, isBad, mateLine, review, type Line } from "../lib/chess/review.ts";
import { opening, OPENINGS } from "../lib/chess/openings.ts";
import { DEFAULT_SET, setFor } from "../lib/chess/sets.ts";

const cp = (v: number, ...pv: string[]): Line => ({ score: { cp: v }, pv });
const mate = (v: number, ...pv: string[]): Line => ({ score: { mate: v }, pv });

test("ouvertures : tous les coups de la liste sont jouables, et la plus précise est reconnue", () => {
  for (const o of OPENINGS) { const c = new Chess(); for (const m of o.moves) assert.equal(c.move(m).san, m, o.fr); }
  assert.equal(opening(["e4", "e5", "Nf3", "Nc6", "Bc4", "h6"]).name?.fr, "Partie italienne");
  assert.equal(opening(["a4"]).name, null);
});
test("chances de gagner : égalité 50, mat 0 ou 100, symétrique", () => {
  assert.equal(chances({ cp: 0 }), 50);
  assert.equal(chances({ mate: 3 }), 100);
  assert.equal(chances({ mate: -1 }), 0);
  assert.ok(Math.abs(chances({ cp: 150 }) + chances({ cp: -150 }) - 100) < 1e-9);
});
test("mat du berger : la gaffe des noirs est expliquée, les blancs finissent par un mat", () => {
  const sans = ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"];
  const c = new Chess(); sans.forEach((m) => c.move(m));
  const r = review(sans, [cp(30, "e2e4"), cp(30, "e7e5"), cp(30, "g1f3"), cp(-20, "b8c6"), cp(-20, "f1c4"), cp(-20, "g7g6"), mate(1, "h5f7"), finished(c)!]);
  const bad = r.moves[5];
  assert.equal(bad.kind, "blunder"); assert.equal(bad.tag, "letMate");
  assert.match(bad.you.fr, /mat en 1 coup\./);
  assert.deepEqual([bad.best?.from, bad.best?.to], ["g7", "g6"]);
  assert.ok(!isBad(r.moves[6].kind)); assert.match(r.moves[6].you.fr, /Échec et mat/);
  assert.equal(r.advice.b[0].title.fr, "Surveille ton roi"); assert.deepEqual(r.advice.b[0].plies, [6]);
  assert.ok(r.accuracy.w > r.accuracy.b);
  assert.match(r.strengths.w[0].fr, /échec et mat/);
});
test("dame laissée en prise : la bonne pièce et la bonne case sont nommées", () => {
  const r = review(["e4", "e5", "Qh5", "Nf6", "Qxe5+", "Qe7", "Qxe7+", "Bxe7"], [cp(30, "e2e4"), cp(30, "e7e5"), cp(30, "g1f3"), cp(-20, "b8c6"), cp(60, "h5e5"), cp(60, "f8e7"), cp(60, "e5e7"), cp(60, "f8e7"), cp(60, "d2d4")]);
  assert.equal(r.moves[3].tag, "hang"); assert.match(r.moves[3].you.fr, /ton pion en prise en e5/);
  assert.ok(r.moves.slice(4).every((m) => m.tag !== "hang"), "un échange de dames n'est pas une dame perdue");
  const h = review(["e4", "e5", "Qg4", "d5"], [cp(30, "e2e4"), cp(30, "e7e5"), cp(30, "g1f3"), cp(-20, "g8f6"), cp(-40, "g4c8")]);
  assert.notEqual(h.moves[2].kind, "blunder");
  const q = review(["e4", "d5", "Qg4"], [cp(30, "e2e4"), cp(30, "e7e5"), cp(60, "e4d5"), cp(-900, "c8g4", "f2f3", "g4d7")]);
  assert.equal(q.moves[2].tag, "hang"); assert.match(q.moves[2].you.fr, /ta dame sur une case attaquée : le fou adverse/);
});
test("mat manqué : signalé même si la partie reste gagnée ; pat : partie nulle", () => {
  const c = new Chess(); const sans = ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Nf3"]; sans.forEach((m) => c.move(m));
  const r = review(sans, [cp(30), cp(30), cp(30), cp(0), cp(0), cp(0), mate(1, "h5f7"), cp(1500, "f6h5")]);
  assert.equal(r.moves[6].tag, "missedMate"); assert.ok(isBad(r.moves[6].kind));
  assert.deepEqual(finished(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")), { score: { cp: 0 }, pv: [] });
  assert.equal(finished(new Chess()), null);
});
test("mat manqué ou laissé : toute la suite est donnée, jusqu'au mat", () => {
  const sans = ["e4", "f6", "d4", "g5", "a3"];
  const r = review(sans, [cp(30), cp(60), cp(60), cp(60), mate(1, "d1h5"), cp(60)]);
  assert.deepEqual(r.moves[4].mate?.moves.map((m) => m.san), ["Qh5#"]); assert.equal(r.moves[4].mate?.skip, 0);
  assert.equal(r.moves[4].mate?.moves[0].text.fr, "dame d1 → h5");
  const l = review(["f3", "e5", "g4"], [cp(30), cp(-60), cp(-60), mate(-1, "d8h4")]);
  assert.equal(l.moves[2].tag, "letMate"); assert.equal(l.moves[2].mate?.skip, 1); assert.deepEqual(l.moves[2].mate?.moves.map((m) => m.san), ["Qh4#"]);
  // mat en 2 : dame et roi ; la suite compte aussi la réponse de l'adversaire
  const fen = "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1", two = mateLine(fen, ["f6f7", "h8h7", "g1h1"], "w", 0);
  assert.deepEqual([two?.n, two?.moves.length], [2, 3]);
  assert.equal(mateLine(fen, ["f6f7", "h8h7"], "w", 0), null, "suite coupée avant le mat : rien à montrer");
  assert.equal(mateLine(fen, ["f6f7", "a1a2"], "w", 0), null);
});
test("partie déjà perdue : pas de félicitations pour un coup quelconque", () => {
  const r = review(["a4", "e5"], [cp(-1500, "d2d4"), cp(-1600, "d7d5"), cp(-1500)]);
  assert.equal(r.moves[0].kind, "good"); assert.match(r.moves[0].you.fr, /déjà presque décidée/);
});
test("seul coup possible : jamais une faute ; conseils limités à trois", () => {
  const sans = ["f3", "e5", "g4", "Qh4#"], c = new Chess(); sans.forEach((m) => c.move(m));
  const r = review(sans, [cp(30, "e2e4"), cp(-60, "e7e5"), cp(-60, "e2e4"), mate(-1, "d8h4"), finished(c)!]);
  assert.equal(r.moves[2].tag, "letMate"); assert.equal(r.accuracy.b, 100);
  assert.ok(r.advice.w.length <= 3); assert.equal(r.advice.b.length, 0);
});
test("pièces : classiques pour un invité, choix du compte pour un inscrit", () => {
  assert.equal(setFor({}), "classique");
  assert.equal(setFor({ id: "a" }), DEFAULT_SET);
  assert.equal(setFor({ id: "a", chessSet: "statues" }), "statues");
});
