import assert from "node:assert/strict";
import { test } from "node:test";
import { awayGain, build, buyUp, cleanSave, COINS, errand, fromSave, has, hint, INFO, myCap, mySpeed, mySpecies, newGame, openPads, PADS, route, SERVE, SPECIES, spotOf, step, toSave, UP_MAX, upCost, UPS, walk, type Agent, type Game, type Up } from "../lib/animalerie/game.ts";

/** Un joueur correct : il encaisse, ramasse, débloque, améliore et approvisionne. */
function player(g: Game) {
  const ghost: Agent = { ...g.me, carry: g.me.carry, path: [], to: "" };
  let goal = "", at: [number, number] | null = null, think = 0;
  return (dt: number) => {
    think -= dt;
    if (think <= 0) {
      think = 0.4;
      const pads = openPads(g).sort((a, b) => a.cost - b.cost), pad = pads.find((p) => g.money >= p.cost - (g.paid[p.id] ?? 0)), c = g.clients.find((x) => x.id === g.queue[0]);
      for (const u of Object.keys(UPS) as Up[]) if (g.up[u] < UP_MAX && (u !== "staff" || has(g, "soigneur")) && upCost(u, g.up[u]) < (pads[0]?.cost ?? 1e9) * 0.4 && g.money >= upCost(u, g.up[u])) buyUp(g, u);
      if (pad) at = [pad.x, pad.z];
      else if (g.coins > 25 + g.earned * 0.01) at = [COINS.x + 0.6, COINS.z];
      else if (!has(g, "caissier") && c && g.queue.length > (g.me.carry.length ? 1 : 0)) at = [SERVE.x, SERVE.z];
      else { goal = errand(g, g.me, myCap(g)) ?? ""; at = goal ? spotOf(goal) : null; }
    }
    if (!at || Math.hypot(at[0] - g.me.x, at[1] - g.me.z) < 0.25) return step(g, dt, { x: 0, z: 0 });
    ghost.x = g.me.x; ghost.z = g.me.z;
    walk(g, ghost, at[0], at[1], mySpeed(g), dt);
    const dx = ghost.x - g.me.x, dz = ghost.z - g.me.z, l = mySpeed(g) * dt;
    step(g, dt, { x: dx / l, z: dz / l });
  };
}
const DT = 0.05;

test("un joueur débloque tout dans l'ordre, à un bon rythme", () => {
  const g = newGame(3), go = player(g), when: Record<string, number> = {};
  let stuck = 0, last = 0;
  for (let t = 0; t < 100 * 60 && openPads(g).length; t += DT) {
    go(DT); g.events.length = 0;
    for (const b of g.built) when[b] ??= Math.round(t);
    if (g.served !== last) { last = g.served; stuck = 0; } else stuck += DT;
    assert.ok(stuck < 60, `plus de vente depuis 1 min à ${t.toFixed(0)} s : ${JSON.stringify({ q: g.queue, shelf: g.shelf, pens: g.pens, carry: g.me.carry, c: g.clients.map((c) => [c.state, c.want, c.x.toFixed(1), c.z.toFixed(1)]) })}`);
  }
  console.log("débloqué (min) :", Object.entries(when).map(([k, v]) => `${k} ${(v / 60).toFixed(1)}`).join(", "), "| servis", g.served, "| niveaux", JSON.stringify(g.up));
  assert.equal(g.built.length, PADS.length + 1);
  assert.ok(when.hamster > 20 && when.hamster < 120, "première zone en moins de 2 min");
  assert.ok(when.soigneur3 > 25 * 60 && when.soigneur3 < 80 * 60);
});

test("la boutique tourne toute seule avec caissier et soigneurs ; pas sans", () => {
  const run = (ids: string[]) => { const g = newGame(5); ids.forEach((i) => build(g, i)); g.me.x = 6; g.me.z = 5; for (let t = 0; t < 240; t += DT) { step(g, DT, { x: 0, z: 0 }); g.events.length = 0; } return g; };
  const alone = run(["hamster"]), staffed = run(["hamster", "caissier", "poisson", "soigneur", "menage"]);
  assert.equal(alone.served, 0);
  assert.ok(staffed.served > 25, String(staffed.served)); assert.ok(staffed.mess.length <= 2); assert.ok(staffed.coins > 200);
});

test("chemins : on contourne les meubles, et toutes les places utiles sont accessibles", () => {
  const g = newGame(1); for (const p of PADS) build(g, p.id);
  for (const goal of ["depot", ...SPECIES.flatMap((s) => ["shelf:" + s, "pen:" + s, "pick:" + s])]) {
    const [x, z] = spotOf(goal), path = route(g, { x: 7, z: 14 }, x, z), end = path[path.length - 1];
    assert.ok(path.length > 1 && Math.hypot(end[0] - x, end[1] - z) < 0.01, goal);
    let len = 0, a = [7, 14]; for (const p of path) { len += Math.hypot(p[0] - a[0], p[1] - a[1]); a = p; }
    assert.ok(len < 60, `${goal} ${len}`);
  }
});

test("le joueur ne traverse ni meubles ni murs, et ne porte pas plus que sa limite", () => {
  const g = newGame(2); let s = 9;
  for (let i = 0; i < 20000; i++) {
    if (i % 25 === 0) s = (s * 16807) % 2147483647;
    const a = (s % 628) / 100; step(g, DT, { x: Math.cos(a), z: Math.sin(a) }); g.events.length = 0;
    assert.ok(g.me.carry.length <= myCap(g));
    assert.ok(Math.abs(g.me.x - INFO.lapin.x) > 2.3 || Math.abs(g.me.z + 6.4) > 1.8, "dans l'enclos");
    assert.ok(g.me.x > -12 && g.me.x < 26.5 && g.me.z > -9 && g.me.z < 18);
  }
});

