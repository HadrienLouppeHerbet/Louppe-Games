import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, botPlan, createRoom, createSolo, doStep, findTarget, join, program, replaySolo, reveal, startGame, startWithBots, summarize, BOT_MS, viewFor, type Card, type Room } from "../lib/train/logic.ts";

function room(n: number, ext: { reflex?: boolean; horse?: boolean } = {}) {
  const r = createRoom({ name: "T", maxPlayers: n, autoStart: false, ...ext });
  for (let i = 0; i < n; i++) join(r, `P${i}`);
  startGame(r, () => 0.5);
  return r;
}
const P = (r: Room, i: number) => r.players.find((p) => p.id === r.order[i])!;
const zone = (r: Room, c: number, f: number) => r.zones[`${c}-${f}`].map((id) => r.players.find((p) => p.id === id)!.name);
/** Chaque joueur révèle sa carte à son tour. */
function revealAll(r: Room) {
  while (r.phase === "resolving" && r.stepIndex < r.steps.length) reveal(r, r.steps[r.stepIndex].playerId, 0);
}
/** Programme tout le monde puis résout toute la manche. */
function playRound(r: Room, plans: Card[][]) {
  r.order.forEach((id, i) => {
    const p = r.players.find((x) => x.id === id)!;
    if (p.status !== "eliminated") program(r, id, plans[i] ?? ["turn", "floor", "move"], 0);
  });
  revealAll(r);
  advance(r, Number.MAX_SAFE_INTEGER);
}

test("setup: N+1 cars plus loco, players from car N to 1, first half facing forward", () => {
  const r = room(4);
  assert.equal(r.cars.length, 6);
  assert.deepEqual([0, 1, 2, 3].map((i) => P(r, i).car), [4, 3, 2, 1]);
  assert.deepEqual([0, 1, 2, 3].map((i) => P(r, i).dir), [-1, -1, 1, 1]);
});

test("programming requires 3 distinct valid cards", () => {
  const r = room(3);
  assert.throws(() => program(r, P(r, 0).id, ["move", "move", "turn"]));
  assert.throws(() => program(r, P(r, 0).id, ["move", "turn"]));
  assert.throws(() => program(r, P(r, 0).id, ["move", "turn", "horse"])); // extension off
  program(r, P(r, 0).id, ["move", "turn", "shoot"]);
  assert.equal(r.phase, "planning");
});

test("moving off the front of the train ejects and eliminates", () => {
  const r = room(3);
  const a = P(r, 2); // car 1, facing backward (3 players: 2 forward, 1 backward)
  a.dir = -1;
  r.phase = "resolving";
  r.steps = [{ playerId: a.id, pass: 0 }];
  r.stepIndex = 0;
  a.plan = ["move", "turn", "floor"];
  doStep(r); // → loco
  assert.equal(a.car, 0);
  r.steps.push({ playerId: a.id, pass: 0 });
  doStep(r); // → off the front
  assert.equal(a.status, "eliminated");
});

test("floor change: facing forward → placed at the back of the list", () => {
  const r = room(3);
  const a = P(r, 0); // car 3 forward
  const b = P(r, 1); // car 2 forward
  // put b on roof of car 3 first
  r.zones["2-0"] = [];
  b.car = 3; b.floor = 1; r.zones["3-1"] = [b.id];
  a.plan = ["floor", "turn", "move"];
  r.steps = [{ playerId: a.id, pass: 0 }]; r.stepIndex = 0; r.phase = "resolving";
  doStep(r);
  assert.deepEqual(zone(r, 3, 1), [b.name, a.name]);
});

test("floor change keeps the on-screen place in the car (left stays left)", () => {
  const r = room(3);
  const a = P(r, 0);
  const b = P(r, 1);
  r.zones["2-0"] = [];
  b.car = 3; b.floor = 0; r.zones["3-0"] = [a.id, b.id];
  a.slot = 0; b.slot = 1; // A à gauche de B
  a.plan = ["floor", "turn", "move"];
  r.steps = [{ playerId: a.id, pass: 0 }]; r.stepIndex = 0; r.phase = "resolving";
  doStep(r);
  assert.equal(a.floor, 1);
  assert.ok((a.slot ?? 0) < (b.slot ?? 0));
});

