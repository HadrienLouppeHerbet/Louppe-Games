import assert from "node:assert/strict";
import { test } from "node:test";
import {
  composition, createRoom, dawn, hunterShoot, join, kick, lynch, seerLook, skipStep, startGame, viewFor, vote, witchAct, wolvesKill,
  type Role, type Room,
} from "../lib/werewolf/logic.ts";

function room(n: number, config = {}) {
  const r = createRoom({ name: "Test", maxPlayers: n, autoStart: false, config });
  for (let i = 0; i < n; i++) join(r, `Joueur ${i}`, false);
  return r;
}
const withRole = (r: Room, role: Role) => r.players.filter((p) => p.alive && p.role === role);
const notWolf = (r: Room) => r.players.filter((p) => p.alive && p.role !== "wolf");

test("asks the first players to be GM until one says yes", () => {
  const r = createRoom({ name: "x", maxPlayers: 5 });
  assert.equal(join(r, "Alice A", undefined).kind, "ask");
  assert.equal(join(r, "Alice A", false).kind, "player");
  assert.equal(join(r, "Bob B", undefined).kind, "ask");
  assert.equal(join(r, "Bob B", true).kind, "gm");
  // once there is a GM, nobody is asked anymore
  assert.equal(join(r, "Chloé C", undefined).kind, "player");
  // rejoining returns the same seat
  const again = join(r, "bob b", undefined);
  assert.equal(again.kind, "gm");
});

test("auto-starts when full and a GM is present", () => {
  const r = createRoom({ name: "x", maxPlayers: 5 });
  for (let i = 0; i < 5; i++) join(r, `P ${i}`, false);
  assert.equal(r.phase, "lobby");
  join(r, "Le MJ", true);
  assert.equal(r.phase, "night");
  assert.ok(r.players.every((p) => p.role));
});

test("composition", () => {
  assert.deepEqual(composition(5, { wolves: null, seer: true, witch: true, hunter: true, girl: false }).sort(), ["hunter", "seer", "villager", "witch", "wolf"].sort());
  assert.equal(composition(12, { wolves: null, seer: true, witch: false, hunter: false, girl: false }).filter((x) => x === "wolf").length, 3);
});

test("players only see their own role, wolves see each other", () => {
  const r = room(8);
  startGame(r);
  const wolf = withRole(r, "wolf")[0];
  const villager = notWolf(r)[0];
  const vw = viewFor(r, wolf.id, false);
  assert.equal(vw.players.filter((p) => p.role === "wolf").length, withRole(r, "wolf").length);
  const vv = viewFor(r, villager.id, false);
  assert.equal(vv.players.filter((p) => p.role).length, 1);
  assert.equal(vv.night, null);
});

test("full night: seer, wolves, witch saves, nobody dies", () => {
  const r = room(6);
  startGame(r);
  assert.equal(r.nightStep, "seer");
  const victim = notWolf(r).find((p) => p.role !== "seer")!;
  seerLook(r, withRole(r, "wolf")[0].id);
  assert.equal(viewFor(r, withRole(r, "seer")[0].id, false).visions[0].role, "wolf");
  wolvesKill(r, victim.id);
  assert.equal(r.nightStep, "witch");
  const witch = withRole(r, "witch")[0];
  assert.equal(viewFor(r, witch.id, false).witchInfo?.victim, victim.id);
  witchAct(r, true, null);
  dawn(r);
  assert.equal(r.phase, "day");
  assert.equal(r.lastDeaths.length, 0);
  assert.equal(r.potions.heal, false);
});

test("village wins when the last wolf is voted out", () => {
  const r = room(5, { witch: false, hunter: false });
  startGame(r);
  const wolf = withRole(r, "wolf")[0];
  skipStep(r); // seer
  wolvesKill(r, notWolf(r).find((p) => p.role !== "seer")!.id);
  dawn(r);
  for (const p of r.players.filter((x) => x.alive && x.id !== wolf.id)) vote(r, p.id, wolf.id);
  lynch(r, wolf.id);
  assert.equal(r.phase, "end");
  assert.equal(r.winner, "village");
});

test("wolves win when they equal the villagers", () => {
  const r = room(5, { wolves: 2, seer: false, witch: false, hunter: false });
  startGame(r);
  wolvesKill(r, notWolf(r)[0].id);
  dawn(r); // 2 wolves vs 2
  assert.equal(r.winner, "wolves");
});

test("hunter shoots when killed, then the game goes on", () => {
  const r = room(7, { wolves: 1, seer: false, witch: false, hunter: true });
  startGame(r);
  const hunter = withRole(r, "hunter")[0];
  wolvesKill(r, hunter.id);
  dawn(r);
  assert.equal(r.phase, "hunter");
  const target = notWolf(r).find((p) => p.alive)!;
  hunterShoot(r, target.id);
  assert.equal(r.phase, "day");
  assert.deepEqual(r.lastDeaths.sort(), [hunter.id, target.id].sort());
});

test("hunter can win the game for the village", () => {
  const r = room(5, { wolves: 1, seer: false, witch: false, hunter: true });
  startGame(r);
  const hunter = withRole(r, "hunter")[0];
  wolvesKill(r, hunter.id);
  dawn(r);
  hunterShoot(r, withRole(r, "wolf")[0].id);
  assert.equal(r.winner, "village");
});

test("kicking the GM lets the teacher take over", () => {
  const r = createRoom({ name: "x", maxPlayers: 5 });
  const gm = join(r, "MJ", true) as { id: string };
  for (let i = 0; i < 5; i++) join(r, `P ${i}`, false);
  assert.equal(r.phase, "night");
  kick(r, gm.id);
  assert.equal(r.gm, null);
  assert.equal(r.phase, "night");
});
