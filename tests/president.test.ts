import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, back, botPlay, createRoom, createSolo, currentId, give, join, kick, options, pass, play, startGame, STUCK_MS, titleOf, TURN_MS, valueOf, viewFor, type Room } from "../lib/president/logic.ts";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const P = (r: Room, id: string) => r.players.find((p) => p.id === id)!;
function table(n: number, rounds = 3, seed = 1) {
  const rng = seeded(seed);
  const r = createRoom({ name: "T", maxPlayers: n, autoStart: false, rounds });
  for (let i = 0; i < n; i++) join(r, `Joueur ${i}`, rng);
  startGame(r, rng, 0);
  return r;
}
/** Mains choisies : valeurs 0 (le 3) à 12 (le 2) ; le premier joueur commence. */
function hands(...h: number[][]) {
  const r = table(h.length);
  const used = Array(13).fill(0);
  h.forEach((vs, i) => (P(r, r.order[i]).hand = vs.map((v) => v * 4 + used[v]++).sort((a, b) => a - b)));
  r.turnIdx = 0;
  const put = (i: number, v: number, n = 1) => play(r, r.order[i], P(r, r.order[i]).hand.filter((c) => valueOf(c) === v).slice(0, n), 0);
  return { r, put, no: (i: number) => pass(r, r.order[i], 0), cur: () => r.order.indexOf(currentId(r)!) };
}

test("donne : 52 cartes, au plus une d'écart, le 3 de trèfle commence", () => {
  for (let n = 3; n <= 7; n++) {
    const r = table(n);
    const all = r.players.flatMap((p) => p.hand);
    assert.equal(new Set(all).size, 52);
    const k = r.players.map((p) => p.hand.length);
    assert.ok(Math.max(...k) - Math.min(...k) <= 1);
    assert.ok(P(r, currentId(r)!).hand.includes(0));
  }
});

test("même nombre de cartes, force égale ou supérieure ; passer, c'est attendre le tas suivant", () => {
  const { r, put, no, cur } = hands([0, 5, 5, 9], [4, 5, 6, 6], [3, 7, 7, 10]);
  assert.throws(() => no(0), /Tu commences/);
  assert.throws(() => put(1, 4), /pas ton tour/);
  put(0, 5);
  assert.throws(() => put(1, 4), /aussi forte/);
  assert.throws(() => put(1, 6, 2), /même nombre/);
  put(1, 6);
  assert.throws(() => play(r, r.order[2], [P(r, r.order[2]).hand[1], P(r, r.order[2]).hand[3]], 0), /même valeur/);
  no(2);
  put(0, 9);
  assert.equal(cur(), 1); // le joueur 2 a passé, on ne lui redemande pas
  no(1);
  assert.equal(r.phase, "trickEnd");
  advance(r, 5000);
  assert.equal(cur(), 0);
  assert.equal(r.pile.length, 0);
});

test("le 2 ferme le tas tout de suite", () => {
  const { r, put, cur } = hands([12, 3, 4], [12, 5, 6], [7, 8, 9]);
  put(0, 12);
  assert.equal(r.phase, "trickEnd");
  advance(r, 5000);
  assert.equal(cur(), 0);
});

test("révolution : quatre cartes identiques, l'ordre s'inverse, puis se remet", () => {
  const { r, put, no, cur } = hands([5, 5, 5, 5, 2, 0], [3, 3, 3, 3, 8, 12], [6, 7, 9, 10]);
  put(0, 5, 4);
  assert.ok(r.revolution);
  assert.equal(r.phase, "trickEnd"); // carré magique : le tas est fermé
  advance(r, 5000);
  assert.equal(cur(), 0);
  put(0, 2);
  assert.deepEqual(options(r, P(r, r.order[1]).hand), []); // en révolution, il faudrait un 5 ou moins
  no(1); no(2);
  advance(r, 10_000);
  put(0, 0); // il a fini : le suivant commence
  advance(r, 15_000);
  assert.equal(cur(), 1);
  put(1, 3, 4);
  assert.ok(!r.revolution);
  // pendant une révolution, c'est le 3 qui ferme
  const b = hands([5, 5, 5, 5, 0, 8], [3, 4, 12], [6, 7, 9]);
  b.put(0, 5, 4);
  advance(b.r, 5000);
  b.put(0, 0);
  assert.equal(b.r.phase, "trickEnd");
});

