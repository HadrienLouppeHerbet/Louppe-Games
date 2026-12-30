import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { bank, cleanSave, EDGE, GRAB, pull, reach, slack, limits, mapOf, MAPS, newGame, newSave, nextMap, pick, SKINS, step, grab, GRAVITY, swing, TOUCH, FACE, Track, WET } from "../lib/toboggan/game.ts";
import { boards, choose, deleteToboggan, finishRun, getSave, startRun } from "../lib/toboggan/saves.ts";
import { kv } from "../lib/store.ts";
import { hourly, playBot } from "./tobogganBot.ts";

const POOL = MAPS[0];

test("piste : la même graine donne la même piste, quel que soit le rythme de fabrication", () => {
  for (const m of MAPS) {
    const a = new Track(m, 42), b = new Track(m, 42);
    a.ensure(3000);
    for (let s = 0; s <= 3000; s += 7) b.bend(s);
    b.ensure(3000);
    assert.deepEqual(a.items, b.items);
    for (let s = 0; s < 3000; s += 13) assert.equal(a.bend(s), b.bend(s));
    assert.ok(a.items.every((x) => Math.abs(x.a) < EDGE - 0.3), "rien n'est posé au bord");
    assert.ok(a.items.every((x, i) => !i || x.s > a.items[i - 1].s), "dans l'ordre, jamais deux choses au même endroit");
    assert.ok(a.items.some((x) => x.kind === "rock"));
  }
});

test("équilibre : penché à fond on tombe du bon côté ; sans toucher à rien, un virage finit par sortir", () => {
  for (const side of [-1, 1]) {
    const g = newGame(POOL, 5);
    while (!g.over && g.time < 20) step(g, side, 1 / 60);
    assert.ok(g.over && Math.sign(g.a) === side && g.time < 4);
  }
  let out = 0;
  for (let seed = 0; seed < 20; seed++) { const g = newGame(POOL, seed); while (!g.over && g.time < 120) step(g, 0, 1 / 60); if (g.over) out++; }
  assert.ok(out >= 18, `${out} chutes sur 20`);
  const g = newGame(POOL, 1); g.a = 2; step(g, 0, 1 / 60); const s = g.s; step(g, 0, 1 / 60);
  assert.equal(g.s, s, "après la chute, plus rien ne bouge");
});

test("un virage pousse vers l'extérieur", () => {
  const g = newGame(POOL, 3);
  let s = 50; while (Math.abs(g.track.bend(s)) < 0.012) s++;
  const k = g.track.bend(s); g.s = s; step(g, 0, 1 / 60);
  assert.equal(Math.sign(g.w), Math.sign(k));
});

test("inertie : plus vite, le virage emporte plus fort et le corps réagit moins bien, mais on peut toujours se rattraper", () => {
  assert.ok(swing(0.02, 26) / swing(0.02, 13) > 2.3, "plus que proportionnel à la vitesse");
  assert.ok(Math.abs(grab(-1, 1, 30)) < Math.abs(grab(-1, 0.2, 30)) && grab(-1, 1, 12) === grab(-1, 0, 12), "près du bord et vite : dur à ramener");
  assert.equal(grab(1, 1, 30), grab(1, 0, 30), "pencher vers le bord n'est jamais freiné");
  const turn = (v: number) => { const g = newGame(POOL, 3); g.v = g.pace = v; for (let i = 0; i < 24; i++) step(g, -1, 1 / 60); return g.a; };
  assert.ok(turn(28) > turn(12) * 0.8 && turn(28) < 0, "à pleine vitesse, le même geste déplace moins");
  for (const m of MAPS) for (let seed = 0; seed < 4; seed++) { const t = new Track(m, seed); for (let s = 0; s < 5000; s += 4) assert.ok(-grab(-1, 0.9, m.v1) + GRAVITY * Math.sin(0.9) > swing(Math.abs(t.bend(s)), m.v1) + 0.1, m.id); }
});

