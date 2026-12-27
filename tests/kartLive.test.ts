import assert from "node:assert/strict";
import { test } from "node:test";
import { NetRace } from "../lib/kart/live/client.ts";
import { KartHub, MAX_STUDENT_ROOMS, shortName } from "../lib/kart/live/hub.ts";
import type { Arrival } from "../lib/kart/live/record.ts";
import { address, NEUTRAL, pack, raceFrom, unpack, type KartStart, type ServerMsg } from "../lib/kart/live/protocol.ts";
import { encode, RULES } from "../lib/kart/race.ts";
import { botInput, step } from "../lib/kart/sim.ts";

type Net = { delay: number; jitter: number };
const arrivals: Arrival[] = [];
/** Un serveur et des joueurs avec une horloge à la main ; chaque message met `delay` + `jitter` ms dans chaque sens, dans l'ordre. */
function world() {
  let now = 0, seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hub = new KartHub({ now: () => now, seed: () => 7, onArrival: async (x) => { arrivals.push(x); return {} as never; } }), wires: { at: number; go: () => void }[] = [];
  const player = (id: string, net: Net = { delay: 0, jitter: 0 }, staff = false) => {
    const got: ServerMsg[] = [], line = () => { let last = 0; return (go: () => void) => { if (!net.delay && !net.jitter) return go(); last = Math.max(last, now + net.delay + rnd() * net.jitter); wires.push({ at: last, go }); }; };
    const down = line(), up = line();
    const p = {
      id, got, net: null as NetRace | null, bytes: 0, drive: true, conn: hub.connect((m) => down(() => p.take(m))),
      take(m: ServerMsg | Uint8Array) {
        if (m instanceof Uint8Array) { p.bytes += m.length; p.net?.snap(m.buffer.slice(m.byteOffset, m.byteOffset + m.byteLength) as ArrayBuffer); return; }
        got.push(m);
        if (m.t === "start") { p.net = new NetRace(m.start, m.start.riders.findIndex((r) => r.id === id), (n, c) => p.send({ t: "in", n, c })); p.send({ t: "ready" }); }
      },
      send: (m: unknown) => { const c = p.conn; up(() => hub.handle(c, m)); },
      last: <T extends ServerMsg["t"]>(t: T) => [...got].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined,
      /** un joueur au clavier : gauche, droite ou rien, comme un vrai */
      frame(dt: number) {
        if (!p.net || !p.drive) return;
        const i = botInput(p.net.race, p.net.race.karts[p.net.me]);
        p.net.frame(dt, encode({ gas: i.gas > 0 ? 1 : -1, steer: i.steer > 0.3 ? 1 : i.steer < -0.3 ? -1 : 0, drift: i.drift, use: !!i.use }));
      },
      hello: () => hub.handle(p.conn, { t: "hello", ticket: "", rules: RULES }, { id, name: `${id} TEST`, staff }),
      back() { p.conn = hub.connect((m) => down(() => p.take(m))); p.hello(); },
    };
    p.hello();
    return p;
  };
  const wait = (ms: number, players: { frame: (dt: number) => void }[] = [], each?: () => void) => {
    for (let t = 0; t < ms; t += 4) {
      now += 4;
      for (let i = 0; i < wires.length; ) if (wires[i].at <= now) wires.splice(i, 1)[0].go(); else i++;
      if (now % 8 === 0) hub.tick();
      if (now % 16 === 0) { for (const p of players) p.frame(0.016); each?.(); }
    }
  };
  return { hub, player, wait };
}
const settle = { delay: 0, jitter: 0 };
const p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? 0;