test("reposer : 2 s immobile là où on l'a pris, sans rien perdre ni reprendre aussitôt", () => {
  const at = (g: Game, goal: string) => { [g.me.x, g.me.z] = spotOf(goal); }, wait = (g: Game, s: number, x = 0) => { for (let t = 0; t < s - 1e-6; t += DT) { step(g, DT, { x, z: 0 }); g.events.length = 0; } };
  // croquettes : on se charge, puis tout est reposé et on ne reprend rien sur place
  let g = newGame(1); at(g, "depot"); wait(g, 1.5); assert.deepEqual(g.me.carry, ["food", "food", "food"]);
  wait(g, 3); assert.deepEqual(g.me.carry, []); wait(g, 5); assert.deepEqual(g.me.carry, []);
  g.me.x = 0; wait(g, 0.2); at(g, "depot"); wait(g, 1.5); assert.equal(g.me.carry.length, 3, "on peut en reprendre après être parti");
  // passer sans s'arrêter, ou s'arrêter ailleurs, ne repose rien
  g.me.x = 5; g.me.z = 5; wait(g, 6); assert.equal(g.me.carry.length, 3);
  // petits : retour à l'enclos les mains pleines, même si l'enclos est plein
  g = newGame(1); g.me.carry = ["lapin", "lapin", "lapin"]; g.pens.lapin = { food: 0, ready: 6, t: 0 }; at(g, "pick:lapin"); wait(g, 1.8); assert.equal(g.me.carry.length, 3); wait(g, 1);
  assert.deepEqual([g.me.carry.length, g.pens.lapin.ready], [0, 9]);
  // une partie des mains : seul ce qui vient d'ici est reposé
  g = newGame(1); build(g, "hamster"); g.me.carry = ["hamster", "lapin"]; g.pens.lapin = { food: 0, ready: 0, t: 0 }; at(g, "pick:lapin"); wait(g, 3); assert.deepEqual([g.me.carry, g.pens.lapin.ready], [["hamster"], 1]);
  // attendre le prochain petit, les mains pas encore pleines, ne repose pas
  g = newGame(1); g.pens.lapin = { food: 4, ready: 1, t: 0 }; at(g, "pick:lapin"); wait(g, 5); assert.equal(g.me.carry.length, 2);
});

test("sauvegarde : on retrouve sa boutique ; une sauvegarde abîmée ou trafiquée est remise d'aplomb", () => {
  const g = newGame(4), go = player(g); for (let t = 0; t < 500; t += DT) { go(DT); g.events.length = 0; }
  const s = toSave(g, 1000), back = fromSave(cleanSave(JSON.parse(JSON.stringify(s)))!);
  assert.deepEqual([back.built, back.up, back.money, back.served, back.staff.length, back.shelf], [g.built, g.up, Math.floor(g.money + g.coins), g.served, g.staff.length, g.shelf]);
  assert.ok(JSON.stringify(s).length < 1500);
  for (const bad of [null, 3, "x", {}, { v: 2, built: [] }, { v: 1 }]) assert.equal(cleanSave(bad), null);
  const c = cleanSave({ v: 1, built: ["chien", "fusée", "hamster"], money: -5, up: { speed: 99, cap: "a" }, pens: { lapin: [NaN, 50] }, paid: { chien: 1e9 } })!;
  assert.deepEqual([c.built, c.money, c.up.speed, c.up.cap, c.pens.lapin], [["lapin", "hamster"], 0, UP_MAX, 0, [0, 15]]);
  assert.deepEqual(mySpecies(fromSave(c)), ["lapin", "hamster"]);
});

test("absence : gain avec des employés, plafonné à 2 heures ; premiers pas guidés", () => {
  const s = { ...toSave(newGame(1), 0), rate: 100, built: ["lapin", "hamster", "caissier", "soigneur"] };
  assert.equal(awayGain(s, 60_000), 0); assert.equal(awayGain(s, 10 * 60_000), 500); assert.equal(awayGain(s, 1e10), 6000);
  assert.equal(awayGain({ ...s, built: ["lapin", "hamster", "caissier"] }, 1e10), 0);
  assert.match(hint(newGame(1))!.text[0], /Prends les petits/);
});

test("parties sur le serveur : 3 emplacements, la plus récente gagne, effacer, avancement", async () => {
  const { getSaves, putSave, boards } = await import("../lib/animalerie/saves.ts");
  const s = toSave(newGame(1), 5000);
  await putSave("e1", 1, { ...s, money: 7 }, 9000); await putSave("e1", 1, { ...s, money: 3, at: 4000 }, 9000);
  assert.deepEqual((await getSaves("e1")).map((x) => x?.money ?? null), [null, 7, null]);
  assert.equal((await putSave("e1", 0, { ...s, at: 1e13 }, 9000))[0]!.at, 9000, "une date dans le futur est ramenée à maintenant");
  for (const [slot, raw] of [[3, s], [-1, s], [0.5, s], [0, { v: 9 }]] as const) await assert.rejects(putSave("e1", slot, raw), /invalide/);
  await putSave("e2", 0, { ...s, built: ["lapin", "hamster"] }, 9000);
  assert.deepEqual((await boards()).map((r) => r!.id), ["e2", "e1"]);
  await putSave("e1", 1, null); assert.equal((await getSaves("e1"))[1], null); assert.deepEqual(await getSaves("inconnu"), [null, null, null]);
});
