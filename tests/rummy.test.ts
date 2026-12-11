import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advance, BOT_DELAY_MS, isLinedUp, kick, lineBlocks, createSolo, replaySolo, bestArrangement, card, createRoom, currentId, DECK_SIZE, discard, draw, isMeld, join, penalty, startGame, viewFor, voteSkip, type Room,
} from "../lib/rummy/logic.ts";

/** id d'une carte : famille s (0..4), valeur v (3..13), exemplaire c (0/1). */
const C = (s: number, v: number, c = 0) => c * 55 + s * 11 + (v - 3);
const J = (k = 0) => 110 + k;

test("deck: 116 unique cards, 6 jokers, no 2 or ace", () => {
  const all = Array.from({ length: DECK_SIZE }, (_, i) => card(i));
  assert.equal(all.filter((c) => c.joker).length, 6);
  assert.ok(all.filter((c) => !c.joker).every((c) => c.rank >= 3 && c.rank <= 13 && c.suit >= 0 && c.suit <= 4));
  assert.equal(card(C(4, 13, 1)).rank, 13);
});

test("melds: groups, runs, jokers, no wrap-around", () => {
  const W = 3; // round 1: 3s are wild
  assert.ok(isMeld([C(0, 8), C(1, 8), C(2, 8)], W)); // three 8s
  assert.ok(isMeld([C(1, 5), C(1, 6), C(1, 7)], W)); // 5-6-7 hearts
  assert.ok(isMeld([C(0, 5), J(), C(0, 7)], W)); // joker fills a gap
  assert.ok(isMeld([C(0, 5), C(2, 3), C(0, 7)], W)); // round wild fills a gap
  assert.ok(isMeld([J(0), J(1), J(2)], W)); // jokers only
  assert.ok(!isMeld([C(1, 5), C(1, 6), C(2, 7)], W)); // mixed suits
  assert.ok(!isMeld([C(1, 12), C(1, 13), C(1, 4)], W)); // K → 4 no wrap
  assert.ok(!isMeld([C(1, 6), C(1, 6, 1), C(1, 7)], W)); // duplicate in a run
  assert.ok(!isMeld([C(1, 6), C(1, 7)], W)); // too short
});

test("penalties: face value, wild 20, joker 50", () => {
  assert.equal(penalty(C(0, 12), 7), 12);
  assert.equal(penalty(C(0, 7), 7), 20);
  assert.equal(penalty(J(), 7), 50);
  // example from the sheet: a 4, a Queen (other suit) and a joker = 66
  assert.equal(bestArrangement([C(0, 4), C(1, 12), J()], 9).penalty, 66);
  // same suit: 4… joker… no (gap too big), but Q-K + joker makes a run
  assert.equal(bestArrangement([C(1, 12), C(1, 13), J()], 9).penalty, 0);
});

test("best arrangement finds the optimal partition", () => {
  // round of 5s (wild 7? no: round 5 → 7 cards, wild = 7)
  const hand = [C(1, 9), C(1, 10), C(1, 11), C(0, 4), C(2, 4), C(3, 4), C(4, 13)];
  const a = bestArrangement(hand, 7);
  assert.equal(a.penalty, 13);
  assert.equal(a.melds.length, 2);
  assert.deepEqual(a.leftover, [C(4, 13)]);
  // Q-K of moons + a wild 7 → everything combined
  assert.equal(bestArrangement([...hand.slice(0, 6), C(4, 13), C(4, 12), C(0, 7)], 7).penalty, 0);
});

function room(n: number, rounds = 11) {
  const r = createRoom({ name: "R", maxPlayers: n, autoStart: false, rounds });
  for (let i = 0; i < n; i++) join(r, `P${i}`);
  startGame(r);
  return r;
}

