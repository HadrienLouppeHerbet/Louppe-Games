import assert from "node:assert/strict";
import { test } from "node:test";
import { createHosted, hostedName, idleS, isHost, MAX_HOSTED, maxHosted, purgeHosted, touchHosted, unregisterHosted } from "../lib/hosted.ts";
import { createRepo } from "../lib/rooms.ts";
import { kv } from "../lib/store.ts";

type Room = { id: string; name: string; createdAt: number; updatedAt: number; host?: string | null; players?: { bot?: boolean }[] };
const repo = createRepo<Room>("testgame");
const repo2 = createRepo<Room>("othergame");
let n = 0;
const make = (host: string, r_ = repo, bots = false) => async () => {
  const r: Room = { id: `r${++n}`, name: "Salle", createdAt: Date.now(), updatedAt: 0, host, players: bots ? [{}, { bot: true }] : [{}] };
  await r_.saveRoom(r);
  return r;
};
const reset = async () => {
  for (const [slug, r_] of [["testgame", repo], ["othergame", repo2]] as const)
    for (const r of await r_.listRooms()) {
      await r_.deleteRoom(r.id);
      await unregisterHosted(slug, r.id);
    }
};

test("student rooms: one per student, at most 5 per game", async () => {
  await reset();
  const a = await createHosted("testgame", "Léa Martin", make("Léa Martin"));
  await assert.rejects(createHosted("testgame", "léa martin", make("léa martin")), /déjà une salle/);
  for (let i = 1; i < MAX_HOSTED; i++) await createHosted("testgame", `Élève ${i}`, make(`Élève ${i}`));
  await assert.rejects(createHosted("testgame", "Tom Petit", make("Tom Petit")), /déjà 5 salles/);
  // un autre jeu a ses propres 5 places
  await createHosted("othergame", "Tom Petit", make("Tom Petit", repo2));
  // l'hôte ferme sa salle : une place se libère
  await repo.deleteRoom(a.id);
  await unregisterHosted("testgame", a.id);
  await createHosted("testgame", "Zoé Durand", make("Zoé Durand"));
  await reset();
});

test("student rooms: rooms with virtual players don't count", async () => {
  await reset();
  for (let i = 0; i < MAX_HOSTED; i++) await createHosted("testgame", `Bot ${i}`, make(`Bot ${i}`, repo, true));
  for (let i = 0; i < MAX_HOSTED; i++) await createHosted("testgame", `Élève ${i}`, make(`Élève ${i}`));
  await assert.rejects(createHosted("testgame", "Tom Petit", make("Tom Petit")), /déjà 5 salles/);
  await reset();
});

test("student rooms: deleted after 2 h without student action", async () => {
  await reset();
  const r = await createHosted("testgame", "Léa Martin", make("Léa Martin"));
  await touchHosted("testgame", r);
  // plus aucune action depuis 2 h : la clé de vie a expiré
  await kv.del(`hosted:alive:testgame:${r.id}`);
  await kv.del("hosted:purge");
  await purgeHosted();
  assert.equal(await repo.getRoom(r.id), null);
  assert.equal((await repo.listRooms()).length, 0);
  // la place est libérée
  await createHosted("testgame", "Léa Martin", make("Léa Martin"));
  await reset();
});

test("student rooms: chess allows 10 rooms kept 24 h", async () => {
  assert.equal(maxHosted("chess"), 10);
  assert.equal(idleS("chess"), 24 * 60 * 60);
  assert.equal(maxHosted("imposter"), MAX_HOSTED);
  assert.equal(idleS("imposter"), 2 * 60 * 60);
  const chess = createRepo<Room>("chess");
  for (const r of await chess.listRooms()) { await chess.deleteRoom(r.id); await unregisterHosted("chess", r.id); }
  const made: string[] = [];
  for (let i = 0; i < 10; i++) made.push((await createHosted("chess", `Joueur ${i}`, make(`Joueur ${i}`, chess))).id);
  await assert.rejects(createHosted("chess", "Tom Petit", make("Tom Petit", chess)), /déjà 10 salles/);
  for (const id of made) { await chess.deleteRoom(id); await unregisterHosted("chess", id); }
});

test("student rooms: host check and default name", () => {
  assert.ok(isHost({ host: "Léa Martin" }, "léa martin"));
  assert.ok(!isHost({ host: "Léa Martin" }, "Tom Petit"));
  assert.ok(!isHost({ host: null }, "Léa Martin"));
  assert.equal(hostedName("", "Léa Martin"), "Salle de Léa");
  assert.equal(hostedName("  Les   champions ", "Léa Martin"), "Les champions");
});
