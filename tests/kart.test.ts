import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTrack, FARM, TRACKS, type Track } from "../lib/kart/track.ts";
import { atan2, cos, sin } from "../lib/kart/math.ts";
import { carOf, decode, encode, ME, newRace, replay, RULES, type Log } from "../lib/kart/race.ts";
import { finishRun, KartError, ranking as times, removeBest, startRun } from "../lib/kart/records.ts";
import { botInput, createRace, DT, ITEM_IDS, ranking, SHIELD, step, VEHICLE_IDS, VEHICLES, type Input, type Race } from "../lib/kart/sim.ts";

const T = buildTrack(FARM), n = T.samples.length;
const run = (r: Race, seconds: number, input?: (r: Race) => Input) => { for (let i = 0; i < seconds / DT; i++) step(r, input ? { 0: input(r) } : {}); };
const ALL = TRACKS.map(buildTrack);
const solo = (vehicle: (typeof VEHICLE_IDS)[number] = "geometrie", track: Track = T) => createRace(track, [{ name: "A", vehicle }]);

for (const T of ALL) test(`circuit ${T.id} : longueur, virages prenables, la route ne se croise pas, rien hors de la route`, () => {
  const n = T.samples.length;
  assert.ok(T.length > 1000 && T.length < 1700, String(T.length));
  assert.ok(Math.max(...T.samples.map((s) => Math.abs(s.bend))) < 1 / 10, String(1 / Math.max(...T.samples.map((s) => Math.abs(s.bend)))));
  for (let i = 0; i < n; i += 3) for (let j = i + 16; j < n - 16 + i && j < n; j += 3)
    assert.ok(Math.hypot(T.samples[i].x - T.samples[j].x, T.samples[i].z - T.samples[j].z) > T.wall * 2 + 0.5, `${(i / n).toFixed(2)} et ${(j / n).toFixed(2)}`);
  for (const o of [...T.pads, ...T.mud, ...T.bales]) assert.ok(Math.abs(o.side) < T.samples[Math.round(o.at * n)].road && o.at < 0.97, String(o.at)); // et rien sur la grille de départ
  // une caisse, une botte ou une flaque ne se cache pas dans un ruisseau, et chaque tremplin a de la place devant
  for (const j of T.jumps) for (const at of [...T.crates, ...T.bales.map((b) => b.at), ...T.mud.map((b) => b.at)]) { const d = (at - j.at) * T.length; assert.ok(d < -8 || d > j.water + 6, `${T.id} ${j.at} ${at}`); }
});

test("départ : personne ne bouge pendant le compte à rebours ; braquer à droite tourne à droite", () => {
  const r = solo(), k = r.karts[0], z = k.z;
  run(r, 2.9, () => ({ gas: 1, steer: 0, drift: false }));
  assert.equal(k.z, z);
  run(r, 2, () => ({ gas: 1, steer: 0, drift: false }));
  assert.ok(k.z > z + 5);
  const side = k.side;
  run(r, 0.6, () => ({ gas: 1, steer: 1, drift: false }));
  assert.ok(k.side > side + 0.5, "la droite est positive");
});

test("l'herbe ralentit, la barrière retient", () => {
  const r = solo(), k = r.karts[0];
  run(r, 12, () => ({ gas: 1, steer: 0.25, drift: false }));
  assert.ok(Math.abs(k.side) <= Math.max(T.samples[k.at].left, T.samples[k.at].right) + 0.01);
  assert.ok(k.speed < 20, String(k.speed));
  assert.ok(Number.isFinite(k.x + k.z + k.speed));
});

test("dérapage tenu puis lâché : turbo", () => {
  const r = createRace({ ...T, mud: [], bales: [], samples: T.samples.map((s) => ({ ...s, road: 60, left: 90, right: 90 })) }, [{ name: "A", vehicle: "geometrie" }]), k = r.karts[0]; // route très large : place pour glisser
  run(r, 5, () => ({ gas: 1, steer: 0, drift: false }));
  for (let i = 0; i < 1.2 / DT; i++) step(r, { 0: { gas: 1, steer: i < 20 ? 1 : -0.6, drift: true } });
  assert.equal(k.drift, 1);
  step(r, { 0: { gas: 1, steer: 0, drift: false } });
  assert.ok(k.boost > 0.5, String(k.boost));
});

