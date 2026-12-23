import assert from "node:assert/strict";
import { test } from "node:test";
import { COAST, EDGES, HEX_ADJ, HEXES, PORT_EDGES, VERTS } from "../lib/alpage/board.ts";
import { advance, answerOffer, AWAY_MS, back, BANK_EACH, BARE, bankTrade, buyCard, closeOffer, createRoom, createSolo, currentId, discard, endTurn, houseSpots, join, kick, makeBoard, makeOffer, moveWolf, pathLength, placeCity, placeHouse, placeRoad, playCard, points, produce, rates, roadSpots, roll, startGame, steal, sum, TURN_MS, victims, viewFor, type Room } from "../lib/alpage/logic.ts";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const P = (r: Room, id: string) => r.players.find((p) => p.id === id)!;
function table(n: number, seed = 1, setup = true) {
  const rng = seeded(seed);
  const r = createRoom({ name: "T", maxPlayers: n, autoStart: false, minutes: 0 });
  for (let i = 0; i < n; i++) join(r, `Joueur ${i}`, rng);
  startGame(r, rng, 0);
  while (setup && r.phase.startsWith("setup")) {
    const id = currentId(r)!, p = P(r, id);
    if (r.phase === "setupHouse") placeHouse(r, id, houseSpots(r, p, true)[0], 0);
    else placeRoad(r, id, roadSpots(r, p, p.houses[p.houses.length - 1])[0], 0);
  }
  return r;
}
/** Vide le plateau et donne la main au joueur 0. */
function bare(n = 3) {
  const r = table(n);
  r.players.forEach((p) => Object.assign(p, { houses: [], cities: [], roads: [], res: [0, 0, 0, 0, 0] }));
  r.bank = Array(5).fill(BANK_EACH);
  r.phase = "main";
  r.turn = 5;
  return { r, a: P(r, r.order[0]), b: P(r, r.order[1]), c: P(r, r.order[2]) };
}
/** Cartes en circulation : toujours 19 par ressource. */
const conserved = (r: Room) => r.bank.every((n, i) => n >= 0 && n + r.players.reduce((s, p) => s + p.res[i], 0) === BANK_EACH);
/** Dés truqués. */
const dice = (a: number, b: number) => { const q = [(a - 0.5) / 6, (b - 0.5) / 6]; return () => q.shift() ?? 0; };
/** n bords qui se suivent, sans boucle. */
function chain(n: number) {
  const out: number[] = [], seen = [0];
  const go = (v: number): boolean => {
    if (out.length === n) return true;
    for (const e of VERTS[v].edges) {
      const w = EDGES[e].a === v ? EDGES[e].b : EDGES[e].a;
      if (seen.includes(w)) continue;
      out.push(e); seen.push(w);
      if (go(w)) return true;
      out.pop(); seen.pop();
    }
    return false;
  };
  go(0);
  return { edges: out, verts: seen };
}

test("plateau : 19 terrains, 54 carrefours, 72 bords, 30 sur la rive, 9 pontons séparés", () => {
  assert.deepEqual([HEXES.length, VERTS.length, EDGES.length, COAST.length], [19, 54, 72, 30]);
  assert.equal(new Set(PORT_EDGES.flatMap((e) => [EDGES[e].a, EDGES[e].b])).size, 18);
  // la rive fait bien le tour : deux bords voisins se touchent
  COAST.forEach((e, i) => { const f = EDGES[COAST[(i + 1) % 30]]; assert.ok([f.a, f.b].some((v) => v === EDGES[e].a || v === EDGES[e].b)); });
  for (let s = 0; s < 50; s++) {
    const { tiles } = makeBoard(seeded(s));
    tiles.forEach((t, h) => { assert.equal(t.n === 0, t.t === BARE); if (t.n === 6 || t.n === 8) assert.ok(HEX_ADJ[h].every((k) => tiles[k].n !== 6 && tiles[k].n !== 8)); });
  }
});