test("eau : elle part à l'extérieur du virage ; hors de l'eau on ralentit, dans l'eau et sans choc l'élan monte jusqu'à une limite", () => {
  for (const m of MAPS) {
    const g = newGame(m, 11);
    for (let s = 60; s < 2500; s += 9) { const k = g.track.bend(s - 4), w = g.track.flow(s); assert.ok(Math.abs(w) <= 0.8); if (Math.abs(k) > 0.012 && Math.abs(g.track.bend(s)) > 0.012) assert.equal(Math.sign(w), Math.sign(k)); }
    g.track.items.length = 0;
    const ride = (off: number, secs: number) => { for (let i = 0; i < secs * 60; i++) { g.a = g.track.flow(g.s) + off; g.w = 0; g.from = g.track.items.length; step(g, 0, 1 / 60); } return g.v; };
    const slow = ride(0, 10), quick = ride(0, 30); assert.ok(quick > slow + 3 && quick < slow + 12, `${m.id} : ${slow} puis ${quick}`);
    const pace = g.pace, off = ride(g.track.flow(g.s) > 0 ? -WET - 0.1 : WET + 0.1, 0.8); assert.ok(off < quick - 1.5 && off > quick * 0.8 && g.pace <= pace + 0.2);
    for (let i = 0; i < 4; i++) ride(0, 40); assert.ok(g.v <= m.v1 && g.v > m.v1 - 1);
  }
});

test("eau : on peut contourner un obstacle posé au milieu sans en sortir", () => assert.ok(WET > TOUCH + 0.2));

test("obstacles : la première minute, rares, sur les côtés, loin de l'eau et des pièces", () => {
  for (const m of MAPS) for (let seed = 0; seed < 20; seed++) {
    const t = new Track(m, seed); t.ensure(5000);
    const rocks = t.items.filter((x) => x.kind === "rock"), early = rocks.filter((x) => x.s < t.calm);
    assert.ok(t.calm >= m.v0 * 60 && early.length < t.calm / 90, `${m.id} : ${early.length} obstacles`);
    for (const x of early) {
      assert.ok(Math.abs(x.a) > 0.75 && Math.abs(x.a - t.flow(x.s)) > TOUCH + 0.1, "sur le côté, on passe au milieu de l'eau");
      assert.ok(t.items.every((c) => c.kind === "rock" || Math.abs(c.s - x.s) > 1.6 || Math.abs(c.a - x.a) > TOUCH), "jamais sur une pièce");
    }
  }
});

test("obstacles : plus serrés après la première minute, toujours un passage", () => {
  for (const m of MAPS) for (let seed = 0; seed < 6; seed++) {
    const t = new Track(m, seed); t.ensure(5000);
    const rocks = t.items.filter((x) => x.kind === "rock"), per = (a: number, b: number) => rocks.filter((x) => x.s >= a && x.s < b).length / (b - a);
    if (seed === 0) assert.ok(per(2500, 5000) > per(100, 600) * 1.4);
    for (const x of rocks) { const wall = rocks.filter((y) => Math.abs(y.s - x.s) < 3).map((y) => y.a); assert.ok(Array.from({ length: 21 }, (_, i) => -1 + i / 10).some((a) => wall.every((w) => Math.abs(w - a) > TOUCH + 0.05)), "passage"); }
  }
  const coins = MAPS.flatMap((m) => { const t = new Track(m, 3); t.ensure(6000); return t.items.filter((x) => x.kind === "coin").map((x) => Math.abs(x.a - t.flow(x.s)) > WET); }), dry = coins.filter(Boolean).length / coins.length;
  assert.ok(dry > 0.15 && dry < 0.45, `${dry} des pièces hors de l'eau`);
});

test("début facile : les virages attirent de plus en plus fort ; même très maladroit, on tient plus de 30 s sur la piscine", () => {
  for (const m of MAPS) {
    const t = new Track(m, 1), p = [0, 0.5, 1, 1.5, 2, 5].map((x) => pull(t, x * t.calm));
    assert.ok(p[0] < 0.4 && p[2] < 0.8 && p[4] === 1 && p[5] === 1 && p.every((x, i) => !i || x >= p[i - 1]), m.id);
  }
  assert.ok(hourly(POOL, -1.2, 40).seconds > 30);
});

