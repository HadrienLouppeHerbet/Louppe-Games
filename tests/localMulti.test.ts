import { test } from "node:test";
import assert from "node:assert/strict";
import { loaders, begin, actor } from "../components/local/engine.ts";
import { HERO_IDS } from "../lib/veilleurs/data.ts";
import { GAMES } from "../lib/games.ts";

const names = ["Alice", "Basile"];
for (const [slug, load] of Object.entries(loaders)) {
  test("Local Multi · " + slug, async () => {
    const engine = await load();
    const [min, max] = GAMES.find((g) => g.slug === slug)!.players;
    for (let total = min; total <= max; total++) {
      for (const bots of new Set([0, total - 2])) {
        const room = begin(engine, {
          slug,
          names: Array.from({ length: total - bots }, (_, i) => "Joueur " + (i + 1)),
          bots,
        });
        assert.equal(room.players.length, total);
        assert.equal(room.players.filter((p: { bot: boolean }) => p.bot).length, bots);
        assert.notEqual(room.phase, "lobby");
        const next = actor(engine, room);
        if (next) assert.ok(!next.bot);
      }
    }
  });
}
test("Deux humains choisissent chacun un héros avant les deux robots", async () => {
  const e = await loaders.veilleurs();
  const r = begin(e, { slug: "veilleurs", names, bots: 2 });
  for (let i = 0; i < 2; i++) {
    const p = actor(e, r)!;
    assert.equal(p.name, names[i]);
    e.rules.playerActions.pick(r, p.id, { hero: HERO_IDS[i] });
  }
  assert.equal(r.phase, "play");
  assert.equal(new Set(r.players.map((p: { hero: string }) => p.hero)).size, 4);
});
test("Aux échecs le téléphone change de main après un coup", async () => {
  const e = await loaders.chess();
  const r = begin(e, { slug: "chess", names, bots: 0 });
  const first = actor(e, r)!;
  e.rules.playerActions.move(r, first.id, { from: "e2", to: "e4", ply: 0 });
  assert.notEqual(actor(e, r)?.id, first.id);
});