test("mise en place en serpent, règle de distance, le second hameau rapporte", () => {
  const r = table(3, 2, false);
  const seq: number[] = [];
  while (r.phase.startsWith("setup")) {
    const id = currentId(r)!, p = P(r, id);
    if (r.phase === "setupHouse") {
      seq.push(r.order.indexOf(id));
      const v = houseSpots(r, p, true)[0];
      placeHouse(r, id, v, 0);
      assert.throws(() => placeHouse(r, id, v, 0), /pas le moment/);
      assert.ok(VERTS[v].adj.every((w) => !houseSpots(r, p, true).includes(w)));
      if (p.houses.length === 2) assert.equal(sum(p.res), VERTS[v].hexes.filter((h) => r.tiles[h].t !== BARE).length);
    } else {
      // le chemin part du hameau qu'on vient de poser
      const spots = roadSpots(r, p, p.houses[p.houses.length - 1]);
      assert.ok(spots.every((e) => [EDGES[e].a, EDGES[e].b].includes(p.houses[p.houses.length - 1])));
      placeRoad(r, id, spots[0], 0);
    }
  }
  assert.deepEqual(seq, [0, 1, 2, 2, 1, 0]);
  assert.equal(r.phase, "roll");
  assert.equal(currentId(r), r.order[0]);
  assert.ok(conserved(r));
});

test("production : 1 par hameau, 2 par village, rien sous le loup ; réserve vide", () => {
  const { r, a, b } = bare();
  const h = r.tiles.findIndex((t) => t.n === 6), t = r.tiles[h].t;
  a.houses = [HEXES[h].verts[0]];
  b.cities = [HEXES[h].verts[2]];
  const only = () => { a.res = [0, 0, 0, 0, 0]; b.res = [0, 0, 0, 0, 0]; r.tiles.forEach((x, k) => { if (k !== h && x.n === 6) x.n = 5; }); };
  only();
  produce(r, 6);
  assert.deepEqual([a.res[t], b.res[t]], [1, 2]);
  assert.deepEqual(r.flows, [{ h, id: a.id, n: 1 }, { h, id: b.id, n: 2 }].sort((x, y) => r.players.findIndex((p) => p.id === x.id) - r.players.findIndex((p) => p.id === y.id)));
  only();
  r.wolf = h;
  produce(r, 6);
  assert.equal(sum(a.res) + sum(b.res), 0);
  r.wolf = r.tiles.findIndex((x) => x.t === BARE);
  r.bank[t] = 2; // il en faudrait 3 pour deux joueurs : personne
  produce(r, 6);
  assert.equal(a.res[t] + b.res[t], 0);
  a.houses = [];
  r.bank[t] = 1; // un seul joueur : il prend le reste
  produce(r, 6);
  assert.equal(b.res[t], 1);
  assert.deepEqual(r.flows, [{ h, id: b.id, n: 1 }]);
});

test("un 7 : la moitié au-dessus de 7 cartes, puis le loup et le vol", () => {
  const { r, a, b, c } = bare();
  r.phase = "roll";
  a.res = [4, 4, 0, 0, 0]; b.res = [3, 3, 3, 0, 0]; c.res = [7, 0, 0, 0, 0];
  r.bank = r.bank.map((n, i) => n - a.res[i] - b.res[i] - c.res[i]);
  roll(r, a.id, dice(3, 4), 0);
  assert.equal(r.phase, "discard");
  assert.deepEqual(r.owe, { [a.id]: 4, [b.id]: 4 });
  assert.throws(() => discard(r, a.id, [3, 0, 0, 0, 0]), /exactement 4/);
  assert.throws(() => discard(r, a.id, [0, 0, 4, 0, 0]), /pas assez/);
  assert.throws(() => discard(r, c.id, [3, 0, 0, 0, 0]), /rien à rendre/);
  discard(r, b.id, [1, 1, 2, 0, 0], 0);
  discard(r, a.id, [2, 2, 0, 0, 0], 0);
  assert.equal(r.phase, "wolf");
  assert.throws(() => moveWolf(r, a.id, r.wolf), /autre terrain/);
  const h = r.wolf === 0 ? 1 : 0;
  b.houses = [HEXES[h].verts[0]]; c.houses = [HEXES[h].verts[2]]; a.houses = [HEXES[h].verts[4]];
  moveWolf(r, a.id, h, () => 0, 0);
  assert.equal(r.phase, "steal");
  assert.deepEqual(new Set(victims(r, h, a.id)), new Set([b.id, c.id]));
  assert.throws(() => steal(r, a.id, a.id), /voler/);
  steal(r, a.id, c.id, () => 0, 0);
  assert.deepEqual([sum(a.res), sum(c.res), r.phase], [5, 6, "main"]);
  assert.ok(conserved(r));
});