test("vitesse : on accélère fort au départ, puis de moins en moins, sans dépasser la limite", () => {
  for (const m of MAPS) {
    const v = (t: number) => (reach(m, t + 0.5) - reach(m, t - 0.5)), gain = [1, 11, 21, 31, 61].map((t) => v(t + 5) - v(t));
    assert.ok(gain.every((x, i) => x > 0 && (!i || x < gain[i - 1])) && gain[0] > 2 && v(600) <= m.v1, m.id);
    assert.ok(Math.abs(reach(m, limits(m, 1, 2000).seconds) - 2000) < 0.1, "le serveur suit la même courbe");
  }
});

test("sans aucun geste, on finit vite par tomber ; un geste remet tout en ordre", () => {
  for (const m of MAPS) for (let seed = 0; seed < 30; seed++) { const g = newGame(m, seed); while (!g.over && g.time < 60) step(g, 0, 1 / 60); assert.ok(g.over && g.time < 30 && g.time > 4, `${m.id} : ${g.time} s`); }
  const g = newGame(POOL, 1);
  for (let i = 0; i < 180; i++) step(g, 0, 1 / 60);
  assert.ok(slack(g) > 0.1);
  step(g, 0.3, 1 / 60); assert.equal(slack(g), 0);
});

test("pièces : ramassées dès que les bras les touchent", () => {
  const got = (off: number) => {
    const g = newGame(POOL, 1); g.track.ensure(400); g.track.items.length = 0; g.track.items.push({ n: 0, s: 10, a: 0, kind: "coin", line: 0, of: 3 });
    while (g.s < 14) { g.a = off; g.w = 0; step(g, 0, 1 / 60); }
    return g.coins;
  };
  assert.deepEqual([0, GRAB - 0.03, 0.03 - GRAB, GRAB + 0.03].map(got), [1, 1, 1, 0]);
});

test("contacts : de face, à gauche, à droite ; un obstacle qu'on ne touche pas ne compte pas", () => {
  const meet = (off: number) => {
    const g = newGame(POOL, 1), hits: (number | undefined)[] = [];
    g.track.ensure(400); g.track.items.length = 0; g.track.items.push({ n: 0, s: 10, a: 0, kind: "rock", line: -1, of: 0 });
    while (g.s < 14) { g.a = off; g.w = 0; step(g, 0, 1 / 60); for (const e of g.events) if (e.k === "hit") hits.push(e.from); if (hits.length) break; }
    return { hits, v: g.v, w: g.w };
  };
  assert.deepEqual([0, FACE - 0.03, FACE + 0.03, -FACE - 0.03, TOUCH - 0.03, TOUCH + 0.03, -TOUCH - 0.03].map((x) => meet(x).hits), [[0], [0], [-1], [1], [-1], [], []]);
  assert.ok(meet(0).v < meet(0.4).v, "de face, on ralentit plus");
  assert.ok(meet(0.4).w > 0 && meet(-0.4).w < 0, "repoussé du côté opposé");
});

test("prix : de 40 min pour la première carte à 2 h pour la dernière, pour un joueur moyen", () => {
  const wanted = [40, 55, 74, 88, 106, 120];
  MAPS.slice(1).forEach((m, i) => {
    // on gagne la carte suivante en jouant sur la dernière achetée ; moyenne d'un élève très maladroit et d'un débutant
    const rate = (hourly(MAPS[i], -1.2, 60).perHour + hourly(MAPS[i], -0.2, 60).perHour) / 2, min = (m.price / rate) * 60;
    assert.ok(min > wanted[i] * 0.78 && min < wanted[i] * 1.22, `${m.id} : ${Math.round(min)} min au lieu de ${wanted[i]}`);
  });
  const secs = MAPS.map((m) => hourly(m, 0.3, 60).seconds);
  assert.ok(secs[0] > 45 && secs[0] < 130 && secs[6] < secs[0], `une descente dure ${secs.join(", ")} s`);
});

test("limites : une vraie descente est toujours acceptée", () => {
  for (const m of MAPS) for (let i = 0; i < 12; i++) {
    const g = playBot(m, 900 + i, 0.8, 200), max = limits(m, 900 + i, g.s);
    assert.ok(g.coins <= max.coins, `${m.id} : ${g.coins} pièces, ${max.coins} possibles`);
    assert.ok(g.time >= max.seconds * 0.97, `${m.id} : ${g.time} s, minimum ${max.seconds}`);
  }
});