test("shot passes over stunned bandits, pushes target one car and stuns it", () => {
  const r = room(4);
  // A car4 forward, B car3 forward, C car2 backward, D car1 backward
  const [a, b, c] = [P(r, 0), P(r, 1), P(r, 2)];
  b.stunned = true;
  const t = findTarget(r, a);
  assert.equal(t?.id, c.id); // skips stunned B
  a.plan = ["shoot", "turn", "move"];
  r.steps = [{ playerId: a.id, pass: 0 }]; r.stepIndex = 0; r.phase = "resolving";
  doStep(r);
  assert.equal(c.car, 1);
  assert.equal(c.stunned, true);
});

test("shot in the same car and stunned recovery", () => {
  const r = room(3);
  const [a, b] = [P(r, 0), P(r, 1)];
  // b in same car, in front of a
  r.zones[`${b.car}-0`] = [];
  b.car = a.car; r.zones[`${a.car}-0`] = [b.id, a.id];
  a.plan = ["shoot", "turn", "move"];
  b.plan = ["move", "turn", "floor"];
  r.phase = "resolving";
  r.steps = [{ playerId: a.id, pass: 0 }, { playerId: b.id, pass: 0 }]; r.stepIndex = 0;
  doStep(r);
  assert.equal(b.stunned, true);
  const carAfterHit = b.car;
  doStep(r); // b's move is lost to stand up
  assert.equal(b.stunned, false);
  assert.equal(b.car, carAfterHit);
});

test("a bandit who is hit remembers which way the shot pushed them, until they get up", () => {
  const r = room(4, { reflex: true });
  const [a, b, c, d] = [P(r, 0), P(r, 1), P(r, 2), P(r, 3)];
  // A (wagon 4) regarde vers la locomotive : B est poussé à gauche ; D (wagon 1) regarde vers l'arrière : C est poussé à droite
  a.plan = ["shoot", "turn", "move"]; d.plan = ["shoot", "turn", "move"]; b.plan = ["move", "turn", "floor"]; c.plan = ["turn", "reflex", "move"];
  r.phase = "resolving"; r.stepIndex = 0;
  r.steps = [{ playerId: a.id, pass: 0 }, { playerId: d.id, pass: 0 }, { playerId: b.id, pass: 0 }, { playerId: c.id, pass: 0 }, { playerId: c.id, pass: 1 }];
  const seen = (id: string) => viewFor(r, null, false).players.find((p) => p.id === id)!;
  doStep(r);
  assert.deepEqual([b.stunned, seen(b.id).hit], [true, -1]);
  assert.match(r.log.at(-1)!.text, new RegExp(`tombe au wagon ${b.car}`));
  doStep(r);
  assert.deepEqual([c.stunned, seen(c.id).hit], [true, 1]);
  doStep(r);
  assert.deepEqual([b.stunned, seen(b.id).hit], [false, null]);
  doStep(r); doStep(r); // C se relève, puis se jette au sol tout seul : aucun tireur
  assert.deepEqual([c.stunned, seen(c.id).hit], [true, null]);
});

test("no target: nothing happens", () => {
  const r = room(3);
  const a = P(r, 0);
  a.dir = 1; // car 3 facing backward: car 4 is empty
  assert.equal(findTarget(r, a), null);
});

test("reflex: standing → lies down ; stunned → stands and shoots", () => {
  const r = room(3, { reflex: true });
  const [a, b] = [P(r, 0), P(r, 1)];
  a.plan = ["reflex", "turn", "move"];
  r.phase = "resolving";
  r.steps = [{ playerId: a.id, pass: 0 }]; r.stepIndex = 0;
  doStep(r);
  assert.equal(a.stunned, true);
  r.steps.push({ playerId: a.id, pass: 0 });
  doStep(r);
  assert.equal(a.stunned, false);
  assert.equal(b.stunned, true); // a (car 3, forward) shot b (car 2)
});

