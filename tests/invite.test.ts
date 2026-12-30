import assert from "node:assert/strict";
import { test } from "node:test";
import { PLAYED_GAMES } from "../lib/games.ts";
import { invitePath, parseInvite } from "../lib/invite.ts";

const read = (path: string) => parseInvite(new URL(path, "https://exemple.fr").searchParams.get("rejoindre"));

test("invitation : l'adresse du QR code ramène à la bonne salle, pour tous les jeux à plusieurs", () => {
  for (const g of PLAYED_GAMES.filter((g) => !["animalerie", "toboggan"].includes(g.slug))) {
    const i = read(invitePath(g.slug, "ab12cd34"));
    assert.equal(i?.slug, g.slug, g.slug);
    assert.equal(i?.id, "ab12cd34");
  }
  assert.equal(read(invitePath("kart", "ABCD"))?.live, "/kart/multi?salle=ABCD");
  assert.equal(read(invitePath("chess", "ab12"))?.live, undefined);
});

test("invitation : une adresse trafiquée est ignorée", () => {
  for (const x of [null, "", "chess", "chess.", "inconnu.ab12", "constructor.ab12", "chess.../../admin", "chess.a/b", "https://mechant.fr"]) assert.equal(parseInvite(x), null, String(x));
});