test("« Ta gueule » : même valeur que le joueur d'avant, le suivant saute son tour", () => {
  const { r, put, no, cur } = hands([5, 9, 9], [5, 6, 10], [7, 8, 11], [6, 9, 12]);
  put(0, 5);
  put(1, 5);
  assert.equal(r.skipped, r.order[2]);
  assert.equal(cur(), 3);
  assert.deepEqual(r.passed, []); // sauté, pas « passé »
  put(3, 6);
  assert.equal(r.skipped, null);
  no(0); no(1);
  assert.equal(cur(), 2); // il rejoue dans le même tas
  // à trois : le 3e est sauté, puis il peut jouer
  const b = hands([5, 9, 9], [5, 6, 10], [7, 8, 11]);
  b.put(0, 5); b.put(1, 5); // saute le 3e
  assert.equal(b.cur(), 0);
  b.put(0, 9); b.no(1); b.no(2);
  const c = hands([5, 9], [5, 10], [4, 8]);
  c.r.passed = [c.r.order[2]];
  c.put(0, 5); c.put(1, 5);
  // le 3e a passé, le 1er est le seul à pouvoir répondre : il n'est pas sauté
  assert.equal(c.r.phase, "play");
  assert.equal(c.cur(), 0);
  assert.equal(c.r.skipped, null);
  c.no(0);
  assert.equal(c.r.phase, "trickEnd");
  assert.equal(c.r.trickWinner, c.r.order[1]);
});

test("finir sur la carte la plus forte : trou du cul, le premier fautif reste dernier", () => {
  const { r, put, no, cur } = hands([12], [12, 3], [4, 6], [5, 7]);
  put(0, 12);
  assert.deepEqual([r.ranks, r.burned], [[], [r.order[0]]]);
  advance(r, 5000);
  assert.equal(cur(), 1);
  put(1, 3); no(2); no(3); advance(r, 10_000);
  put(1, 12); advance(r, 15_000); // deuxième fautif
  put(2, 4); put(3, 5); put(2, 6);
  assert.equal(r.phase, "roundEnd");
  assert.deepEqual(r.ranks, [2, 3, 1, 0].map((i) => r.order[i]));
  assert.deepEqual(r.order.map((id) => P(r, id).title), ["last", "viceLast", "president", "vice"]);
  assert.deepEqual(r.order.map((id) => P(r, id).points), [0, 1, 3, 2]);
  // en révolution : le 3 est interdit pour finir, le 2 est permis
  for (const [v, bad] of [[0, true], [12, false]] as const) {
    const b = hands([v], [5, 6], [7, 8]);
    b.r.revolution = true;
    b.put(0, v);
    assert.equal(b.r.burned!.length, bad ? 1 : 0);
    assert.equal(b.r.ranks.length, bad ? 0 : 1);
  }
  // un robot pose son 2 avant sa dernière carte
  const d = hands([5, 12], [6, 7], [8, 9]);
  assert.deepEqual(botPlay(d.r, d.r.order[0])!.map(valueOf), [12]);
});

