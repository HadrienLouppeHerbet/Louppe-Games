import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, bid, botBid, botCard, GAME_MS, TURN_MS, createRoom, createSolo, currentId, DECK_SIZE, EXCUSE, forbiddenBid, join, kick, maxCards, play, startGame, viewFor, voteSkip, type Room } from "../lib/tarot/logic.ts";

/** Hasard reproductible. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
function table(n: number, lives = 10, seed = 1) {
  const r = createRoom({ name: "T", maxPlayers: n, autoStart: false, lives });
  const rng = seeded(seed);
  for (let i = 0; i < n; i++) join(r, `Joueur ${i}`, rng);
  startGame(r, rng);
  r.players.forEach((p) => (p.lives = lives));
  r.deadline = null; // sans chrono, sauf dans les tests du temps
  return r;
}
const P = (r: Room, id: string) => r.players.find((p) => p.id === id)!;
/** Fixe la situation : mains dans l'ordre de la table, r.order[0] parle en premier. */
function setup(r: Room, hands: number[][]) {
  r.cards = hands[0].length;
  r.order.forEach((id, i) => (P(r, id).hand = [...hands[i]]));
  r.dealerId = r.order[r.order.length - 1];
  r.turnIdx = 0;
}

test("distribution : 5 cartes, moins si la table est grande, aucune carte en double", () => {
  assert.deepEqual([2, 4, 5, 6, 7].map(maxCards), [5, 5, 4, 3, 3]);
  const r = table(7);
  const all = r.players.flatMap((p) => p.hand);
  assert.equal(all.length, 21);
  assert.equal(new Set(all).size, 21);
  assert.ok(all.every((c) => c >= 0 && c < DECK_SIZE));
});

test("annonces : chacun son tour, le dernier ne peut pas faire le compte", () => {
  const r = table(3);
  const [a, b, c] = r.order;
  assert.throws(() => bid(r, b, 1), /ton tour/);
  assert.throws(() => bid(r, a, 6), /impossible/);
  assert.throws(() => bid(r, a, 1.5), /impossible/);
  bid(r, a, 2);
  assert.equal(forbiddenBid(r), null);
  bid(r, b, 1);
  assert.equal(forbiddenBid(r), 2);
  assert.throws(() => bid(r, c, 2), /interdite/);
  bid(r, c, 3);
  assert.equal(r.phase, "play");
  assert.equal(currentId(r), a);
});

test("annonces déjà au-dessus du nombre de cartes : rien d'interdit", () => {
  const r = table(3);
  const [a, b] = r.order;
  bid(r, a, 5);
  bid(r, b, 5);
  assert.equal(forbiddenBid(r), null);
});

test("la plus forte carte prend, le gagnant entame, l'écart coûte des vies", () => {
  const r = table(2);
  const [a, b] = r.order;
  setup(r, [[3, 20], [10, 15]]);
  bid(r, a, 1);
  bid(r, b, 0);
  assert.throws(() => play(r, a, 10), /pas dans ta main/);
  play(r, a, 3);
  play(r, b, 10);
  assert.equal(r.trickWinner, b);
  assert.equal(advance(r, r.phaseEndsAt! - 1), false);
  assert.ok(advance(r, r.phaseEndsAt!));
  assert.equal(currentId(r), b);
  play(r, b, 15);
  play(r, a, 20);
  advance(r, r.phaseEndsAt!);
  assert.equal(r.phase, "roundEnd");
  assert.equal(P(r, a).lives, 10);
  assert.equal(P(r, b).lives, 9);
});

test("l'Excuse vaut 0 ou 22", () => {
  for (const high of [true, false]) {
    const r = table(2);
    const [a, b] = r.order;
    setup(r, [[21, 5], [EXCUSE, 4]]);
    bid(r, a, 0);
    bid(r, b, 0);
    play(r, a, 21);
    assert.throws(() => play(r, b, EXCUSE), /0 ou 22/);
    play(r, b, EXCUSE, high);
    assert.equal(r.trickWinner, high ? b : a);
  }
});