test("deal and turn order", () => {
  const r = room(3);
  assert.equal(r.round, 1);
  assert.ok(r.players.every((p) => p.hand.length === 3));
  assert.equal(r.discard.length, 1);
  assert.equal(r.deck.length, DECK_SIZE - 9 - 1);
  const cur = currentId(r)!;
  const other = r.order.find((id) => id !== cur)!;
  assert.throws(() => draw(r, other, "deck"));
  assert.throws(() => discard(r, cur, r.players[0].hand[0])); // must draw first
  draw(r, cur, "deck");
  assert.throws(() => draw(r, cur, "deck")); // can't draw twice
  const p = r.players.find((x) => x.id === cur)!;
  discard(r, cur, p.hand[0]);
  assert.notEqual(currentId(r), cur);
});

test("going out requires a fully combined hand, then everyone plays one last turn", () => {
  const r = room(3, 2);
  const cur = currentId(r)!;
  const p = r.players.find((x) => x.id === cur)!;
  p.hand = [C(0, 8), C(1, 8), C(2, 8)];
  r.deck.unshift(C(3, 13));
  draw(r, cur, "deck");
  assert.throws(() => discard(r, cur, C(0, 8), true, Date.now(), [C(1, 8), C(2, 8), C(3, 13)]));
  assert.throws(() => discard(r, cur, C(3, 13), true), /range/); // sans l'ordre de la main
  discard(r, cur, C(3, 13), true, Date.now(), [C(2, 8), C(0, 8), C(1, 8)]);
  assert.equal(r.outPlayer, cur);
  for (let i = 0; i < 2; i++) {
    const id = currentId(r)!;
    draw(r, id, "deck");
    const h = r.players.find((x) => x.id === id)!.hand;
    discard(r, id, h[h.length - 1]);
  }
  assert.equal(r.phase, "roundEnd");
  assert.equal(p.scores[0], 0);
  advance(r, Number.MAX_SAFE_INTEGER);
  assert.equal(r.round, 2);
  assert.ok(r.players.every((x) => x.hand.length === 4));
});

test("round end: the next round starts at once when every human player asks to skip the wait", () => {
  const r = room(3, 2);
  r.phase = "roundEnd";
  r.phaseEndsAt = Date.now() + 60_000;
  r.skipVotes = [];
  const [a, b, c] = r.order;
  r.players.find((x) => x.id === c)!.bot = true; // un robot ne compte pas
  voteSkip(r, a);
  voteSkip(r, a); // deux fois : compté une fois
  assert.equal(r.phase, "roundEnd");
  assert.deepEqual(viewFor(r, a, false).skipVotes, [a]);
  voteSkip(r, b);
  assert.equal(r.phase, "draw");
  assert.equal(r.round, 2);
  assert.throws(() => voteSkip(r, a), /attente/);
});

test("view hides other hands and gives no hint", () => {
  const r = room(2);
  const cur = currentId(r)!;
  const v = viewFor(r, cur, false);
  assert.equal(v.me?.hand.length, 3);
  assert.ok(v.players.every((p) => p.hand === null));
  draw(r, cur, "discard");
  const v2 = viewFor(r, cur, false);
  assert.ok(!("help" in (v2.me ?? {})));
});

test("14-card hand is solved quickly", () => {
  const hand = Array.from({ length: 14 }, (_, i) => (i * 7) % 110);
  const t = Date.now();
  bestArrangement(hand, 13);
  assert.ok(Date.now() - t < 1500);
});

export type _ = Room;