test("horse brings an ejected bandit back if it is their next card", () => {
  const r = room(3, { horse: true });
  const [a, b, c] = [P(r, 0), P(r, 1), P(r, 2)];
  // b on the loco, c out of the way: a's shot pushes b off the front
  r.zones[`${b.car}-0`] = []; b.car = 0; r.zones["0-0"] = [b.id];
  r.zones[`${c.car}-0`] = []; c.status = "eliminated";
  a.plan = ["shoot", "turn", "move"];
  b.plan = ["horse", "turn", "move"];
  r.phase = "resolving";
  r.steps = [{ playerId: a.id, pass: 0 }, { playerId: b.id, pass: 0 }]; r.stepIndex = 0;
  doStep(r);
  assert.equal(b.status, "ejected");
  doStep(r);
  assert.equal(b.status, "active");
  assert.equal(b.car, 0);
});

/** Termine la manche sans aucune action. */
function endRoundNow(r: Room) {
  r.phase = "resolving"; r.steps = []; r.stepIndex = 0; r.nextAt = 0;
  advance(r, 1);
}

test("end of round detaches the tail, eliminates its occupants, gives loot", () => {
  const r = room(3);
  const c = P(r, 2);
  r.zones["1-0"] = []; c.car = 4; r.zones["4-0"] = [c.id];
  const tailLoot = r.cars[4];
  endRoundNow(r);
  assert.equal(c.status, "eliminated");
  assert.equal(r.cars.length, 4);
  // the leftmost survivor gets it: P1 (car 2) is closer to the locomotive than P0 (car 3)
  assert.deepEqual(P(r, 1).loot, [tailLoot]);
  assert.deepEqual(P(r, 0).loot, []);
  assert.equal(r.phase, "roundEnd");
  assert.equal(r.order[r.firstIdx], P(r, 1).id); // first player rotates
});

test("a single bandit left wins", () => {
  const r = room(3);
  P(r, 1).status = "eliminated";
  r.zones[`${P(r, 1).car}-0`] = [];
  const c = P(r, 2);
  r.zones[`${c.car}-0`] = []; c.car = 4; r.zones["4-0"] = [c.id];
  endRoundNow(r);
  assert.equal(r.phase, "end");
  assert.deepEqual(r.winners, [P(r, 0).id]);
});

test("full rounds run until the locomotive is alone", () => {
  const r = room(3);
  for (let i = 0; i < 10 && r.phase !== "end"; i++) {
    playRound(r, [["turn", "floor", "shoot"], ["floor", "turn", "shoot"], ["shoot", "turn", "floor"]]);
    if (r.phase === "roundEnd") advance(r, Number.MAX_SAFE_INTEGER);
  }
  assert.equal(r.phase, "end");
});

test("with both bonus cards, players program 4 cards", () => {
  const r = room(3, { reflex: true, horse: true });
  assert.throws(() => program(r, P(r, 0).id, ["move", "turn", "shoot"]));
  program(r, P(r, 0).id, ["move", "turn", "shoot", "horse"]);
  program(r, P(r, 1).id, ["reflex", "turn", "shoot", "floor"]);
  program(r, P(r, 2).id, ["floor", "turn", "move", "shoot"]);
  assert.equal(r.phase, "resolving");
  assert.equal(r.steps.length, 12);
});

test("cards are only revealed by the player whose turn it is", () => {
  const r = room(3);
  r.order.forEach((id) => program(r, id, ["turn", "floor", "move"], 0));
  assert.equal(r.phase, "resolving");
  advance(r, Number.MAX_SAFE_INTEGER); // time alone reveals nothing
  assert.equal(r.stepIndex, 0);
  const first = r.steps[0].playerId;
  const other = r.order.find((id) => id !== first)!;
  assert.throws(() => reveal(r, other, 0));
  reveal(r, first, 0);
  assert.equal(r.stepIndex, 1);
  reveal(r, null, 0); // the teacher can reveal for a player
  assert.equal(r.stepIndex, 2);
  revealAll(r);
  assert.equal(r.phase, "resolving"); // last animation still playing
  advance(r, Number.MAX_SAFE_INTEGER);
  assert.notEqual(r.phase, "resolving");
});