test("carré magique : 2 paires ou 4 cartes une par une ferment le tas, sans révolution", () => {
  const a = hands([5, 5, 9], [5, 5, 10], [7, 7, 11]);
  a.put(0, 5, 2);
  a.put(1, 5, 2);
  assert.equal(a.r.phase, "trickEnd");
  assert.ok(viewFor(a.r, null, false).magic);
  assert.ok(!a.r.revolution);
  assert.equal(a.r.skipped, null);
  advance(a.r, 5000);
  assert.equal(a.cur(), 1);
  const b = hands([5, 5, 9], [4, 7, 10], [5, 5, 11]);
  b.put(0, 5); b.no(1); b.put(2, 5); // seul le 1er peut répondre : c'est à lui
  assert.equal(b.cur(), 0);
  b.put(0, 5); // la main revient au 3e, qui complète le carré
  assert.equal(b.cur(), 2);
  b.put(2, 5);
  assert.equal(b.r.phase, "trickEnd");
  assert.ok(viewFor(b.r, null, false).magic);
  const c = hands([5, 9], [5, 10], [4, 4], [5, 11], [5, 12]);
  c.put(0, 5); c.put(1, 5); c.put(3, 5); // saute 2, puis 4
  assert.equal(c.r.phase, "play");
  assert.equal(c.cur(), 0);
  // une carte qui ferme le tas efface l'annonce précédente
  const d = hands([5, 9, 9], [5, 6, 10], [7, 8, 11], [12, 9, 9]);
  d.put(0, 5); d.put(1, 5);
  assert.ok(d.r.skipped);
  d.put(3, 12);
  assert.equal(d.r.skipped, null);
});

test("fin de manche : titres, points, le suivant reprend la main si le gagnant du tas a fini", () => {
  const { r, put, no, cur } = hands([8], [3, 9], [4, 5, 6], [2, 7, 7]);
  put(0, 8);
  assert.deepEqual(r.ranks, [r.order[0]]);
  no(1); no(2); no(3);
  assert.equal(r.phase, "trickEnd");
  advance(r, 5000);
  assert.equal(cur(), 1);
  put(1, 3); put(2, 4); put(3, 7); put(1, 9);
  no(2); no(3);
  advance(r, 10_000);
  put(2, 5); put(3, 7); no(2);
  advance(r, 15_000);
  put(3, 2);
  assert.equal(r.phase, "roundEnd");
  assert.deepEqual(r.ranks, [0, 1, 3, 2].map((i) => r.order[i]));
  assert.deepEqual(r.order.map((id) => P(r, id).points), [3, 2, 0, 1]);
  assert.deepEqual(r.order.map((id) => P(r, id).title), ["president", "vice", "last", "viceLast"]);
  assert.deepEqual([0, 1, 2].map((i) => titleOf(i, 3)), ["president", "neutral", "last"]);
});

test("échanges : le dernier donne ses 2 meilleures, le président rend 2 cartes au choix, le dernier commence", () => {
  const { r, put, no } = hands([8], [3, 9], [4, 5, 6], [2, 7, 7]);
  const [pres, vice, last, viceLast] = r.order;
  put(0, 8); no(1); no(2); no(3); advance(r, 5000);
  put(1, 3); put(2, 4); put(3, 7); put(1, 9); no(2); no(3); advance(r, 10_000);
  put(2, 5); put(3, 7); no(2); advance(r, 15_000); put(3, 2);
  advance(r, 60_000, seeded(9));
  assert.equal(r.phase, "swap");
  assert.deepEqual(r.owe, { [pres]: 2, [vice]: 1 });
  const got = viewFor(r, pres, false).me!.got!;
  assert.equal(got.from, last);
  assert.ok(got.cards.every((c) => P(r, last).hand.every((x) => x <= c))); // vraiment les meilleures
  assert.equal(viewFor(r, vice, false).me!.got!.from, viceLast);
  assert.ok(!JSON.stringify(viewFor(r, vice, false)).includes(JSON.stringify(got.cards))); // secret
  assert.throws(() => give(r, last, [1, 2]), /pas de carte à donner/);
  assert.throws(() => give(r, pres, [P(r, pres).hand[0]]), /exactement 2/);
  assert.throws(() => give(r, pres, [P(r, pres).hand[0], P(r, pres).hand[0]]), /exactement 2/);
  give(r, pres, P(r, pres).hand.slice(0, 2), 60_000);
  assert.equal(r.phase, "swap");
  give(r, vice, [P(r, vice).hand[0]], 60_000);
  assert.equal(r.phase, "play");
  assert.equal(currentId(r), last);
  assert.deepEqual(r.players.map((p) => p.hand.length), [13, 13, 13, 13]);
  assert.equal(new Set(r.players.flatMap((p) => p.hand)).size, 52);
});