test("course en ligne : l'état envoyé redonne exactement la même course", () => {
  const start: KartStart = { circuit: "ecole", seed: 3, riders: ["a", "b", "c", null].map((id, i) => ({ id, name: "J" + i, vehicle: "toutou" as const, ...(id ? {} : { skill: 0.94 }) })) };
  const a = raceFrom(start), b = raceFrom(start), bots = b.karts.map((k) => k.bot);
  const go = (r: typeof a) => step(r, Object.fromEntries(r.karts.slice(0, 3).map((k) => [k.id, botInput(r, k)])));
  // (pile au bord de l'herbe, un arrondi peut faire basculer un engin : l'état suivant le corrige ; ici, des moments ordinaires)
  for (const n of [600, 1500, 3000]) {
  while (Math.round((a.time + 3) * 60) < n) go(a);
  const buf = pack(a, n, [1, 2, 3, NEUTRAL]), got = unpack(b, address(buf, -5).buffer as ArrayBuffer, bots);
  assert.ok(buf.length < 620, String(buf.length));
  assert.deepEqual([got.n, got.margin, got.codes], [n, -5, [1, 2, 3, NEUTRAL]]);
  assert.equal(b.drops.length, a.drops.length);
  for (let i = 0; i < 30; i++) { go(a); go(b); }
  a.karts.forEach((k, i) => { const o = b.karts[i]; assert.ok(Math.hypot(k.x - o.x, k.z - o.z) < 0.05, `${i}`); assert.deepEqual([k.at, k.lap, k.item], [o.at, o.lap, o.item]); });
  }
});

test("salle : seul l'hôte règle et lance, à partir de 2 ; robots pour compléter ou non ; 5 salles d'élèves au plus", () => {
  const { hub, player, wait } = world(), a = player("a"), b = player("b");
  a.send({ t: "create" });
  const id = a.last("room")!.room!.id;
  a.send({ t: "start" }); assert.match(a.last("error")!.message, /au moins 2/);
  b.send({ t: "join", room: id.toLowerCase() });
  const cars = a.last("room")!.room!.players.map((p) => p.car); assert.notEqual(cars[0], cars[1]);
  b.send({ t: "setup", circuit: "neige" }); assert.match(b.last("error")!.message, /hôte/);
  b.send({ t: "me", car: "fusée" }); assert.match(b.last("error")!.message, /inconnu/);
  a.send({ t: "setup", circuit: "ecole", bots: false, level: "hard" });
  a.send({ t: "start" });
  assert.deepEqual([b.last("start")!.start.circuit, b.last("start")!.start.riders.length], ["ecole", 2]);
  wait(100); assert.equal(hub.rooms.get(id)!.status, "playing", "tout le monde est prêt");
  const c = player("c"); c.send({ t: "join", room: id }); assert.match(c.last("error")!.message, /commencé/);
  c.send({ t: "create" });
  for (let i = 0; i < MAX_STUDENT_ROOMS - 2; i++) player("e" + i).send({ t: "create" });
  const f = player("f"); f.send({ t: "create" }); assert.match(f.last("error")!.message, /déjà 5 salles/);
  const s = player("prof", settle, true); s.send({ t: "create" }); assert.ok(s.last("room")!.room);
  assert.equal(shortName("Léa MARTIN"), "Léa M.");
});

for (const [name, net] of [["bon wifi", { delay: 15, jitter: 10 }], ["4G", { delay: 45, jitter: 40 }], ["réseau chargé", { delay: 90, jitter: 90 }]] as [string, Net][])
  test(`course à 4 joueurs et 2 robots, ${name} : chacun voit la même course, sans à-coups`, () => {
    const { hub, player, wait } = world(), ps = ["a", "b", "c", "d"].map((x) => player(x, net));
    ps[0].send({ t: "create" }); wait(400);
    const id = ps[0].last("room")!.room!.id;
    ps.slice(1).forEach((p) => p.send({ t: "join", room: id })); wait(400);
    ps[0].send({ t: "setup", circuit: "ecole" }); ps[0].send({ t: "start" });
    wait(230_000, ps);
    const over = ps.map((p) => p.last("over")!.result);
    assert.equal(over[0].length, 6);
    assert.ok(over[0].filter((r) => !r.bot).every((r) => r.time && r.time > 11000 && r.time < 22000), JSON.stringify(over[0]));
    for (const o of over) assert.deepEqual(o, over[0]);
    const mine = ps.flatMap((p) => p.net!.stats.mine), others = ps.flatMap((p) => p.net!.stats.others), big = mine.filter((x) => x > 1).length / mine.length;
    console.log(`${name} : mon engin 95 % < ${(p95(mine) * 100).toFixed(0)} cm (${(big * 100).toFixed(1)} % > 1 m), les autres 95 % < ${(p95(others) * 100).toFixed(0)} cm, avance ${ps[0].net!.stats.lead} pas, ${(ps[0].bytes / 200 / 1024).toFixed(1)} Ko/s, recalages ${ps.map((p) => p.net!.stats.resync)}`);
    assert.ok(p95(mine) < 0.35 && p95(others) < 1.5 && big < 0.03);
    assert.ok(ps.every((p) => p.net!.stats.resync <= 2));
    const came = arrivals.slice(-4); assert.deepEqual(new Set(came.map((x) => x.id)).size, 4);
    for (const x of came) { const r = hub.rooms.get(id)!.result!.find((o) => o.name.startsWith(x.id))!; assert.deepEqual([x.time, x.lap, x.helped, x.players, x.karts], [r.time, r.lap, false, 4, 6]); assert.equal(hub.rooms.get(id)!.result!.indexOf(r) + 1, x.place); }
    ps[0].send({ t: "again" }); wait(400); assert.equal(hub.rooms.get(id)!.status, "lobby");
  });