test("level defaults to 2nd", () => {
  assert.equal(createRoom({ name: "A", maxPlayers: 3 }).level, "2nd");
  assert.equal(createRoom({ name: "A", maxPlayers: 3, level: "4e" }).level, "4e");
});

test("level 4e: the right verb is needed to reveal", () => {
  const r = createRoom({ name: "T", maxPlayers: 3, autoStart: false, level: "4e" });
  for (let i = 0; i < 3; i++) join(r, `P${i}`);
  startGame(r, () => 0.5);
  r.order.forEach((id) => program(r, id, ["turn", "floor", "move"], 0));
  const first = r.steps[0].playerId;
  assert.throws(() => reveal(r, first, 0, "shoot"));
  assert.equal(r.stepIndex, 0);
  reveal(r, first, 0, "turn");
  assert.equal(r.stepIndex, 1);
  assert.equal(r.lastPhrase?.text, "I turn around.");
  reveal(r, null, 0); // the teacher can skip the sentence
  assert.equal(r.stepIndex, 2);
});

test("20 players: 21 cars plus loco, each with a different character", () => {
  const r = room(20);
  assert.equal(r.cars.length, 22);
  assert.equal(new Set(r.players.map((p) => p.avatar)).size, 20);
});

test("car values stay secret for students until the car is detached", () => {
  const r = createRoom({ name: "T", maxPlayers: 3, autoStart: false });
  for (let i = 0; i < 3; i++) join(r, `P${i}`);
  startGame(r, () => 0.5);
  const v = viewFor(r, r.order[0], false);
  assert.ok(v.cars.slice(1).every((c) => c === null));
  assert.ok(viewFor(r, null, true).cars.slice(1).every((c) => typeof c === "number"));
  assert.equal(v.detached, null);
});

test("test game: one real player, the rest are bots that play alone", () => {
  const r = createRoom({ name: "T", maxPlayers: 6, autoStart: false, level: "4e", reflex: true, horse: true });
  assert.throws(() => startWithBots(r));
  const me = join(r, "Hadrien");
  startWithBots(r);
  assert.equal(r.players.length, 6);
  assert.equal(r.players.filter((p) => p.bot).length, 5);
  assert.equal(r.phase, "planning");
  let t = 1_000;
  advance(r, t);
  assert.ok(r.players.filter((p) => p.bot).every((p) => p.plan?.length === 4));
  assert.equal(r.phase, "planning"); // waits for the real player
  program(r, me.id, ["move", "floor", "turn", "shoot"], t);
  assert.equal(r.phase, "resolving");
  // only the real player's turns need a reveal by hand
  for (let i = 0; i < 400 && r.phase === "resolving"; i++) {
    t += BOT_MS;
    if (r.steps[r.stepIndex]?.playerId === me.id) reveal(r, null, t);
    advance(r, t);
  }
  assert.notEqual(r.phase, "resolving");
});

test("loot: in the same car, the bandit who came in from the left wins, whatever the floor", () => {
  // P1 enters car 2 from the left (car 1 → car 2, facing back): left of P0 → wins
  for (const [fromCar, dir, winner] of [[1, 1, 1], [3, -1, 0]] as const) {
    const r = room(3);
    const p0 = P(r, 0), p1 = P(r, 1), p2 = P(r, 2);
    for (const k of Object.keys(r.zones)) r.zones[k] = [];
    p0.car = 2; p0.floor = 1; p0.slot = 0; r.zones["2-1"] = [p0.id]; // P0 on the roof of car 2
    p1.car = fromCar; p1.floor = 0; p1.dir = dir; p1.slot = 0; r.zones[`${fromCar}-0`] = [p1.id];
    p2.car = 4; p2.slot = 0; r.zones["4-0"] = [p2.id]; // will leave with the tail
    p1.plan = ["move", "turn", "floor"];
    r.order = [p1.id, p0.id, p2.id]; r.firstIdx = 0;
    r.phase = "resolving"; r.steps = [{ playerId: p1.id, pass: 0 }]; r.stepIndex = 0; r.nextAt = null;
    reveal(r, null, 0);
    assert.equal(p1.car, 2);
    const tailLoot = r.cars[r.cars.length - 1];
    advance(r, 1e9);
    assert.deepEqual([p0, p1][winner].loot, [tailLoot], `came from car ${fromCar}`);
  }
});