for (const T of ALL) {
  test(`${T.id} : course de 6, tout le monde finit 3 tours en 2 à 4 minutes, même résultat à chaque fois, tous les bonus servent`, () => {
    const used = new Set<string>();
    const go = () => {
      const r = createRace(T, Array.from({ length: 6 }, (_, i) => ({ name: "R" + i, vehicle: VEHICLE_IDS[i % VEHICLE_IDS.length], skill: 0.88 + i * 0.024 })), 5);
      for (let i = 0; i < 270 / DT; i++) { const had = r.karts.map((k) => k.item); step(r); r.karts.forEach((k, j) => { if (had[j] && !k.item) used.add(had[j]!); }); }
      return r;
    };
    const r = go(), times = ranking(r).map((k) => k.finish);
    console.log(T.id, "course", times.map((t) => t?.toFixed(0)).join());
    assert.ok(times.every((t) => t !== null && t > 125 && t < 250), times.join());
    assert.deepEqual([...used].sort(), [...ITEM_IDS].sort());
    assert.deepEqual(times, ranking(go()).map((k) => k.finish));
  });

  test(`${T.id} : les engins se valent, et bien piloter fait gagner du temps`, () => {
    const time = (drive: (r: Race) => Input, v: (typeof VEHICLE_IDS)[number] = "bureau") => { const r = solo(v, T); run(r, 300, (x) => ({ ...drive(x), use: false })); return r.karts[0].finish ?? 300; };
    const laps = VEHICLE_IDS.map((v) => time((r) => botInput(r, r.karts[0]), v));
    const careful = time((r) => { const k = r.karts[0]; k.bot = { skill: 0.9, lane: 0 }; const i = botInput(r, k); k.bot = null; return i; });
    const brute = time((r) => ({ ...botInput(r, r.karts[0]), gas: 1, drift: false }));
    console.log(T.id, "engins", laps.map((x) => x.toFixed(1)).join(), "prudent", careful.toFixed(1), "sans freiner", brute.toFixed(1));
    assert.ok(Math.max(...laps) / Math.min(...laps) < 1.05, laps.join());
    assert.ok(laps[VEHICLE_IDS.indexOf("bureau")] < careful * 0.98 && laps[VEHICLE_IDS.indexOf("bureau")] < brute * 0.98);
  });
}

/** Un engin posé à un endroit du circuit, lancé à une vitesse donnée. */
const put = (r: Race, id: number, i: number, side: number, speed: number) => { const k = r.karts[id], s = r.track.samples[i]; k.at = i; k.side = side; k.x = s.x - Math.cos(s.heading) * side; k.z = s.z + Math.sin(s.heading) * side; k.heading = k.course = s.heading; k.speed = speed; return k; };

test("bonus : une caisse en donne un seul, puis revient ; turbo et bouclier", () => {
  const r = solo(); r.time = 0;
  const c = r.crates[1], k = put(r, 0, c.at - 4, 0, 25), go = { gas: 1, steer: 0, drift: false };
  run(r, 0.5, () => go);
  assert.ok(k.item && ITEM_IDS.includes(k.item)); assert.ok(c.gone > 0);
  k.item = "turbo"; step(r, { 0: { ...go, use: true } });
  assert.ok(k.boost > 1.5); assert.equal(k.item, null);
  k.item = "shield"; step(r, { 0: { ...go, use: true } });
  assert.equal(k.item, "shield", "bouton gardé appuyé : rien");
  step(r, { 0: go }); step(r, { 0: { ...go, use: true } });
  assert.ok(k.shield > SHIELD - 0.1);
  run(r, 3.1, () => go);
  assert.equal(c.gone, 0);
});

