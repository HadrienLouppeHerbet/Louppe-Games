import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, choose, createRoom, createSolo, input, join, replaySolo, start, view } from "../lib/mega-splinter/logic.ts";
import { TRACK } from "../lib/mega-splinter/track.ts";

function readyRoom(count = 2) {
  const room = createRoom("Test", count, true, 0);
  const players = Array.from({ length: count }, (_, i) => join(room, `Pilote ${i}`));
  players.forEach((p) => choose(room, p.id, "surge", 0));
  return { room, players };
}

test("a full room waits for all character choices before starting", () => {
  const room = createRoom("Test", 2, true, 0);
  const a = join(room, "A");
  const b = join(room, "B");
  assert.throws(() => start(room, 0), /choisir/);
  choose(room, a.id, "ember", 0);
  choose(room, b.id, "constructor", 0);
  assert.equal(room.phase, "lobby");
  choose(room, b.id, "nova", 0);
  assert.equal(room.phase, "countdown");
  assert.equal(room.phaseEndsAt, 3000);
  advance(room, 2999);
  assert.equal(room.phase, "countdown");
  advance(room, 3000);
  assert.equal(room.phase, "racing");
  assert.equal(view(room, a.id).me?.id, a.id);
  assert.ok(!JSON.stringify(view(room, a.id)).includes(a.token));
});

test("one elimination restarts the round with survivors and the last pilot wins", () => {
  const { room, players: [leader, other, last] } = readyRoom(3);
  advance(room, 3000);
  leader.x = 1000;
  other.x = 980;
  advance(room, 4700);
  assert.equal(last.eliminated, true);
  assert.equal(room.round, 2);
  assert.equal(room.phase, "countdown");
  assert.equal(leader.x, other.x);
  const startAt = room.phaseEndsAt;
  advance(room, startAt);
  leader.x = 1000;
  advance(room, startAt + 1700);
  assert.equal(room.phase, "end");
  assert.equal(room.winner, leader.id);
});

test("a pilot returns to the upper track after a full loop", () => {
  const { room, players } = readyRoom();
  advance(room, 3000);
  for (const p of players) p.x = TRACK.right;
  advance(room, 3750);
  for (const p of players) {
    assert.equal(p.section, 2);
    p.x = TRACK.left;
  }
  advance(room, 4650);
  for (const p of players) {
    assert.equal(p.section, 0);
    assert.equal(p.laps, 1);
  }
});

test("jump and grapple are applied by the server, and stale round inputs are ignored", () => {
  const { room, players: [p] } = readyRoom();
  advance(room, 3000);
  p.x = 435;
  input(room, p, { match: room.match, round: room.round - 1, jump: true }, 3000);
  advance(room, 3050);
  assert.equal(p.y, TRACK.upper);
  input(room, p, { match: room.match, round: room.round, jumpPressed: true, grapple: true }, 3050);
  advance(room, 3150);
  assert.ok(p.y < TRACK.upper);
  assert.ok(p.x > 435);
  assert.equal(p.hook, 0);
});

test("a bot can clear obstacles and navigate both levels of the circuit", () => {
  const { room, me } = createSolo("Pilote", 1, "surge", 0);
  const bot = room.players[1];
  let jumped = false;
  for (let now = 3000; now < 22000 && bot.laps === 0; now += 20) {
    // Keep the human in camera range so the bot can demonstrate a full lap.
    Object.assign(me, { x: bot.x, y: bot.y, section: bot.section });
    advance(room, now);
    jumped ||= bot.vy < 0 && (bot.section === 0 || bot.section === 2);
  }
  assert.equal(room.solo, true);
  assert.equal(jumped, true);
  assert.ok(bot.laps > 0);
  assert.equal(view(room, me.id).players[1].bot, true);
  assert.throws(() => join(room, "Spectateur"), /privée/);
});

test("a solo pilot can replay with the same bots after an elimination", () => {
  const { room, me } = createSolo("Pilote", 2, "nova", 0);
  const opponents = room.players.slice(1).map((p) => p.id);
  for (let now = 3000; now < 7000 && !me.eliminated; now += 20) advance(room, now);
  assert.equal(me.eliminated, true);
  replaySolo(room, me.id, 7000);
  assert.equal(room.phase, "countdown");
  assert.equal(room.match, 2);
  assert.equal(me.eliminated, false);
  assert.deepEqual(room.players.slice(1).map((p) => p.id), opponents);
});