test("cagnotte : une seule pour les nageurs et les cartes, jamais négative, rien payé deux fois", () => {
  let s = bank(newSave(), "piscine", 512.7, 650);
  assert.deepEqual([s.coins, s.best.piscine, s.runs], [650, 512, 1]);
  assert.equal(nextMap(s)!.id, "jungle");
  s = pick(s, "map", "jungle", true);
  assert.deepEqual([s.coins, s.map, s.earned], [50, "jungle", 650]);
  assert.equal(pick(s, "map", "jungle", true).coins, 50);
  assert.throws(() => pick(s, "skin", "h2", true), /Pas assez/);
  assert.throws(() => pick(s, "skin", "dragon", false), /débloqué/);
  assert.throws(() => pick(s, "skin", "licorne", true), /inconnu/);
  assert.equal(pick(s, "skin", "f1", false).skin, "f1");
  assert.deepEqual(cleanSave({ coins: -5, skins: ["x", "h2"], maps: ["espace", 3], skin: "dragon", best: { espace: 9.9, volcan: 50 } }), { ...newSave(), skins: ["h1", "h2", "f1"], maps: ["piscine", "espace"], best: { espace: 9 } });
  assert.deepEqual(cleanSave("n'importe quoi"), newSave());
});

test("serveur : descente comptée une seule fois, tricheries refusées", async () => {
  await assert.rejects(startRun("a", "volcan"), /débloqué/);
  const t0 = 1_000_000, { run, seed } = await startRun("a", "piscine", t0), g = playBot(POOL, seed, 0.7, 200), late = t0 + (g.time + 2) * 1000;
  await assert.rejects(finishRun("a", run, g.s, 99999, late), /invalide/);
  await assert.rejects(finishRun("a", run, g.s, g.coins, t0 + 2000), /invalide/, "trop rapide");
  await assert.rejects(finishRun("a", run, NaN, 0, late), /invalide/);
  await assert.rejects(finishRun("a", "autre", g.s, g.coins, late), /déjà/);
  const r = await finishRun("a", run, g.s, g.coins, late);
  assert.deepEqual([r.save.coins, r.record], [g.coins, true]);
  await assert.rejects(finishRun("a", run, g.s, g.coins, late), /déjà/);
  assert.equal((await getSave("a")).coins, g.coins);
});

test("serveur : deux achats en même temps ne dépensent qu'une fois ; classement ; effacement", async () => {
  await kv.set("toboggan:save:b", { ...newSave(), coins: 150, best: { piscine: 900 } });
  const both = await Promise.allSettled([choose("b", "skin", "h2", true), choose("b", "skin", "f2", true)]);
  assert.equal(both.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await getSave("b")).coins, 50);
  await kv.set("toboggan:save:c", { ...newSave(), best: { piscine: 900 } });
  await choose("c", "skin", "f1", false);
  const rows = (await boards("piscine")).filter((r) => r.id !== "a");
  assert.deepEqual(rows.map((r) => [r.meters, rows[0].rank === r.rank]), [[900, true], [900, true]]);
  await deleteToboggan("b");
  assert.ok(!(await boards("piscine")).some((r) => r.id === "b"));
});

test("images : chaque nageur, carte et obstacle a la sienne", () => {
  const has = (f: string) => assert.ok(existsSync(new URL(`../public/${f}.webp`, import.meta.url)), f);
  for (const s of SKINS) for (const k of ["face", "dos", "choc"]) has(`toboggan/${k}-${s.id}`);
  for (const m of MAPS) for (const f of [`fond-${m.id}`, `carte-${m.id}`, `obstacle-${m.id}`, `decor-${m.id}-1`, `decor-${m.id}-2`, `sol-${m.id}`, `petit-${m.id}-1`, `petit-${m.id}-2`]) has(`toboggan/${f}`);
  for (const f of ["toboggan/piece", "games/toboggan", "games/boites/toboggan"]) has(f);
  assert.equal(new Set(SKINS.map((s) => s.id)).size, 24);
  assert.equal(mapOf("lune"), undefined);
});