test("manche à 1 carte : on voit celle des autres, pas la sienne ; l'Excuse se découvre en jouant", () => {
  const r = table(3);
  const [a, b, c] = r.order;
  setup(r, [[7], [EXCUSE], [12]]);
  const v = viewFor(r, b, false);
  assert.deepEqual(v.me!.hand, []);
  assert.equal(v.players.find((p) => p.id === b)!.hand, null);
  assert.deepEqual(v.players.find((p) => p.id === a)!.hand, [7]);
  assert.ok(viewFor(r, null, false).players.every((p) => p.hand === null));
  bid(r, a, 0);
  bid(r, b, 0);
  bid(r, c, 0);
  play(r, a, null);
  play(r, b, null);
  assert.equal(r.trick.length, 1);
  assert.equal(viewFor(r, b, false).me!.excuse, true);
  assert.equal(viewFor(r, a, false).me!.excuse, false);
  play(r, b, null, true);
  play(r, c, null);
  assert.equal(r.trickWinner, b);
});

test("la main des autres reste secrète dans une manche normale", () => {
  const r = table(4);
  const v = viewFor(r, r.order[0], false);
  assert.ok(v.players.every((p) => p.hand === null));
  assert.equal(v.me!.hand.length, 5);
  assert.ok(!JSON.stringify(v).includes(r.players[1].token));
});

test("manches : une carte de moins, puis on repart au maximum ; la donne tourne", () => {
  const r = table(3, 15);
  let now = Date.now();
  const seen: number[] = [];
  const dealers: (string | null)[] = [];
  while (seen.length < 6) {
    if (r.phase === "bid" && seen.length < r.round) {
      seen.push(r.cards);
      dealers.push(r.dealerId);
    }
    r.players.forEach((p) => (p.bot = r.phase === "bid" || r.phase === "play"));
    now += 20_000;
    if (r.phase !== "bid" && r.phase !== "play") r.players.forEach((p) => (p.bot = false));
    advance(r, now);
    r.players.forEach((p) => (p.lives = 15, p.outRound = null));
  }
  assert.deepEqual(seen, [5, 4, 3, 2, 1, 5]);
  assert.equal(new Set(dealers.slice(0, 3)).size, 3);
  assert.equal(dealers[3], dealers[0]);
});

test("dernier en vie : il gagne ; éliminés ensemble : le plus de vies gagne", () => {
  const end = (la: number, lb: number, cards: [number[], number[]], bids: [number, number]) => {
    const r = table(2);
    const [a, b] = r.order;
    setup(r, cards);
    P(r, a).lives = la;
    P(r, b).lives = lb;
    bid(r, a, bids[0]);
    bid(r, b, bids[1]);
    while (r.phase === "play" || r.phase === "trickEnd") {
      if (r.phase === "trickEnd") advance(r, r.phaseEndsAt!);
      else play(r, currentId(r)!, P(r, currentId(r)!).hand[0]);
    }
    assert.equal(r.phase, "end");
    return r.winners.map((w) => r.order.indexOf(w));
  };
  // a fait les 2 plis
  assert.deepEqual(end(5, 1, [[20, 21], [1, 2]], [2, 1]), [0]);
  assert.deepEqual(end(1, 2, [[20, 21], [1, 2]], [1, 2]), [0, 1]); // 0 et 0 : égalité
  assert.deepEqual(end(2, 1, [[20, 21], [1, 2]], [0, 1]), [0, 1]);
  assert.deepEqual(end(1, 1, [[20, 21], [1, 2]], [1, 2]), [0]); // 0 contre -1
});

test("retirer un joueur en cours de manche : on redistribue sans perdre de vie", () => {
  const r = table(4);
  const [a, b] = r.order;
  bid(r, a, 1);
  kick(r, b);
  assert.equal(r.phase, "bid");
  assert.equal(r.round, 1);
  assert.equal(r.order.length, 3);
  assert.ok(r.players.every((p) => p.lives === 10 && p.hand.length === 5 && p.bid === null));
  kick(r, r.order[0]);
  kick(r, r.order[0]);
  assert.equal(r.phase, "lobby");
});

test("passer l'attente : seuls les joueurs encore en vie votent", () => {
  const r = table(3);
  const [a, b, c] = r.order;
  r.phase = "roundEnd";
  P(r, c).lives = 0;
  P(r, c).outRound = 1;
  voteSkip(r, a);
  assert.throws(() => voteSkip(r, c), /pas partie/);
  assert.equal(r.phase, "roundEnd");
  voteSkip(r, b);
  assert.equal(r.phase, "bid");
  assert.deepEqual(r.order, [a, b]);
});

