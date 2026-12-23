import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, back, createRoom, createSolo, currentId, DECK, deckFor, discard, goalFor, HAND, isSafety, join, kick, kindOf, letPass, play, pointsOf, replaySolo, riposte, RIPOSTE_MS, startGame, TURN_MS, viewFor, type Kind, type Room } from "../lib/sillons/logic.ts";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const P = (r: Room, i: number) => r.players.find((p) => p.id === r.order[i])!;
function table(n: number, seed = 1, goal = 1000) {
  const rng = seeded(seed);
  const r = createRoom({ name: "T", maxPlayers: n, autoStart: false, goal });
  for (let i = 0; i < n; i++) join(r, `Joueur ${i}`, rng);
  startGame(r, rng, 0);
  return r;
}
const cur = (r: Room) => r.order.indexOf(currentId(r)!);
/** Met une carte de cette sorte dans la main (échangée avec la pioche) et la renvoie. */
function deal(r: Room, i: number, k: Kind) {
  const p = P(r, i);
  const have = p.hand.find((c) => kindOf(c) === k);
  if (have !== undefined) return have;
  const bye = p.hand.pop()!;
  const at = r.deck.findIndex((c) => kindOf(c) === k);
  if (at >= 0) {
    const c = r.deck[at];
    r.deck[at] = bye;
    p.hand.push(c);
    return c;
  }
  const o = r.players.find((x) => x !== p && x.hand.some((c) => kindOf(c) === k))!;
  const c = o.hand.find((x) => kindOf(x) === k)!;
  o.hand = o.hand.map((x) => (x === c ? bye : x));
  p.hand.push(c);
  return c;
}
/** Retire cette sorte de toutes les mains (pour éviter une riposte). */
function strip(r: Room, k: Kind) {
  for (const p of r.players)
    p.hand = p.hand.map((c) => {
      if (kindOf(c) !== k) return c;
      const at = r.deck.findIndex((x) => kindOf(x) !== k);
      const o = r.deck[at];
      r.deck[at] = c;
      return o;
    });
}
const go = (r: Room, i: number, k: Kind, t?: number) => play(r, r.order[i], deal(r, i, k), t === undefined ? undefined : r.order[t], 0);

test("paquet : 106 cartes, 6 en main, la première pioche est faite", () => {
  assert.equal(DECK.reduce((s, [, n]) => s + n, 0), 106);
  assert.equal(deckFor(4).length, 106);
  assert.equal(deckFor(6).length, 106 - 18 + 7); // 2 troupeaux, 2 boues, 1 de chaque panne
  for (let n = 2; n <= 6; n++) {
    const r = table(n);
    assert.equal(P(r, 0).hand.length, HAND + 1);
    assert.ok(r.players.filter((p) => p.id !== r.order[0]).every((p) => p.hand.length === HAND));
    assert.equal(r.deck.length, deckFor(n).length - HAND * n - 1);
  }
});

test("il faut un chien pour partir, puis on avance ; un seul coup par tour", () => {
  const r = table(2);
  assert.throws(() => go(r, 0, "100"), /arrêté/);
  assert.throws(() => go(r, 0, "can"), /sert à rien/);
  go(r, 0, "dog");
  assert.equal(P(r, 0).stop, null);
  assert.equal(cur(r), 1);
  assert.throws(() => go(r, 0, "50"), /pas ton tour/);
  discard(r, r.order[1], P(r, 1).hand[0], 0);
  go(r, 0, "100");
  assert.equal(P(r, 0).km, 100);
});

test("attaque : seulement un tracteur qui roule ; réparation puis chien", () => {
  const r = table(2);
  strip(r, "solid");
  assert.throws(() => go(r, 0, "tire", 1), /ne peux pas attaquer/);
  assert.throws(() => go(r, 0, "tire", 0), /Choisis un joueur/);
  P(r, 1).stop = null;
  go(r, 0, "tire", 1);
  assert.equal(r.phase, "riposte");
  assert.throws(() => discard(r, r.order[0], P(r, 0).hand[0]), /Attends/);
  assert.equal(advance(r, RIPOSTE_MS - 1), false);
  assert.ok(advance(r, RIPOSTE_MS));
  assert.equal(cur(r), 1);
  assert.throws(() => go(r, 1, "tools"), /sert à rien/);
  go(r, 1, "wheel");
  assert.equal(P(r, 1).stop, "fixed");
  discard(r, r.order[0], P(r, 0).hand[0], 0);
  assert.throws(() => go(r, 1, "25"), /arrêté/);
  go(r, 1, "dog");
  assert.equal(P(r, 1).stop, null);
});

