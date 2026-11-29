import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, createRoom, doStep, findTarget, join, program, startGame, type Card, type Room } from "../lib/train/logic.ts";

function room(n: number, ext: { reflex?: boolean; horse?: boolean } = {}) {
  const r = createRoom({ name: "T", maxPlayers: n, autoStart: false, ...ext });
  for (let i = 0; i < n; i++) join(r, `P${i}`);
  startGame(r, () => 0.5);
  return r;
}
const P = (r: Room, i: number) => r.players.find((p) => p.id === r.order[i])!;
const zone = (r: Room, c: number, f: number) => r.zones[`${c}-${f}`].map((id) => r.players.find((p) => p.id === id)!.name);
/** Programme tout le monde puis résout toute la manche. */
function playRound(r: Room, plans: Card[][]) {
  r.order.forEach((id, i) => {
    const p = r.players.find((x) => x.id === id)!;
    if (p.status !== "eliminated") program(r, id, plans[i] ?? ["turn", "floor", "move"], 0);
  });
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
  // P0 (car 3) is closer to the rear than P1 (car 2)
  assert.deepEqual(P(r, 0).loot, [tailLoot]);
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