test("temps : bloqué, on passe vite sans être absent ; absent, le jeu joue ; il revient", () => {
  const { r, put } = hands([9, 9, 1], [2, 3, 4], [5, 6, 10]);
  put(0, 9);
  assert.ok(viewFor(r, r.order[1], false).me!.stuck);
  assert.equal(advance(r, STUCK_MS - 1), false);
  assert.ok(advance(r, STUCK_MS));
  assert.ok(!P(r, r.order[1]).away);
  assert.equal(currentId(r), r.order[2]);
  assert.ok(advance(r, STUCK_MS + TURN_MS));
  assert.ok(P(r, r.order[2]).away);
  back(r, r.order[2]);
  assert.ok(!P(r, r.order[2]).away);
});

test("les mains restent secrètes, sauf pour le formateur", () => {
  const r = table(4);
  const v = viewFor(r, r.order[0], false);
  assert.ok(v.players.every((p) => p.hand === null));
  assert.ok(!r.players.some((p) => JSON.stringify(v).includes(p.token)));
  assert.ok(viewFor(r, null, true).players.every((p) => p.hand!.length === 13));
});

test("retirer un joueur : un robot le remplace ; robots pour compléter la table", () => {
  const r = table(3);
  kick(r, r.order[0]);
  assert.ok(P(r, r.order[0]).bot);
  kick(r, r.order[1]); kick(r, r.order[2]);
  assert.equal(r.phase, "lobby");
  const f = createRoom({ name: "T", maxPlayers: 5, autoStart: false, fill: true });
  assert.throws(() => startGame(f), /au moins 3/);
  join(f, "Ana");
  startGame(f);
  assert.deepEqual([f.players.length, f.players.filter((p) => p.bot).length], [5, 4]);
});

test("robots : 200 parties entières de 3 à 7, coups toujours permis, toujours un gagnant", () => {
  let plays = 0, rounds = 0, revs = 0;
  for (let g = 0; g < 200; g++) {
    const rng = seeded(g + 1), n = 3 + (g % 5);
    const r = createRoom({ name: "B", maxPlayers: n, autoStart: false, rounds: 3 });
    for (let i = 0; i < n; i++) join(r, `Bot ${i}`, rng);
    r.solo = true;
    r.players.forEach((p) => (p.bot = true));
    startGame(r, rng, 0);
    let now = 0, guard = 0;
    while (r.phase !== "end") {
      assert.ok(++guard < 5000, `partie ${g} sans fin`);
      const rev = r.revolution, ph = r.phase;
      assert.ok(advance(r, (now += 13_000), rng));
      if (ph === "play") plays++;
      if (!rev && r.revolution) revs++;
      const held = r.players.flatMap((p) => p.hand);
      assert.equal(new Set(held).size, held.length);
    }
    rounds += r.round;
    assert.equal(r.players.reduce((s, p) => s + p.points, 0), (3 * n * (n - 1)) / 2);
    assert.ok(r.winners.length >= 1);
  }
  console.log(`robots : ${(plays / rounds).toFixed(0)} coups par manche, ${(revs / rounds).toFixed(2)} révolution par manche`);
});

test("solo : l'élève contre 3 robots", () => {
  const { room, me } = createSolo("Ana TEST", 3, seeded(2));
  assert.deepEqual([room.players.length, room.rounds, me.bot], [4, 3, undefined]);
});