test("pièges : la botte lâchée fait tourner celui qui suit et disparaît, le bouclier l'encaisse, la boue ralentit", () => {
  const go = { gas: 1, steer: 0, drift: false };
  const hit = (item: "mud" | "bale", shield: number) => {
    const r = createRace(T, [{ name: "A", vehicle: "geometrie" }, { name: "B", vehicle: "geometrie" }]); r.time = 0;
    const at = Math.round(0.012 * n), a = put(r, 0, at + 8, 0, 25), b = put(r, 1, at, 0, 25); a.item = item; b.shield = shield;
    let spun = false, mud = false, own = false, low = 99;
    for (let i = 0; i < 0.9 / DT; i++) { step(r, { 0: { ...go, use: i < 5 }, 1: go }); spun ||= b.spin > 0; mud ||= b.mud; own ||= a.spin > 0 || a.mud; low = Math.min(low, b.speed); }
    return { spun, mud, own, low, left: r.drops.length, shield: b.shield };
  };
  const bale = hit("bale", 0), safe = hit("bale", 5), mud = hit("mud", 0), dry = hit("mud", 5);
  assert.ok(bale.spun && bale.low < 13 && bale.left === 0 && !bale.own);
  assert.ok(!safe.spun && safe.left === 0 && safe.shield === 0);
  assert.ok(mud.mud && mud.left === 1 && !mud.own && mud.low < 24);
  assert.ok(!dry.mud && dry.shield > 3);
});

test("départ canon : appuyer juste avant « Partez ! », pas trop tôt", () => {
  const after = (press: number) => { const r = solo(); run(r, 3.6, (x) => ({ gas: x.time > -press ? 1 : 0, steer: 0, drift: false })); return r.karts[0].speed; };
  assert.ok(after(0.3) > after(2) + 5, `${after(0.3)} ${after(2)}`);
});

test("tremplin : on saute le ruisseau si on va vite ; la figure donne un turbo ; la boue et le foin ralentissent", () => {
  const at = (where: number, side: number, speed: number, seconds: number, drift = false) => {
    const r = solo(), k = r.karts[0], s = T.samples[Math.round(where * n)];
    r.time = 0; k.at = Math.round(where * n); k.side = side; k.x = s.x - Math.cos(s.heading) * side; k.z = s.z + Math.sin(s.heading) * side; k.heading = k.course = s.heading; k.speed = speed;
    let wet = false, high = 0, boost = 0;
    for (let i = 0; i < seconds / DT; i++) { step(r, { 0: { gas: 1, steer: 0, drift: drift && k.y > 0.5 } }); wet ||= k.mud; high = Math.max(high, k.y); boost = Math.max(boost, k.boost); }
    return { wet, high, boost, speed: k.speed };
  };
  const j = T.jumps[0].at - 4 / n;
  assert.ok(at(j, 0, 25, 1.6).high > 0.8);
  assert.equal(at(j, 0, 25, 1.6).wet, false);
  assert.equal(at(j, 0, 12, 1.2).wet, true);
  assert.equal(at(j, 0, 25, 1.6).boost, 0);
  assert.ok(at(j, 0, 25, 1.6, true).boost > 0.5);
  assert.ok(at(T.mud[0].at - 5 / n, T.mud[0].side, 25, 0.7).speed < 22);
  assert.ok(at(T.bales[0].at - 5 / n, T.bales[0].side, 25, 0.5).speed < 17);
});

test("trigonométrie maison : juste au milliardième près", () => {
  for (let a = -20; a < 20; a += 0.0137) { assert.ok(Math.abs(sin(a) - Math.sin(a)) < 1e-9); assert.ok(Math.abs(cos(a) - Math.cos(a)) < 1e-9); }
  for (let a = -3.14; a < 3.14; a += 0.0091) assert.ok(Math.abs(atan2(Math.sin(a) * 7, Math.cos(a) * 7) - a) < 1e-9, String(a));
  assert.equal(atan2(0, 0), 0);
});

