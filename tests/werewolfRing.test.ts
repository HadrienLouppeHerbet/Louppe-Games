import assert from "node:assert/strict";
import { test } from "node:test";
import { ring, sizes, type Corners } from "../lib/werewolf/ring.ts";
import { aRole, deathLine, shortNames } from "../lib/werewolf/story.ts";

// cadres réels du feu (sans l'en-tête, l'annonce et les panneaux)
const FRAMES: [string, number, number, boolean, Corners][] = [
  ["ordinateur", 1440, 720, true, { w: 330, h: 300 }], ["portable", 1366, 480, true, { w: 330, h: 280 }], ["écran de classe", 1920, 880, true, { w: 330, h: 300 }],
  ["tablette", 820, 820, false, { w: 0, h: 0 }], ["téléphone", 370, 520, false, { w: 0, h: 0 }], ["petit téléphone", 340, 330, false, { w: 0, h: 0 }], ["téléphone couché", 520, 310, false, { w: 0, h: 0 }],
];

test("5 à 20 joueurs : personne ne se chevauche, ne sort du cadre ni ne marche dans le feu", () => {
  for (const [name, W, H, big, corners] of FRAMES)
    for (let n = 5; n <= 20; n++) {
      const { seats, h, compact } = ring(n, W, H, big, corners), { label, votes, hole } = sizes(big, compact), at = `${name}, ${n} joueurs`;
      assert.equal(seats.length, n, at);
      assert.ok(seats[0].b >= 42, `${at} : persos trop petits`);
      const box = seats.map((s) => { const u = s.b + label + votes; return { l: s.x - s.w / 2, r: s.x + s.w / 2, t: s.y - u / 2, b: s.y + u / 2, s }; });
      for (const [i, a] of box.entries()) {
        assert.ok(a.l >= -1 && a.r <= W + 1 && a.t >= -1 && a.b <= h + 1, `${at} : ${i} sort du cadre`);
        assert.ok(!(Math.abs(a.s.x - W / 2) < hole.w / 2 && Math.abs(a.s.y - h / 2) < hole.h / 2), `${at} : ${i} dans le feu`);
        if (corners.h) assert.ok(a.b <= h - corners.h + 1 || (a.l >= corners.w - 1 && a.r <= W - corners.w + 1), `${at} : ${i} sous un panneau`);
        for (const c of box.slice(i + 1)) assert.ok(a.r <= c.l + 1 || c.r <= a.l + 1 || a.b <= c.t + 1 || c.b <= a.t + 1, `${at} : deux joueurs se chevauchent`);
      }
    }
});

test("téléphone : jusqu'à 20 joueurs, tout tient sans agrandir le cadre du téléphone ; le premier joueur est devant", () => {
  for (let n = 5; n <= 20; n++) {
    const { seats, h } = ring(n, 370, 520);
    assert.equal(h, 520, `${n} joueurs`);
    assert.ok(seats[0].y >= Math.max(...seats.map((s) => s.y)) - 1, `${n} joueurs`);
  }
});

test("prénoms : l'initiale du nom seulement pour les homonymes", () => {
  const n = shortNames([{ id: "a", name: "Tom GARNIER" }, { id: "b", name: "Tom PETIT" }, { id: "c", name: "Léa MARTIN" }, { id: "d", name: "Joueur" }]);
  assert.deepEqual(n, { a: "Tom G.", b: "Tom P.", c: "Léa", d: "Joueur" });
});

test("les morts racontées", () => {
  assert.equal(deathLine({ cause: "wolves", role: "villager" }, "Lucas"), "Les loups ont dévoré Lucas. C'était un villageois.");
  assert.equal(deathLine({ cause: "vote", role: "wolf" }, "Tom", "en"), "The village voted Tom out. They were a werewolf.");
  assert.equal(aRole("seer"), "la voyante");
});
