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
  assert.ok(r.imposterIds[0]);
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
  const crew = roundOrder(r).find((id) => id !== r.imposterIds[0])!;
  // make crew member speak first
  r.seating = [crew, ...r.seating.filter((id) => id !== crew)];
  assert.throws(() => submitClue(r, crew, "cute cats"));
  submitClue(r, crew, "pet category"); // "cat" inside a word is fine
});

test("crew wins when the imposter is voted out", () => {
  const r = fullRoom(5);
  playClues(r);
  assert.equal(r.phase, "voting");
  voteAllFor(r, r.imposterIds[0]);
  assert.equal(r.phase, "end");
  assert.equal(r.winner, "crew");
});

test("wrong vote continues, imposter wins at 3 players", () => {
  const r = fullRoom(5);
  const crew = () => r.players.filter((p) => p.alive && p.id !== r.imposterIds[0]);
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
  if (speaker === r.imposterIds[0]) return; // covered elsewhere
  kickPlayer(r, speaker);
  assert.equal(currentSpeaker(r), order[2]);
});

test("decoy mode: imposter gets another word and doesn't know", () => {
  const r = fullRoom(4, { imposterMode: "decoy" });
  const v = viewFor(r, r.imposterIds[0], false);
  assert.equal(v.secret?.isImposter, null);
  assert.equal(v.secret?.word, r.decoy);
  assert.notEqual(r.decoy, r.word);
});

test("restart picks a new word", () => {
  const r = fullRoom(4);
  const first = r.word;
  playClues(r);
  voteAllFor(r, r.imposterIds[0]);
  startGame(r);
  assert.equal(r.phase, "clues");
  assert.notEqual(r.word, first);
  assert.ok(r.players.every((p) => p.alive));
});

test("points: good voters +1, crew win +2 each", () => {
  const r = fullRoom(5);
  playClues(r);
  const imp = r.imposterIds[0];
  voteAllFor(r, imp);
  // 4 crew voted imposter (+1) and win (+2) → 3 each ; imposter 0
  for (const p of r.players) assert.equal(p.score, p.id === imp ? 0 : 3, p.name);
  const last = r.history[r.history.length - 1];
  assert.equal(Object.values(last.gains!).reduce((a, b) => a + b, 0), 12);
});

test("points: imposter +1 per survived round, +4 on win, scores kept on replay", () => {
  const r = fullRoom(5);
  const imp = r.imposterIds[0];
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
      assert.notEqual(roundOrder(r)[0], r.imposterIds[0]);
      assert.equal(roundOrder(r).length, 5);
    }
  }
});

test("several imposters: chosen at start, never first, each one sees the imposter screen", () => {
  const r = fullRoom(8, { imposterCount: 3 });
  assert.equal(r.imposterIds.length, 3);
  assert.equal(new Set(r.imposterIds).size, 3);
  const views = r.players.map((p) => viewFor(r, p.id, false));
  assert.equal(views.filter((v) => v.secret?.isImposter).length, 3);
  assert.ok(views.every((v) => v.imposters === 3));
  for (let round = 1; round <= 8; round++) {
    r.round = round;
    assert.ok(!r.imposterIds.includes(roundOrder(r)[0]));
  }
});

test("several imposters: room size is checked, count reduced when few players", () => {
  assert.throws(() => createRoom({ name: "x", maxPlayers: 5, imposterCount: 2 }));
  assert.throws(() => createRoom({ name: "x", maxPlayers: 8, imposterCount: 4 }));
  const r = createRoom({ name: "x", maxPlayers: 8, imposterCount: 3, autoStart: false });
  for (let i = 0; i < 5; i++) joinRoom(r, `P${i}`);
  startGame(r);
  assert.equal(r.imposterIds.length, 1); // 5 joueurs : un seul imposteur possible
});

test("several imposters: crew must find them all, imposters win when the crew is too small", () => {
  const r = fullRoom(6, { imposterCount: 2 });
  const [i1, i2] = r.imposterIds;
  playClues(r);
  voteAllFor(r, i1);
  assert.equal(r.phase, "reveal"); // il en reste un
  advanceIfDue(r, Date.now() + 60_000);
  playClues(r);
  voteAllFor(r, i2);
  assert.equal(r.winner, "crew");

  const s = fullRoom(6, { imposterCount: 2 });
  const crew = () => s.players.filter((p) => p.alive && !s.imposterIds.includes(p.id));
  playClues(s);
  voteAllFor(s, crew()[0].id); // 2 imposteurs, 3 de l'équipe : 3 > 2 + 1 ? non → fini
  assert.equal(s.winner, "imposter");
  for (const id of s.imposterIds) assert.equal(s.players.find((p) => p.id === id)!.score, 1 + 4);
});

test("several imposters: kicking one imposter does not end the game", () => {
  const r = fullRoom(8, { imposterCount: 2 });
  kickPlayer(r, r.imposterIds[0]);
  assert.equal(r.phase, "clues");
  kickPlayer(r, r.imposterIds[1]);
  assert.equal(r.winner, "crew");
});

test("room without seat limit: never full, never auto-starts, teacher starts it", () => {
  const r = createRoom({ name: "Classe", maxPlayers: 99, imposterCount: 3, autoStart: true });
  assert.equal(r.autoStart, false);
  for (let i = 0; i < 25; i++) joinRoom(r, `Eleve${i}`);
  assert.equal(r.phase, "lobby");
  startGame(r);
  assert.equal(r.imposterIds.length, 3);
  assert.equal(roundOrder(r).length, 25);
  assert.throws(() => createRoom({ name: "x", maxPlayers: 50 }));
});