test("solo mode: the student plays a full game against 2 bots", () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const { room: r, me } = createSolo("Léa Martin", 3, rng);
  assert.equal(r.players.length, 3);
  assert.equal(r.players.filter((p) => p.bot).length, 2);
  assert.equal(r.phase, "draw");
  const phase = (): string => r.phase;
  let now = Date.now();
  for (let guard = 0; guard < 2000 && phase() !== "end"; guard++) {
    now += BOT_DELAY_MS + 100;
    if (phase() === "roundEnd") { r.phaseEndsAt = now; advance(r, now, rng); continue; }
    if (currentId(r) === me.id) {
      // l'élève joue simplement : pioche puis jette sa première carte
      draw(r, me.id, "deck", rng);
      discard(r, me.id, r.players.find((p) => p.id === me.id)!.hand[0], false, now);
    } else assert.ok(advance(r, now, rng), "the bot plays its turn");
  }
  assert.equal(phase(), "end");
  assert.equal(r.round, 3);
  assert.ok(r.players.every((p) => p.scores.length === 3));
  replaySolo(r, me.id, rng);
  assert.equal(phase(), "draw");
  assert.equal(r.round, 1);
});

test("a bot waits before playing", () => {
  const { room: r } = createSolo("Léa Martin", 1);
  while (!r.players.find((p) => p.id === currentId(r))!.bot) r.turnIdx = (r.turnIdx + 1) % r.order.length;
  r.lastActionAt = 1000;
  assert.equal(advance(r, 1000 + BOT_DELAY_MS - 1), false);
  assert.equal(advance(r, 1000 + BOT_DELAY_MS), true);
});

test("going out: the hand must be lined up as side-by-side combinations", () => {
  const W = 3;
  const run = [C(1, 5), C(1, 6), C(1, 7)], set = [C(0, 9), C(2, 9), C(4, 9)];
  assert.ok(isLinedUp([...run, ...set], W));
  assert.ok(isLinedUp([...set, C(1, 7), C(1, 5), C(1, 6)], W)); // ordre libre dans une combinaison
  assert.ok(!isLinedUp([C(1, 5), C(0, 9), C(1, 6), C(2, 9), C(1, 7), C(4, 9)], W)); // mélangées
  assert.ok(isLinedUp([C(1, 5), C(1, 6), C(1, 7), C(1, 8), C(0, 9), C(2, 9), C(4, 9)], W)); // suite de 4
  assert.ok(!isLinedUp([C(1, 5), C(1, 6)], W));
});

test("hand blocks: only combinations the player lined up side by side", () => {
  const W = 3;
  // carte seule, suite 5-6-7 ♠, carte seule, brelan de 10, carte seule
  const hand = [C(1, 9), C(0, 5), C(0, 6), C(0, 7), C(2, 12), C(0, 10), C(1, 10), C(3, 10), C(4, 8)];
  assert.deepEqual(lineBlocks(hand, W), [[1, 4], [5, 8]]);
  // les mêmes cartes, pas côte à côte : rien n'est repéré
  assert.deepEqual(lineBlocks([C(0, 5), C(1, 9), C(0, 6), C(0, 7)], W), []);
  // une suite de 4 reste un seul bloc ; un joker comble un trou
  assert.deepEqual(lineBlocks([C(0, 5), C(0, 6), C(0, 7), C(0, 8)], W), [[0, 4]]);
  assert.deepEqual(lineBlocks([C(0, 5), J(), C(0, 7)], W), [[0, 3]]);
  assert.deepEqual(lineBlocks([C(0, 5), C(1, 6)], W), []);
});

test("kick: the dealer and the turn stay on the right players", () => {
  const r = room(4);
  r.order = r.players.map((p) => p.id); // ordre A, B, C, D
  const [A, B, C, D] = r.order;
  r.dealerIdx = 3; // D donne, B joue
  r.turnIdx = 1;
  r.phase = "draw";
  kick(r, A);
  assert.equal(r.order[r.dealerIdx], D, "D reste le donneur");
  assert.equal(currentId(r), B, "B garde son tour");
  // pendant les derniers tours : retirer le joueur dont c'est le tour fait passer au suivant
  r.outPlayer = D;
  r.lastTurns = [B, C];
  kick(r, B);
  assert.equal(currentId(r), C);
  assert.deepEqual(r.lastTurns, [C]);
  assert.equal(r.phase, "draw");
});