/** Course jouée avec des commandes de clavier, notées comme le fait l'écran de jeu. */
function played(setup: Parameters<typeof newRace>[0]) {
  const r = newRace(setup, "Moi"), me = r.karts[ME], log: Log = [];
  let code = 4;
  for (let n = 0; n < 300 / DT && me.finish === null; n++) {
    const b = botInput(r, me), i: Input = { gas: b.gas > 0 ? 1 : -1, steer: b.steer > 0.25 ? 1 : b.steer < -0.25 ? -1 : 0, drift: b.drift, use: b.use }, c = encode(i);
    assert.deepEqual(decode(c), { ...i, use: !!i.use });
    if (c !== code) { log.push([n, c]); code = c; }
    step(r, { [ME]: i });
  }
  return { log, time: Math.round(me.finish! * 100), place: ranking(r).indexOf(me) + 1 };
}

test("records : le serveur rejoue la course au centième près, garde le meilleur temps, refuse la triche", async (ctx) => {
  const b = { circuit: "neige", car: "toutou", level: "hard", rules: RULES };
  await assert.rejects(startRun({ ...b, rules: 0 }, "s1"), KartError);
  await assert.rejects(startRun({ ...b, car: "toString" }, "s1"), KartError);
  const a = await startRun(b, "s1"), mine = played({ circuit: "neige", car: "toutou", level: "hard", seed: a.seed });
  assert.deepEqual(replay({ circuit: "neige", car: "toutou", level: "hard", seed: a.seed }, mine.log)?.time, mine.time);
  // trop vite envoyé : la course dure plus longtemps que le temps écoulé
  await assert.rejects(finishRun(a.runId, mine.log, { id: "s1" }), /invalide/);
  await assert.rejects(finishRun(a.runId, mine.log, { id: "s1" }), /introuvable/);
  const go = async (sid: string | null) => {
    const s = await startRun(b, sid), p = played({ circuit: "neige", car: "toutou", level: "hard", seed: s.seed }), now = Date.now();
    ctx.mock.method(Date, "now", () => now + 400_000);
    try { return { p, res: await finishRun(s.runId, p.log, sid ? { id: sid } : null) }; } finally { ctx.mock.restoreAll(); }
  };
  const one = await go("s1"), two = await go("s1"), guest = await go(null);
  assert.equal(one.res.time, one.p.time); assert.equal(one.res.place, one.p.place); assert.ok(one.res.record);
  assert.equal(two.res.record, two.p.time < one.p.time);
  assert.equal(guest.res.best, null);
  const list = await times("neige");
  assert.deepEqual(list.map((r) => [r.id, r.time]), [["s1", Math.min(one.p.time, two.p.time)]]);
  const s = await startRun(b, "s1");
  await assert.rejects(finishRun(s.runId, one.p.log, { id: "s2" }), /pas la tienne/);
  await assert.rejects(finishRun(s.runId, [[5, 4], [3, 4]], { id: "s1" }), /invalide/);
  await removeBest("neige", "s1");
  assert.equal((await times("neige")).length, 0);
});

test("classement par circuit : points des 10 premiers, seul ou à plusieurs, comptes supprimés écartés, points perdus si on est dépassé", async () => {
  const { saveTime, ranking: rank, kartStats, deleteKartRecords } = await import("../lib/kart/records.ts");
  const { recordArrival } = await import("../lib/kart/live/record.ts");
  const ids = new Set(Array.from({ length: 12 }, (_, i) => `p${i}`));
  for (const id of [...ids, "parti"]) await saveTime("foret", id, { time: id === "parti" ? 100 : 15000 + Number(id.slice(1)) * 10, lap: 5000, car: "toutou", level: "easy", at: 1 }, id === "p0");
  assert.deepEqual((await rank("foret", ids)).map((r) => r.points), [500, 450, 400, 350, 300, 250, 200, 150, 100, 50, 0, 0]);
  const arrival = { circuit: "foret", car: "traineau" as const, time: 14000, lap: 4600, place: 2, karts: 6, players: 3, room: "Course", helped: false };
  const own = await recordArrival({ ...arrival, id: "p11" });
  assert.ok(own.record && own.registered); assert.equal(own.best, 14000);
  assert.deepEqual((await rank("foret", ids)).slice(0, 2).map((r) => [r.id, r.level, r.points]), [["p11", "multi", 500], ["p0", "easy", 450]]);
  assert.equal((await recordArrival({ ...arrival, id: "p5", helped: true })).record, false, "un robot a aidé : pas de temps");
  assert.equal((await recordArrival({ ...arrival, id: "invite:bob" })).registered, false);
  assert.equal((await rank("foret")).some((r) => r.id === "invite:bob"), false);
  await saveTime("ecole", "p0", { time: 20000, lap: 6000, car: "toutou", level: "hard", at: 2 }, false);
  const st = (await kartStats(ids)).get("p0")!;
  assert.deepEqual([st.pts, st.games, st.wins, st.placed, st.placeSum], [950, 2, 1, 2, 3]);
  await deleteKartRecords("p0");
  assert.equal((await kartStats(ids)).has("p0"), false); assert.equal((await rank("foret")).some((r) => r.id === "p0"), false);
});