test("constructions : coût, connexion, chemin bloqué par un hameau adverse, village", () => {
  const { r, a, b } = bare();
  const { edges, verts } = chain(4);
  a.houses = [verts[0]]; a.roads = [edges[0], edges[1]];
  assert.throws(() => placeHouse(r, a.id, verts[2]), /pas assez/);
  a.res = [5, 5, 5, 5, 5];
  assert.throws(() => placeHouse(r, a.id, verts[1]), /ici/); // trop près
  assert.throws(() => placeHouse(r, a.id, verts[4]), /ici/); // pas relié
  assert.ok(roadSpots(r, a).includes(edges[2]));
  b.houses = [verts[2]];
  assert.ok(!roadSpots(r, a).includes(edges[2])); // on ne traverse pas un hameau adverse
  b.houses = [];
  placeHouse(r, a.id, verts[2], 0);
  assert.deepEqual(a.res, [4, 4, 4, 4, 5]);
  assert.throws(() => placeCity(r, a.id, verts[4]), /tes hameaux/);
  placeCity(r, a.id, verts[2], 0);
  assert.deepEqual([a.res[3], a.res[4], points(r, a, false)], [2, 2, 3]);
});

test("plus long sentier : 5 au moins, égalité au tenant, coupé par un hameau adverse", () => {
  const { r, a, b } = bare();
  const { edges, verts } = chain(12);
  a.res = [9, 9, 9, 9, 9]; b.res = [9, 9, 9, 9, 9];
  a.houses = [verts[0]];
  for (let i = 0; i < 4; i++) placeRoad(r, a.id, edges[i], 0);
  assert.equal(r.longest, null);
  placeRoad(r, a.id, edges[4], 0);
  assert.equal(r.longest, a.id);
  assert.equal(points(r, a, false), 3);
  b.roads = edges.slice(7, 11);
  r.turnIdx = 1;
  placeRoad(r, b.id, edges[11], 0);
  assert.equal(pathLength(r, b), 5);
  assert.equal(r.longest, a.id); // égalité
  b.roads.push(VERTS[verts[3]].edges.find((e) => !a.roads.includes(e))!); // pour arriver au milieu du sentier de a
  placeHouse(r, b.id, verts[3], 0);
  assert.equal(pathLength(r, a), 3);
  assert.equal(r.longest, b.id);
});

test("échanges avec la réserve : 4 contre 1, 3 et 2 avec un ponton", () => {
  const { r, a } = bare();
  a.res = [4, 0, 0, 0, 0];
  assert.throws(() => bankTrade(r, a.id, 0, 0), /impossible/);
  bankTrade(r, a.id, 0, 4, 0);
  assert.deepEqual(a.res, [0, 0, 0, 0, 1]);
  a.houses = [EDGES[r.ports.find((p) => p.kind === -1)!.e].a];
  assert.deepEqual(rates(r, a), [3, 3, 3, 3, 3]);
  a.houses.push(EDGES[r.ports.find((p) => p.kind === 2)!.e].b);
  assert.deepEqual(rates(r, a), [3, 3, 2, 3, 3]);
});

