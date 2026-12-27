import { test } from "node:test";
import assert from "node:assert/strict";
import { fitText, heights, lineup, stageOrder } from "../lib/imposter/lineup.ts";

const FRAMES = [[370, 560, false], [340, 430, false], [600, 220, false], [1392, 640, true], [1870, 820, true]] as const;

test("commissariat : de 1 à 40 suspects, personne ne se chevauche et personne ne sort du cadre", () => {
  for (const [W, H, big] of FRAMES)
    for (const votes of [false, true])
      for (let n = 1; n <= 40; n++) {
        const l = lineup(n, W, H, big, votes), { clue, label } = heights(big, votes);
        assert.equal(l.spots.length, n);
        assert.ok(l.b >= (big ? 92 : 60), `${n} joueurs dans ${W}×${H} : ${l.b}`);
        assert.ok(l.b + clue + label <= l.row + 1, "l'indice ne touche pas la marche du dessus");
        assert.ok(l.b <= l.w * 1.17, "les voisins ne se marchent pas dessus");
        for (const s of l.spots) {
          assert.ok(s.x - l.w / 2 >= -0.5 && s.x + l.w / 2 <= W + 0.5);
          assert.ok(s.feet - l.b - clue >= -1 && s.feet + label <= l.h + 0.5);
        }
      }
});

test("commissariat : six suspects sur une ligne à l'ordinateur, sur des marches au téléphone, sans défiler", () => {
  assert.equal(lineup(6, 1392, 640, true).rows, 1);
  const tel = lineup(6, 370, 560, false);
  assert.ok(tel.rows > 1 && tel.h === 560);
  const huit = lineup(8, 1392, 640, true);
  assert.deepEqual([huit.rows, huit.cols], [2, 4]);
  assert.ok(lineup(30, 370, 480, false).h > 480);
});

test("commissariat : l'ordre de passage ne bouge pas quand quelqu'un est éliminé", () => {
  const players = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  const clues = ["b", "c", "d"].map((playerId) => ({ round: 2, playerId }));
  // « e » est sorti à la manche 1, « c » vient d'être éliminé
  assert.deepEqual(stageOrder({ round: 2, order: ["b", "d", "a"], clues, players }), ["b", "c", "d", "a", "e"]);
  // joueur parti de la salle : plus sur scène
  assert.deepEqual(stageOrder({ round: 2, order: ["b"], clues, players: [{ id: "b" }] }), ["b"]);
});

test("indices : les mots longs rapetissent", () => {
  assert.equal(fitText("rain", 200, 30), 30);
  assert.ok(fitText("international", 110, 20) < 16);
});
