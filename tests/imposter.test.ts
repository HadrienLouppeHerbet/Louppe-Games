import assert from "node:assert/strict";
import { test } from "node:test";
import {
  castVote, createRoom, currentSpeaker, joinRoom, kickPlayer, roundOrder, submitClue, viewFor,
  advanceIfDue, leaderboard, startGame, type Room,
} from "../lib/imposter/logic.ts";
import { base32Encode, hotp, verifyTotp } from "../lib/totp.ts";

function fullRoom(n: number, opts: Partial<Parameters<typeof createRoom>[0]> = {}) {
  const r = createRoom({ name: "Test", maxPlayers: n, ...opts });
  for (let i = 0; i < n; i++) joinRoom(r, `Player${i}`);
  return r;
}

function playClues(r: Room) {
  while (r.phase === "clues") submitClue(r, currentSpeaker(r)!, `clue ${Math.random()}`);
}

function voteAllFor(r: Room, target: string) {
  const alive = r.players.filter((p) => p.alive);
  for (const p of alive) {
    const t = p.id === target ? alive.find((x) => x.id !== target)!.id : target;
    if (r.phase === "voting") castVote(r, p.id, t);
  }
}

test("TOTP matches RFC 6238 test vector", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  assert.equal(hotp(secret, Math.floor(59 / 30)), "287082");
  assert.equal(hotp(secret, Math.floor(1111111109 / 30)), "081804");
  assert.notEqual(verifyTotp(secret, "081804", 1111111109 * 1000), null);
  assert.equal(verifyTotp(secret, "000000", 1111111109 * 1000), null);
});

test("room auto-starts when full and only one imposter", () => {
  const r = fullRoom(5);
  assert.equal(r.phase, "clues");
  assert.ok(r.imposterId);
  const views = r.players.map((p) => viewFor(r, p.id, false));
  assert.equal(views.filter((v) => v.secret?.isImposter).length, 1);
  assert.equal(views.filter((v) => v.secret?.word === r.word).length, 4);
  // nobody can see the imposter before the end
  assert.ok(views.every((v) => v.reveal === null));
});

test("cannot join a full or started room, nickname unique", () => {
  const r = createRoom({ name: "x", maxPlayers: 4, autoStart: false });
  joinRoom(r, "Bob");
  assert.throws(() => joinRoom(r, "bob"));
  joinRoom(r, "A1"); joinRoom(r, "A2"); joinRoom(r, "A3");
  assert.throws(() => joinRoom(r, "A4"));
  assert.equal(r.phase, "lobby");
});

test("turn order is enforced", () => {
  const r = fullRoom(4);
  const order = roundOrder(r);
  assert.throws(() => submitClue(r, order[1], "hello"));
  submitClue(r, order[0], "hello");
  assert.equal(currentSpeaker(r), order[1]);
});

test("cannot write the secret word", () => {
  const r = fullRoom(4);
  r.word = "cat";
  const crew = roundOrder(r).find((id) => id !== r.imposterId)!;
  // make crew member speak first
  r.seating = [crew, ...r.seating.filter((id) => id !== crew)];
  assert.throws(() => submitClue(r, crew, "Cats are cute"));
  submitClue(r, crew, "category of pets"); // "cat" inside a word is fine
});

test("crew wins when the imposter is voted out", () => {
  const r = fullRoom(5);
  playClues(r);
  assert.equal(r.phase, "voting");
  voteAllFor(r, r.imposterId!);
  assert.equal(r.phase, "end");
  assert.equal(r.winner, "crew");
});

test("wrong vote continues, imposter wins at 3 players", () => {
  const r = fullRoom(5);
  const crew = () => r.players.filter((p) => p.alive && p.id !== r.imposterId);
  playClues(r);
  voteAllFor(r, crew()[0].id);
  assert.equal(r.phase, "reveal");
  assert.equal(r.players.filter((p) => p.alive).length, 4);
  assert.ok(advanceIfDue(r, Date.now() + 60_000));
  assert.equal(r.phase, "clues");
  assert.equal(r.round, 2);
  playClues(r);
  voteAllFor(r, crew()[0].id);
  assert.equal(r.phase, "end");
  assert.equal(r.winner, "imposter");
});

test("tie eliminates nobody", () => {
  const r = fullRoom(4);
  playClues(r);
  const [a, b, c, d] = r.players;
  castVote(r, a.id, b.id);
  castVote(r, b.id, a.id);
  castVote(r, c.id, a.id);
  castVote(r, d.id, b.id);
  assert.equal(r.phase, "reveal");
  assert.equal(r.history[0].tie, true);
  assert.equal(r.players.filter((p) => p.alive).length, 4);
});

test("kicking the current speaker passes the turn", () => {
  const r = fullRoom(6);
  const order = roundOrder(r);
  submitClue(r, order[0], "one");
  const speaker = currentSpeaker(r)!;
  if (speaker === r.imposterId) return; // covered elsewhere
  kickPlayer(r, speaker);
  assert.equal(currentSpeaker(r), order[2]);
});

test("decoy mode: imposter gets another word and doesn't know", () => {
  const r = fullRoom(4, { imposterMode: "decoy" });
  const v = viewFor(r, r.imposterId, false);
  assert.equal(v.secret?.isImposter, null);
  assert.equal(v.secret?.word, r.decoy);
  assert.notEqual(r.decoy, r.word);
});

test("restart picks a new word", () => {
  const r = fullRoom(4);
  const first = r.word;
  playClues(r);
  voteAllFor(r, r.imposterId!);
  startGame(r);
  assert.equal(r.phase, "clues");
  assert.notEqual(r.word, first);
  assert.ok(r.players.every((p) => p.alive));
});

test("points: good voters +1, crew win +2 each", () => {
  const r = fullRoom(5);
  playClues(r);
  const imp = r.imposterId!;
  voteAllFor(r, imp);
  // 4 crew voted imposter (+1) and win (+2) → 3 each ; imposter 0
  for (const p of r.players) assert.equal(p.score, p.id === imp ? 0 : 3, p.name);
  const last = r.history[r.history.length - 1];
  assert.equal(Object.values(last.gains!).reduce((a, b) => a + b, 0), 12);
});

test("points: imposter +1 per survived round, +4 on win, scores kept on replay", () => {
  const r = fullRoom(5);
  const imp = r.imposterId!;
  const crew = () => r.players.filter((p) => p.alive && p.id !== imp);
  playClues(r);
  voteAllFor(r, crew()[0].id); // nobody votes imposter
  assert.equal(r.players.find((p) => p.id === imp)!.score, 1);
  advanceIfDue(r, Date.now() + 60_000);
  playClues(r);
  voteAllFor(r, crew()[0].id);
  assert.equal(r.winner, "imposter");
  assert.equal(r.players.find((p) => p.id === imp)!.score, 1 + 1 + 4);
  startGame(r);
  assert.equal(r.players.find((p) => p.id === imp)!.score, 6);
});

test("leaderboard merges rooms and sorts by score", () => {
  const a = fullRoom(4);
  const b = fullRoom(4);
  a.players[0].score = 5;
  b.players[2].score = 9;
  const rows = leaderboard([a, b]);
  assert.equal(rows.length, 8);
  assert.equal(rows[0].score, 9);
  assert.equal(rows[1].score, 5);
});

test("the imposter never speaks first", () => {
  for (let k = 0; k < 30; k++) {
    const r = fullRoom(5);
    for (let round = 1; round <= 5; round++) {
      r.round = round;
      assert.notEqual(roundOrder(r)[0], r.imposterId);
      assert.equal(roundOrder(r).length, 5);
    }
  }
});