test("chrono : programmation puis révélation passées à la fin du temps", () => {
  const r = createRoom({ name: "T", maxPlayers: 3, autoStart: false, speed: "normal" });
  for (const n of ["Ana", "Bob", "Cléo"]) join(r, n);
  startGame(r, () => 0.4);
  const t0 = 2_000_000;
  advance(r, t0);
  assert.equal(r.phase, "planning");
  assert.equal(r.timer!.total, 60_000);
  advance(r, t0 + 59_000);
  assert.equal(r.phase, "planning");
  advance(r, t0 + 60_000);
  assert.equal(r.phase, "resolving"); // cartes tirées au hasard pour tout le monde
  assert.equal(r.timer!.key, `${r.round}:step:0`);
  advance(r, t0 + 80_000);
  assert.equal(r.stepIndex, 1); // carte révélée pour le joueur trop lent
  // rythme rapide : 20 s × 0,6 arrondi à 5 s = 10 s pour la révélation suivante
  r.speed = "rapide";
  r.timer = null;
  advance(r, t0 + 100_000);
  assert.equal(r.timer!.total, 10_000);
});

test("robot : il ne saute pas du train et ne reste pas dans le wagon de queue", () => {
  const r = room(3);
  if (r.phase === "lobby") startGame(r);
  const p = r.players[0];
  // seul au bout du train, tourné vers l'arrière : « Avancer » le ferait tomber
  for (const x of r.players) for (const f of [0, 1]) r.zones[`${x.car}-${f}`] = (r.zones[`${x.car}-${f}`] ?? []).filter((id) => id !== x.id);
  const tail = r.cars.length - 1;
  p.car = tail; p.floor = 0; p.dir = 1;
  r.zones[`${tail}-0`].push(p.id);
  for (let k = 0; k < 20; k++) {
    const plan = botPlan(r, p);
    assert.equal(plan.length, 3);
    assert.equal(new Set(plan).size, 3);
    assert.notEqual(plan[0], "move", "il ne commence pas par sauter dans le vide");
  }
});

test("solo : l'élève contre des robots, partie jusqu'au bout puis rejouer", () => {
  const { room: r, me } = createSolo("Léa MARTIN", { bots: 3, bonus: true });
  assert.equal(r.solo, true);
  assert.equal(summarize(r).solo, true);
  assert.equal(r.players.length, 4);
  assert.equal(r.players.filter((p) => p.bot).length, 3);
  assert.equal(r.phase, "planning");
  assert.equal(viewFor(r, me.id, false).timer, null, "pas de chrono en solo");
  let now = Date.now();
  const phase = () => r.phase as string;
  for (let i = 0; i < 400 && phase() !== "end"; i++) {
    if (phase() === "planning" && !me.plan && me.status !== "eliminated") program(r, me.id, ["move", "floor", "turn", "shoot"], now);
    if (phase() === "resolving" && r.steps[r.stepIndex]?.playerId === me.id) reveal(r, me.id, now);
    now += 10_000;
    advance(r, now);
  }
  assert.equal(phase(), "end");
  replaySolo(r, me.id);
  assert.equal(phase(), "planning");
  assert.equal(r.players.length, 4);
});

test("each revealed card notes its step in the log (round timeline on phones)", () => {
  const r = room(3);
  r.order.forEach((id) => program(r, id, ["turn", "floor", "move"], 0));
  assert.equal(r.phase, "resolving");
  reveal(r, r.steps[0].playerId, 0);
  reveal(r, r.steps[1].playerId, 0);
  const tagged = r.log.filter((l) => l.round === r.round && l.step != null);
  assert.deepEqual(tagged.map((l) => l.step), [0, 1]);
  assert.equal(r.curStep, null);
  assert.equal(viewFor(r, null, false).steps.length, 9);
});