test("échanges entre joueurs : on ne peut pas accepter sans les ressources", () => {
  const { r, a, b, c } = bare();
  a.res = [2, 0, 0, 0, 0]; b.res = [0, 1, 0, 0, 0];
  assert.throws(() => makeOffer(r, a.id, [1, 0, 0, 0, 0], [0, 0, 0, 0, 0]), /impossible/);
  assert.throws(() => makeOffer(r, a.id, [1, 0, 0, 0, 0], [1, 0, 0, 0, 0]), /impossible/);
  assert.throws(() => makeOffer(r, a.id, [-1, 0, 0, 0, 0], [0, 1, 0, 0, 0]), /invalides/);
  makeOffer(r, a.id, [2, 0, 0, 0, 0], [0, 1, 0, 0, 0], 0);
  assert.throws(() => answerOffer(r, c.id, true), /pas assez/);
  assert.throws(() => closeOffer(r, a.id, b.id), /accepté/);
  answerOffer(r, b.id, true);
  closeOffer(r, a.id, b.id, 0);
  assert.deepEqual([a.res, b.res], [[0, 1, 0, 0, 0], [2, 0, 0, 0, 0]]);
  assert.equal(r.offer, null);
});

test("cartes : pas le tour de l'achat, une par tour ; meute, récolte, foire, chemins", () => {
  const { r, a, b, c } = bare();
  a.res = [0, 0, 1, 1, 1];
  r.deck = ["dog"];
  buyCard(r, a.id, 0);
  assert.throws(() => playCard(r, a.id, "dog"), /maintenant/);
  assert.throws(() => buyCard(r, a.id), /plus de cartes/);
  a.cards = (["harvest", "fair", "paths", "dog", "feast"] as const).map((x) => ({ c: x, turn: 1 }));
  playCard(r, a.id, "harvest", [0, 4], 0);
  assert.deepEqual(a.res, [1, 0, 0, 0, 1]);
  assert.throws(() => playCard(r, a.id, "fair", [0]), /déjà joué/);
  r.cardPlayed = false;
  b.res = [3, 0, 0, 0, 0]; c.res = [2, 1, 0, 0, 0];
  playCard(r, a.id, "fair", [0], 0);
  assert.deepEqual([a.res[0], b.res[0], c.res[0]], [6, 0, 0]);
  r.cardPlayed = false;
  a.houses = [0];
  playCard(r, a.id, "paths", [], 0);
  const before = [...a.res];
  placeRoad(r, a.id, roadSpots(r, a)[0], 0);
  placeRoad(r, a.id, roadSpots(r, a)[0], 0);
  assert.deepEqual(a.res, before);
  assert.equal(r.freeRoads, 0);
  r.cardPlayed = false;
  a.dogs = 2;
  r.phase = "roll"; // le chien se joue aussi avant les dés
  playCard(r, a.id, "dog", [], 0);
  assert.equal(r.pack, a.id);
  moveWolf(r, a.id, r.wolf === 9 ? 10 : 9, () => 0, 0);
  if ((r.phase as string) === "steal") steal(r, a.id, victims(r, r.wolf, a.id)[0], () => 0, 0);
  assert.equal(r.phase, "roll");
  assert.throws(() => playCard(r, a.id, "feast"), /toute seule|moment/);
});

test("victoire à l'objectif, pendant son tour, points secrets compris ; rien ne fuit avant", () => {
  const { r, a, b } = bare();
  a.cities = [0, 10, 20, 30]; a.houses = [40]; a.res = [0, 0, 1, 1, 1];
  r.deck = ["feast"];
  const v = viewFor(r, b.id, false);
  assert.ok(v.players.every((p) => p.res === null));
  assert.ok(!JSON.stringify(v).includes(a.token) && !JSON.stringify(v).includes("feast\""));
  assert.equal(v.me!.spots, null);
  assert.equal(r.phase, "main");
  buyCard(r, a.id, 0);
  assert.equal(r.phase, "end");
  assert.deepEqual(r.winners, [a.id]);
  assert.equal(viewFor(r, b.id, false).players.find((p) => p.id === a.id)!.points, 10);
});

test("temps écoulé : on finit le tour de table, le plus de points gagne", () => {
  const { r, a, b, c } = bare();
  b.houses = [0, 20]; a.houses = [40];
  r.deadline = 1000;
  endTurn(r, a.id, 2000);
  assert.equal(r.phase, "roll");
  r.phase = "main"; endTurn(r, b.id, 3000);
  r.phase = "main"; endTurn(r, c.id, 4000);
  assert.equal(r.phase, "end");
  assert.deepEqual([r.winners, r.timeUp], [[b.id], true]);
});