test("joueur coupé : un robot prend le volant, il le reprend en revenant ; parti pour de bon : la course continue et finit", () => {
  const { hub, player, wait } = world(), a = player("a"), b = player("b"), c = player("c");
  a.send({ t: "create" }); const id = a.last("room")!.room!.id; b.send({ t: "join", room: id }); c.send({ t: "join", room: id }); a.send({ t: "start" });
  arrivals.length = 0;
  const room = hub.rooms.get(id)!, kart = (p: typeof a) => room.race!.karts[p.net!.me];
  wait(20_000, [a, b, c]);
  const kb = kart(b), kc = kart(c), before = kb.at;
  hub.disconnect(b.conn); wait(8000, [a, c]);
  assert.ok(kb.bot && kb.at > before + 20, "le robot roule");
  b.back(); wait(500, [a, b, c]);
  assert.equal(kb.bot, null); assert.ok(b.net!.now > room.step, "il a repris en avance sur le serveur");
  wait(4000, [a, b]); assert.ok(kc.bot, "joueur muet (téléphone en veille) : robot"); wait(500, [a, b, c]); assert.equal(kc.bot, null);
  c.send({ t: "leave" }); assert.equal(c.last("room")!.room, null); assert.equal(room.seats.find((s) => s.id === "c"), undefined);
  a.send({ t: "leave" }); assert.equal(b.last("room")!.room!.players.find((p) => p.host)!.id, "b", "l'hôte change");
  wait(190_000, [b]);
  assert.equal(room.status, "over"); assert.ok(b.last("over")!.result.find((r) => r.name === "b T.")!.time);
  assert.deepEqual(arrivals.map((x) => [x.id, x.helped]), [["b", true]], "un robot a conduit pour b : temps non compté ; ceux qui sont partis n'ont rien");
  b.send({ t: "leave" }); assert.equal(hub.rooms.size, 0);
});

test("commandes : un appui bref arrivé en retard compte, une commande trop en avance ou bizarre est refusée", () => {
  const { hub, player, wait } = world(), a = player("a"), b = player("b");
  a.send({ t: "create" }); const id = a.last("room")!.room!.id; b.send({ t: "join", room: id }); a.send({ t: "start" });
  a.drive = b.drive = false;
  wait(4000); const room = hub.rooms.get(id)!, seat = room.seats[0], n = room.step;
  for (const m of [{ n: n + 500, c: 5 }, { n, c: 99 }, { n: "x", c: 5 }, { n, c: 1.5 }]) a.send({ t: "in", ...m });
  assert.equal(seat.queue.length, 0);
  room.race!.karts[seat.kart].item = "shield"; a.send({ t: "in", n: n - 5, c: 22 }); a.send({ t: "in", n: n - 4, c: 4 }); wait(100);
  assert.ok(room.race!.karts[seat.kart].shield > 7);
});

test("une page restée ouverte sur l'ancienne version est invitée à recharger", () => {
  const { hub } = world(), got: ServerMsg[] = [], c = hub.connect((m) => { if (!(m instanceof Uint8Array)) got.push(m); });
  hub.handle(c, { t: "hello", ticket: "" }, { id: "z", name: "Z", staff: false });
  hub.handle(c, { t: "create" });
  assert.deepEqual(got.map((m) => m.t), ["error", "error"]); assert.match((got[0] as { message: string }).message, /recharge la page/);
});