test("caractéristiques : 18 points chacun ; turbos, départ, accroche, poids et bonus changent vraiment la conduite", () => {
  for (const v of VEHICLE_IDS) { const m = Object.values(VEHICLES[v].marks); assert.equal(m.reduce((a, b) => a + b), 18, v); assert.ok(m.every((x) => x >= 1 && x <= 5), v); }
  const go = { gas: 1, steer: 0, drift: false }, wide: Track = { ...T, mud: [], bales: [], pads: [], jumps: [], crates: [], samples: T.samples.map((s) => ({ ...s, road: 60, left: 90, right: 90 })) };
  const from = (v: (typeof VEHICLE_IDS)[number], speed: number, set: (k: Race["karts"][number]) => void, seconds: number, input: Input = go) => { const r = solo(v, wide); r.time = 0; const k = put(r, 0, 40, 0, speed); set(k); run(r, seconds, () => input); return k; };
  const boosted = (v: (typeof VEHICLE_IDS)[number]) => from(v, 24, (k) => (k.boost = 1), 0.9).speed / VEHICLES[v].top;
  assert.ok(boosted("bureau") > boosted("canin") + 0.04, "turbo plus fort");
  assert.ok(from("traineau", 0, () => {}, 1).speed > from("bureau", 0, () => {}, 1).speed + 2, "meilleur départ");
  const turned = (v: (typeof VEHICLE_IDS)[number]) => { const k = from(v, 22, () => {}, 0.5, { ...go, steer: 1 }); return Math.abs(k.course - T.samples[40].heading); };
  assert.ok(turned("geometrie") > turned("crayon") * 1.15, "tourne mieux");
  // choc : le lourd bouge moins
  const r = createRace(wide, [{ name: "A", vehicle: "minibus" }, { name: "B", vehicle: "toutou" }]); r.time = 0; const a = put(r, 0, 40, 0, 20), b = put(r, 1, 40, 1.2, 20); step(r, { 0: go, 1: go });
  assert.ok(Math.abs(a.side) < Math.abs(b.side - 1.2), "le plus lourd bouge moins");
  // tirages : un engin varié a plus souvent turbo et bouclier
  const good = (v: (typeof VEHICLE_IDS)[number]) => { let n = 0; for (let seed = 1; seed <= 400; seed++) { const r = createRace(T, [{ name: "A", vehicle: v }], seed * 7919); r.time = 0; const c = r.crates[1], k = put(r, 0, c.at, 0, 0); step(r, { 0: go }); if (k.item === "turbo" || k.item === "shield") n++; } return n / 400; };
  assert.ok(good("cartable") > good("crayon") + 0.08, `${good("cartable")} ${good("crayon")}`);
});

test("un temps fait avec un ancien engin garde son nom, et on ne peut plus le choisir", async () => {
  assert.deepEqual(carOf("tractor"), { name: ["Tracteur", "Tractor"], emoji: "🚜" }); assert.equal(carOf("toutou").emoji, "🐶"); assert.equal(carOf("toString").emoji, "🏁");
  await assert.rejects(startRun({ circuit: "neige", car: "tractor", level: "hard", rules: RULES }, "s1"), KartError);
});