test("up to 7 imposters in a room without seat limit, fewer if players are missing", () => {
  assert.throws(() => createRoom({ name: "x", maxPlayers: 99, imposterCount: 8 }));
  const r = createRoom({ name: "Classe", maxPlayers: 99, imposterCount: 7 });
  for (let i = 0; i < 16; i++) joinRoom(r, `Eleve${i}`);
  startGame(r);
  assert.equal(r.imposterIds.length, 7);
  const s = createRoom({ name: "Petit groupe", maxPlayers: 99, imposterCount: 7 });
  for (let i = 0; i < 11; i++) joinRoom(s, `Eleve${i}`);
  startGame(s);
  assert.equal(s.imposterIds.length, 4);
});

test("clues: 2 words max, never the same clue twice in a game", () => {
  const r = fullRoom(4);
  const [a, b] = roundOrder(r);
  assert.throws(() => submitClue(r, a, "a big dog"), /2 mots/);
  submitClue(r, a, "Big dog");
  assert.throws(() => submitClue(r, b, "big  DOGS!"), /déjà/);
  submitClue(r, b, "small dog");
});

test("english-only clues: real words, one typo allowed from 4 letters", async () => {
  const { checkEnglish, isEnglish } = await import("../lib/imposter/english.ts");
  for (const w of ["house", "Houses", "running", "hous", "hosue", "hause", "elephant", "table", "orange", "chat"]) assert.ok(isEnglish(w), w);
  for (const w of ["voiture", "bonjour", "maison", "chien", "merci", "rouge", "éléphant", "xo"]) assert.ok(!isEnglish(w), w);
  checkEnglish("big house!");
  checkEnglish("don't 4");
  assert.throws(() => checkEnglish("big voiture"), /voiture/);
  const r = fullRoom(4, { englishOnly: true });
  const [a] = roundOrder(r);
  assert.throws(() => submitClue(r, a, "bonjour", checkEnglish), /anglais/);
  submitClue(r, a, "hello", checkEnglish);
});

test("student categories: 15 words each, unique words", async () => {
  const { BUILTIN_WORDS, STUDENT_CATEGORIES } = await import("../lib/imposter/words.ts");
  for (const c of STUDENT_CATEGORIES) assert.equal(BUILTIN_WORDS.filter((w) => w.category === c.id).length, 15, c.id);
  const words = BUILTIN_WORDS.map((w) => w.word.toLowerCase());
  assert.equal(new Set(words).size, words.length);
});

test("student rooms: French words, 15 per category, unique", async () => {
  const { STUDENT_CATEGORIES, STUDENT_WORDS_FR, frenchWordsForCategories } = await import("../lib/imposter/words.ts");
  for (const c of STUDENT_CATEGORIES) assert.equal(STUDENT_WORDS_FR.filter((w) => w.id === c.id).length, 15, c.id);
  const words = STUDENT_WORDS_FR.map((w) => w.word.toLowerCase());
  assert.equal(new Set(words).size, words.length);
  assert.equal(frenchWordsForCategories([]).length, STUDENT_WORDS_FR.length);
  const school = frenchWordsForCategories(["School"]);
  assert.equal(school.length, 15);
  assert.ok(school.some((w) => w.word === "crayon" && w.category === "École"));
});

test("3 players: one single round, then the game ends", () => {
  for (const catchHim of [true, false]) {
    const r = fullRoom(3);
    assert.equal(r.phase, "clues");
    playClues(r);
    const imp = r.imposterIds[0];
    const crew = r.players.find((p) => p.id !== imp)!.id;
    voteAllFor(r, catchHim ? imp : crew);
    assert.equal(r.phase, "end");
    assert.equal(r.winner, catchHim ? "crew" : "imposter");
  }
});

import { castVote as voteX, createRoom as makeX, joinRoom as joinX, leaderboard as boardX, startGame as startX, viewFor as viewX } from "../lib/imposter/logic.ts";

test("points cachés aux joueurs pendant la partie, visibles à la fin", () => {
  const r = makeX({ name: "P", maxPlayers: 6, autoStart: false, clueMode: "oral", imposterMode: "nothing", imposterCount: 1 } as Parameters<typeof makeX>[0]);
  const ps = ["Ana A", "Bob B", "Cid C", "Dan D", "Eve E"].map((n) => joinX(r, n));
  startX(r, () => 0.1);
  // tout le monde vote contre un joueur de l'équipe : l'imposteur survit et gagne 1 point
  r.phase = "voting";
  const imp = r.imposterIds[0];
  const crew = ps.filter((p) => p.id !== imp);
  for (const p of ps) voteX(r, p.id, p.id === crew[0].id ? crew[1].id : crew[0].id);
  assert.ok((r.players.find((p) => p.id === imp)!.score ?? 0) > 0);
  if ((r.phase as string) !== "end") {
    const v = viewX(r, crew[2].id, false);
    assert.equal(v.players.find((p) => p.id === imp)!.score, 0);
    assert.ok(v.history.every((h) => Object.keys(h.gains ?? {}).length === 0));
    assert.equal(boardX([r]).find((x) => x.name === r.players.find((p) => p.id === imp)!.name)!.score, 0);
    // le formateur voit tout
    assert.ok(viewX(r, null, true).players.find((p) => p.id === imp)!.score > 0);
  }
  r.phase = "end";
  assert.ok(viewX(r, crew[2].id, false).players.find((p) => p.id === imp)!.score > 0);
});