test("robots : 200 parties complètes, coups toujours permis, toujours un gagnant", () => {
  let rounds = 0, lost = 0, seats = 0;
  for (let g = 0; g < 200; g++) {
    const rng = seeded(g + 1);
    const n = 2 + (g % 6);
    const r = createRoom({ name: "B", maxPlayers: n, autoStart: false, lives: 10 });
    for (let i = 0; i < n; i++) join(r, `Bot ${i}`, rng);
    startGame(r, rng);
    r.deadline = null;
    r.players.forEach((p) => (p.lives = 10));
    let now = Date.now(), guard = 0;
    while (r.phase !== "end") {
      assert.ok(++guard < 5000);
      const id = currentId(r);
      if (id && r.phase === "bid") assert.notEqual(botBid(r, id), forbiddenBid(r));
      // robots seulement pendant leur coup (une table de robots seuls s'arrêterait à la fin de la manche)
      r.players.forEach((p) => (p.bot = id !== null));
      now += 20_000;
      const before = r.phase;
      if (before === "trickEnd") r.players.forEach((p) => (p.bot = false));
      advance(r, now, rng);
      if (r.phase === "roundEnd" && before !== "roundEnd") {
        rounds++;
        seats += r.results.length;
        lost += r.results.reduce((x, y) => x + y.lost, 0);
        assert.ok(r.results.some((x) => x.lost > 0));
        assert.equal(r.results.reduce((x, y) => x + y.tricks, 0), r.cards);
      }
    }
    assert.ok(r.winners.length >= 1);
  }
  console.log(`robots : ${(rounds / 200).toFixed(1)} manches par partie, ${(lost / seats).toFixed(2)} vie perdue par manche`);
});

test("solo : la partie s'arrête quand l'élève est éliminé, un robot gagne", () => {
  const { room: r, me } = createSolo("Ana TEST", 3, seeded(4));
  let now = Date.now(), guard = 0;
  while (r.phase !== "end") {
    assert.ok(++guard < 3000);
    now += 20_000;
    if (currentId(r) === me.id) {
      if (r.phase === "bid") bid(r, me.id, forbiddenBid(r) === r.cards ? r.cards - 1 : r.cards, now);
      else play(r, me.id, P(r, me.id).hand[0], false, now);
    } else advance(r, now, seeded(guard));
  }
  assert.ok(r.winners.length > 0);
  if (me.outRound !== null) assert.ok(!r.winners.includes(me.id));
});

test("chrono : 10 minutes au plus, et toutes les tables arrivent à la manche à 1 carte", () => {
  for (let n = 2; n <= 7; n++) {
    const r = table(n, 100, n);
    const t0 = r.lastActionAt!;
    r.deadline = t0 + GAME_MS;
    let now = t0, blind = false;
    while (r.phase !== "end") {
      blind ||= r.cards === 1;
      const id = currentId(r);
      if (id) {
        now += 6000;
        if (r.phase === "bid") bid(r, id, botBid(r, id), now);
        else { const c = botCard(r, id); play(r, id, c.card, c.high, now); }
      } else {
        now = Math.max(now, r.phaseEndsAt!);
        advance(r, now);
      }
    }
    assert.ok(blind, `${n} joueurs`);
    assert.ok(r.timeUp && now - t0 <= GAME_MS, `${n} joueurs`);
    const top = Math.max(...r.players.map((p) => p.lives));
    assert.deepEqual(new Set(r.winners), new Set(r.players.filter((p) => p.lives === top).map((p) => p.id)));
  }
});

test("chrono : 10 minutes passées en pleine manche, la partie s'arrête", () => {
  const r = table(3);
  r.deadline = r.lastActionAt! + 5000;
  assert.equal(advance(r, r.deadline - 1), false);
  assert.ok(advance(r, r.deadline));
  assert.equal(r.phase, "end");
  assert.equal(r.winners.length, 3);
});

test("joueur absent : le jeu joue pour lui après 20 secondes, sans annonce interdite", () => {
  const r = table(4);
  let now = r.lastActionAt!;
  assert.equal(advance(r, now + TURN_MS - 1), false);
  for (let i = 0; i < 4; i++) assert.ok(advance(r, (now += TURN_MS)));
  assert.equal(r.phase, "play");
  assert.ok(r.order.every((id) => P(r, id).bid !== null));
  assert.ok(advance(r, (now += TURN_MS)));
  assert.equal(r.trick.length, 1);
});