test("joueur absent : le jeu avance, ses tours sont courts, puis il revient", () => {
  const r = table(3, 4, false);
  let now = TURN_MS;
  const first = currentId(r)!;
  assert.equal(advance(r, now - 1), false);
  assert.ok(advance(r, now));
  assert.ok(P(r, first).away);
  assert.ok(advance(r, now)); // le chemin, dans la foulée
  assert.notEqual(currentId(r), first);
  let guard = 0;
  while (r.turn < 6 && guard++ < 200) advance(r, (now += AWAY_MS), seeded(guard));
  assert.ok(r.turn >= 6);
  const id = currentId(r)!;
  back(r, id, now);
  assert.equal(r.actBy, now + TURN_MS);
});

test("retirer un joueur : un robot prend sa place ; plus personne : retour au salon", () => {
  const r = table(3);
  const id = currentId(r)!;
  kick(r, id);
  assert.ok(P(r, id).bot);
  assert.equal(P(r, id).houses.length, 2);
  assert.ok(advance(r, r.lastActionAt + 10_000));
  kick(r, r.order[1]); kick(r, r.order[2]);
  assert.equal(r.phase, "lobby");
});

test("robots : 120 parties entières de 2 à 4, ressources conservées, un gagnant à chaque fois", () => {
  let turns = 0, worst = 0;
  for (let g = 0; g < 120; g++) {
    const rng = seeded(g + 1), n = 2 + (g % 3);
    const r = createRoom({ name: "B", maxPlayers: n, autoStart: false, minutes: 0 });
    for (let i = 0; i < n; i++) join(r, `Bot ${i}`, rng);
    r.solo = true;
    r.players.forEach((p) => (p.bot = true));
    startGame(r, rng, 0);
    let now = 0, guard = 0;
    while (r.phase !== "end") {
      assert.ok(++guard < 20000, `partie ${g} sans fin (tour ${r.turn})`);
      assert.ok(advance(r, (now += 5000), rng));
      assert.ok(conserved(r), `ressources perdues, partie ${g}`);
      // l'animation montre exactement ce que chacun a reçu
      for (const p of r.players) for (let i = 0; i < 5; i++) assert.equal(r.flows!.filter((f) => f.id === p.id && r.tiles[f.h].t === i).reduce((s, f) => s + f.n, 0), r.gains[p.id]?.[i] ?? 0);
    }
    assert.ok(points(r, P(r, r.winners[0]), true) >= 10);
    assert.ok(r.players.every((p) => p.houses.length <= 5 && p.cities.length <= 4 && p.roads.length <= 15));
    turns += r.turn; worst = Math.max(worst, r.turn);
  }
  console.log(`robots : ${(turns / 120).toFixed(0)} tours par partie, au plus ${worst}`);
});

test("solo et salle complétée par des robots", () => {
  const { room, me } = createSolo("Ana TEST", 8, seeded(3));
  assert.deepEqual([room.players.length, room.target, room.players.filter((p) => p.bot).length], [3, 8, 2]);
  assert.ok(!me.bot);
  const r = createRoom({ name: "T", maxPlayers: 4, autoStart: false, fill: true });
  join(r, "Ana"); join(r, "Bob");
  startGame(r);
  assert.equal(r.players.length, 4);
});

test("numéros cachés pendant la mise en place, même pour les robots, puis dévoilés", () => {
  const r = table(3, 5, false);
  for (const admin of [false, true]) assert.ok(viewFor(r, r.order[0], admin).tiles.every((t) => t.n === 0));
  // un robot choisit pareil quels que soient les numéros
  const spots = [1, 2].map((k) => {
    const c = structuredClone(r);
    c.players.forEach((p) => (p.bot = true));
    if (k === 2) c.tiles.forEach((t) => { if (t.n) t.n = 14 - t.n === 7 ? 2 : (t.n % 5) + 2; });
    while (c.phase.startsWith("setup")) advance(c, c.lastActionAt + 5000, seeded(1));
    return c.players.map((p) => [p.houses, p.roads]);
  });
  assert.deepEqual(spots[0], spots[1]);
  const done = table(3, 5);
  assert.deepEqual(viewFor(done, done.order[0], false).tiles, done.tiles);
});