test("boue : même à l'arrêt, 50 au plus, planches pour en sortir", () => {
  const r = table(2);
  strip(r, "convoy");
  go(r, 0, "mud", 1);
  advance(r, RIPOSTE_MS);
  P(r, 1).stop = null;
  assert.throws(() => go(r, 1, "75"), /boueux/);
  go(r, 1, "50");
  discard(r, r.order[0], P(r, 0).hand[0], 0);
  go(r, 1, "planks");
  assert.ok(!P(r, 1).mud);
});

test("atout : on rejoue tout de suite et l'attaque ne marche plus ; le convoi dispense de chien", () => {
  const r = table(2);
  go(r, 0, "convoy");
  assert.equal(cur(r), 0);
  assert.equal(P(r, 0).hand.length, HAND + 1);
  assert.equal(P(r, 0).stop, null);
  go(r, 0, "100");
  assert.throws(() => go(r, 1, "herd", 0), /ne peux pas attaquer/);
  assert.throws(() => go(r, 1, "mud", 0), /ne peux pas attaquer/);
  strip(r, "tank");
  go(r, 1, "fuel", 0);
  advance(r, RIPOSTE_MS);
  go(r, 0, "can");
  assert.equal(P(r, 0).stop, null); // pas besoin de chien
});

test("riposte éclair : l'attaque est annulée, +300, et la cible prend la main", () => {
  const r = table(4);
  P(r, 2).stop = null;
  P(r, 2).km = 200;
  deal(r, 2, "ace");
  go(r, 0, "engine", 2);
  assert.ok(viewFor(r, r.order[2], false).me!.riposte);
  assert.ok(!viewFor(r, r.order[1], false).me!.riposte);
  assert.throws(() => riposte(r, r.order[1]), /Trop tard/);
  riposte(r, r.order[2], 0);
  const p = P(r, 2);
  assert.equal(p.stop, null);
  assert.deepEqual(p.safeties, ["ace"]);
  assert.equal(p.hand.length, HAND + 1); // atout remplacé, puis pioche du tour
  assert.equal(cur(r), 2);
  assert.equal(pointsOf(r, p), 200 + 100 + 300);
  // sans l'atout : refusé
  const b = table(2);
  strip(b, "solid");
  P(b, 1).stop = null;
  go(b, 0, "tire", 1);
  assert.throws(() => riposte(b, b.order[1]), /pas l'atout/);
});

test("arrivée : il faut tomber juste, deux 200 au plus, 400 points de plus", () => {
  const r = table(2, 1, 700);
  const p = P(r, 0);
  Object.assign(p, { stop: null, km: 500, twos: 2 });
  assert.throws(() => go(r, 0, "200"), /Deux cartes/);
  p.km = 650;
  assert.throws(() => go(r, 0, "75"), /juste/);
  go(r, 0, "50");
  assert.equal(r.phase, "end");
  assert.deepEqual(r.winners, [p.id]);
  assert.equal(pointsOf(r, p), 1100);
  assert.equal(viewFor(r, null, false).players.find((x) => x.id === p.id)!.place, 1);
});

test("pioche vide : les cartes jouées sont remélangées ; un atout ne se jette pas", () => {
  const r = table(2);
  r.trash = r.deck;
  r.deck = [];
  discard(r, r.order[0], P(r, 0).hand.find((c) => !["convoy", "tank", "solid", "ace"].includes(kindOf(c)))!, 0);
  assert.equal(P(r, 1).hand.length, HAND + 1);
  assert.equal(r.trash.length, 0);
  const c = deal(r, 1, "tank");
  assert.throws(() => discard(r, r.order[1], c, 0), /ne se jette pas/);
});

test("absent : le jeu joue pour lui, il revient quand il agit", () => {
  const r = table(2);
  const id = currentId(r)!;
  assert.equal(advance(r, TURN_MS - 1), false);
  assert.ok(advance(r, TURN_MS));
  const p = r.players.find((x) => x.id === id)!;
  assert.ok(p.away);
  back(r, id);
  assert.ok(!p.away);
});

test("mains et pioche secrètes, sauf les mains pour le formateur", () => {
  const r = table(3);
  const v = viewFor(r, r.order[0], false);
  assert.ok(v.players.every((p) => p.hand === null));
  assert.equal(typeof v.deck, "number");
  assert.ok(!r.players.some((p) => JSON.stringify(v).includes(p.token)));
  assert.equal(v.me!.hand.length, HAND + 1);
  assert.ok(viewFor(r, null, true).players.every((p) => p.hand!.length >= HAND));
  // un autre joueur ne voit pas ce qui vient d'être pioché
  assert.equal(viewFor(r, r.order[1], false).me!.drawn, null);
});

test("retirer un joueur : un robot le remplace ; robots pour compléter", () => {
  const r = table(2);
  kick(r, r.order[0]);
  assert.ok(P(r, 0).bot);
  const f = createRoom({ name: "T", maxPlayers: 4, autoStart: false, fill: true });
  join(f, "Ana");
  startGame(f);
  assert.equal(f.players.filter((p) => p.bot).length, 3);
  assert.equal(createSolo("Ana TEST", 700).room.goal, 700);
});

test("robots : 300 parties entières de 2 à 6, coups toujours permis, aucune carte perdue", () => {
  const stat = { ends: 0, moves: 0, rip: 0, atk: 0 };
  for (let g = 0; g < 300; g++) {
    const rng = seeded(g + 1), n = 2 + (g % 5);
    const r = createRoom({ name: "B", maxPlayers: n, autoStart: false, goal: goalFor(n) });
    for (let i = 0; i < n; i++) join(r, `Bot ${i}`, rng);
    r.solo = true;
    r.players.forEach((p) => (p.bot = true));
    startGame(r, rng, 0);
    let now = 0, guard = 0;
    while (r.phase !== "end") {
      assert.ok(++guard < 1000, `partie ${g} sans fin`);
      const was = r.phase;
      assert.ok(advance(r, (now += 7000), rng));
      if (was === "play") stat.moves++;
      if (r.phase === "riposte") stat.atk++;
      const held = [...r.deck, ...r.trash, ...r.players.flatMap((p) => p.hand)];
      assert.equal(new Set(held).size, held.length);
      assert.equal(held.length + r.players.reduce((s, p) => s + p.safeties.length, 0), deckFor(n).length);
      assert.ok(r.players.every((p) => p.km <= r.goal && p.twos <= 2 && p.hand.length <= HAND + 1));
    }
    assert.ok(r.finisher);
    stat.ends++;
    stat.rip += r.players.reduce((s, p) => s + p.ripostes, 0);
  }
  assert.ok(stat.rip > 100);
  console.log(`robots : ${stat.ends} arrivées, ${(stat.moves / 300).toFixed(0)} coups, ${(stat.atk / 300).toFixed(1)} attaques et ${(stat.rip / 300).toFixed(2)} riposte par partie`);
});

test("solo : rejouer remet tout à zéro, seulement une fois la course finie", () => {
  const { room: r, me } = createSolo("Ana TEST", 500);
  assert.throws(() => replaySolo(r, me.id), /pas terminée/);
  let now = Date.now();
  for (let i = 0; r.phase !== "end" && i < 5000; i++) {
    if (advance(r, (now += 40_000))) continue;
    // pas de limite de temps : la partie attend l'élève, qui laisse passer les attaques et jette une carte (ou pose un atout)
    if (r.phase === "riposte") { letPass(r, me.id, now); continue; }
    const hand = r.players.find((p) => p.id === me.id)!.hand, c = hand.find((x) => !isSafety(kindOf(x)));
    if (c === undefined) play(r, me.id, hand[0], undefined, now);
    else discard(r, me.id, c, now);
  }
  assert.equal(r.phase, "end");
  replaySolo(r, me.id);
  assert.equal(r.phase, "play");
  assert.ok(r.players.every((p) => p.km === 0 && p.safeties.length === 0 && p.hand.length >= HAND));
});
