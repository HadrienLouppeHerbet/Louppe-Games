import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cutWord } from "../lib/codes/cut.ts";
import { CODE_PACKS } from "../lib/party/words.ts";

test("Mission Codée : la césure garde le mot entier et des moitiés d'au moins 2 lettres", () => {
  for (const w of Object.values(CODE_PACKS).flatMap((p) => p.words as readonly string[]).flatMap((x) => x.split(/[ -]/))) {
    const c = cutWord(w);
    assert.equal(c.join(""), w);
    if (c.length > 1) assert.ok(c.every((x) => x.length >= 2), w);
    assert.ok(Math.max(...c.map((x) => x.length)) <= 9, `${w} → ${c.join("-")}`);
  }
  assert.deepEqual(cutWord("moissonneuse"), ["moisson", "neuse"]);
  assert.deepEqual(cutWord("roi"), ["roi"]);
});

test("Mission Codée : chaque image du plateau existe", () => {
  for (const f of ["chef0", "chef1", "tete0", "tete1", "toits"]) assert.ok(readFileSync(new URL(`../public/codes/${f}.webp`, import.meta.url)).length > 1000);
});
