import assert from "node:assert/strict";
import { test } from "node:test";
import { alone, stepMs, tempoIds, tempoText, turnMs, untimed } from "../lib/timer.ts";
import * as president from "../lib/president/logic.ts";
import * as sillons from "../lib/sillons/logic.ts";
import * as tarot from "../lib/tarot/logic.ts";
import * as alpage from "../lib/alpage/logic.ts";
import * as rummy from "../lib/rummy/logic.ts";
import * as train from "../lib/train/logic.ts";
import * as rural from "../lib/rural/logic.ts";
import * as chess from "../lib/chess/logic.ts";
import { ruralGame } from "../lib/rural/game.ts";
import { trainGame } from "../lib/train/game.ts";

const HOUR = 3_600_000;
type R = { players: { id: string; bot?: boolean; away?: boolean }[]; phase: string };

test("tempo : durées, seul contre des robots, sans limite", () => {
  const two = { players: [{}, {}] }, one = { players: [{}, { bot: true }] };
  assert.deepEqual([untimed(two), untimed(one), untimed({ ...two, speed: "libre" })], [false, true, true]);
  assert.ok(alone(one) && !alone(two));
  assert.deepEqual((["rapide", "normal", "lent"] as const).map((speed) => turnMs({ ...two, speed }, 25_000)), [15_000, 25_000, 40_000]);
  assert.equal(stepMs(75, "rapide"), 45_000);
  assert.equal(tempoText("alpage", "lent")[0], "3 min par tour");
  assert.equal(tempoText("tarot", "libre")[0], "");
  assert.ok(!tempoIds("rural").includes("libre") && tempoIds("president").includes("libre"));
});

/** Le joueur a la main : une heure passe, la partie l'attend toujours. */
function waits(r: R, advance: (now: number) => boolean, mine: () => boolean) {
  let now = Date.now();
  for (let i = 0; i < 3000 && !mine(); i++) advance((now += 1000));
  assert.ok(mine(), "le joueur a la main");
  const before = JSON.stringify(r);
  assert.equal(advance(now + HOUR), false);
  assert.equal(JSON.stringify(r), before);
}

test("seul contre des robots : aucun jeu ne joue à la place du joueur", () => {
  const p = president.createSolo("Ana", 3);
  waits(p.room, (n) => president.advance(p.room, n), () => p.room.phase === "play" && president.currentId(p.room) === p.me.id && president.options(p.room, p.room.players.find((x) => x.id === p.me.id)!.hand).length > 0);
  assert.equal(president.viewFor(p.room, p.me.id, false).actBy, null);
  const s = sillons.createSolo("Ana", 500);
  waits(s.room, (n) => sillons.advance(s.room, n), () => s.room.phase === "play" && sillons.currentId(s.room) === s.me.id);
  assert.equal(sillons.viewFor(s.room, s.me.id, false).actBy, null);
  const t = tarot.createSolo("Ana", 5);
  waits(t.room, (n) => tarot.advance(t.room, n), () => tarot.currentId(t.room) === t.me.id);
  const tv = tarot.viewFor(t.room, t.me.id, false);
  assert.deepEqual([tv.turnEndsAt, tv.deadline], [null, null]);
  const a = alpage.createSolo("Ana", 8);
  waits(a.room, (n) => alpage.advance(a.room, n), () => alpage.currentId(a.room) === a.me.id);
  assert.equal(alpage.viewFor(a.room, a.me.id, false).actBy, null);
  const f = rummy.createSolo("Ana", 3);
  waits(f.room, (n) => rummy.advance(f.room, n), () => rummy.currentId(f.room) === f.me.id);
});

test("Five Crowns : à deux, le tour est joué après le temps du tempo ; « sans limite » attend", () => {
  for (const [speed, ms] of [["rapide", 45_000], ["normal", 75_000], ["libre", null]] as const) {
    const r = rummy.createRoom({ name: "T", maxPlayers: 2, rounds: 3, speed });
    rummy.join(r, "Ana"); rummy.join(r, "Bob");
    const id = rummy.currentId(r)!, t0 = r.turnAt!;
    assert.equal(rummy.turnEnd(r), ms === null ? null : t0 + ms);
    if (ms === null) { assert.equal(rummy.advance(r, t0 + HOUR), false); continue; }
    assert.equal(rummy.advance(r, t0 + ms - 1), false);
    for (let i = 0; i < 4 && rummy.currentId(r) === id; i++) rummy.advance(r, t0 + ms + i * 5000);
    assert.notEqual(rummy.currentId(r), id);
    const p = r.players.find((x) => x.id === id)!;
    assert.ok(p.away);
    rummy.back(r, id);
    assert.ok(!p.away);
  }
});

test("Président, Mille Sillons, Tarot, Alpage : le tempo change le temps du tour", () => {
  const mk = { president, sillons, alpage };
  for (const [name, g] of Object.entries(mk)) {
    const spans = (["rapide", "normal", "lent", "libre"] as const).map((speed) => {
      const r = g.createRoom({ name: "T", maxPlayers: 3, speed });
      for (const n of ["Ana", "Bob", "Cléo"]) g.join(r as never, n);
      const v = g.viewFor(r as never, null as never, false) as unknown as { actBy: number | null };
      return v.actBy === null ? null : Math.round((v.actBy - r.lastActionAt!) / 1000);
    });
    assert.equal(spans[3], null, name);
    assert.ok(spans[0]! < spans[1]! && spans[1]! < spans[2]!, `${name} ${spans}`);
  }
  const t = tarot.createRoom({ name: "T", maxPlayers: 2, speed: "libre" });
  tarot.join(t, "Ana"); tarot.join(t, "Bob");
  assert.equal(t.deadline, null);
  assert.equal(tarot.advance(t, Date.now() + HOUR), false);
});

test("Mille Sillons seul : le jeu attend « Riposte » ou « Laisser passer »", () => {
  const { room: r, me } = sillons.createSolo("Ana", 500);
  const bot = r.players.find((p) => p.bot)!, moi = r.players.find((p) => p.id === me.id)!;
  const now = Date.now(), id = (k: string) => Array.from({ length: 106 }, (_, c) => c).find((c) => sillons.kindOf(c) === k)!;
  // un robot crève le pneu de l'élève, qui roule ; `card` : la seule carte en main de l'élève
  const attacked = (card: string) => {
    const c = structuredClone(r), b = c.players.find((p) => p.id === bot.id)!, m = c.players.find((p) => p.id === moi.id)!;
    c.turnIdx = c.order.indexOf(b.id);
    b.hand = [id("tire")];
    m.hand = [id(card)];
    m.stop = null;
    sillons.play(c, b.id, id("tire"), m.id, now);
    assert.equal(c.phase, "riposte");
    return c;
  };
  const c = attacked("solid");
  assert.ok(sillons.viewFor(c, me.id, false).me!.riposte);
  assert.equal(c.phaseEndsAt, null);
  assert.equal(sillons.advance(c, now + HOUR), false);
  assert.throws(() => sillons.letPass(c, bot.id, now), /Trop tard/);
  sillons.letPass(c, me.id, now + HOUR);
  assert.equal(c.phase, "play");
  // sans l'atout : rien à décider, la partie reprend vite
  const d = attacked("25");
  assert.equal(d.phaseEndsAt, now + 2500);
  assert.throws(() => sillons.letPass(d, me.id, now), /Trop tard/);
});

test("tempo verrouillé : plus d'action pour le changer", () => {
  for (const g of [ruralGame, trainGame]) {
    assert.ok(!("speed" in g.adminActions));
    assert.ok(!g.hostActions!.includes("speed"));
  }
  const r = rural.createRoom({ name: "R", maxPlayers: 8, teams: 2, rounds: 4, speed: "lent" });
  rural.setSettings(r, { speed: "rapide" } as never);
  assert.equal(r.settings.speed, "lent");
  assert.equal(rural.createRoom({ name: "R", maxPlayers: 8, teams: 2, rounds: 4, speed: "libre" }).settings.speed, "normal");
});

test("Dernier Wagon et Rural Empire : un élève seul avec des robots n'a pas de chrono", () => {
  const w = train.createRoom({ name: "W", maxPlayers: 3, autoStart: false });
  train.join(w, "Ana");
  train.startWithBots(w);
  train.advance(w, Date.now());
  assert.ok(!w.timer);
  const r = rural.createRoom({ name: "R", maxPlayers: 6, teams: 2, rounds: 4 });
  const me = rural.join(r, "Ana");
  rural.startWithBots(r);
  rural.advance(r, Date.now());
  assert.ok(!r.timer);
  const phase = r.phase;
  rural.soloNext(r, me.id);
  assert.notEqual(r.phase, phase);
  const two = rural.createRoom({ name: "R", maxPlayers: 6, teams: 2, rounds: 4 });
  const ana = rural.join(two, "Ana"); rural.join(two, "Bob");
  rural.startWithBots(two);
  assert.throws(() => rural.soloNext(two, ana.id));
});

test("Échecs : temps par joueur, défaite au temps, nulle si l'adversaire n'a que son roi", () => {
  const r = { ...chess.createRoom("E"), speed: "rapide" as const };
  chess.join(r, "Ana"); chess.join(r, "Bob");
  const t0 = r.startedAt!;
  assert.deepEqual(chess.timeLeft(r, t0 + 60_000), [240_000, 300_000]);
  assert.equal(chess.flagFall(r, t0 + 299_000), false);
  const bare = structuredClone(r);
  bare.fen = "4k3/8/8/8/8/8/8/4KQ2 w - - 0 1";
  assert.ok(chess.flagFall(r, t0 + 300_000));
  assert.equal(r.winner, r.players[1].id);
  assert.equal(chess.timeLeft(r)![0], 0);
  assert.ok(chess.flagFall(bare, t0 + 300_000));
  assert.equal(bare.winner, null);
  for (const speed of ["libre", undefined] as const) {
    const free = { ...chess.createRoom("E"), speed };
    chess.join(free, "Ana"); chess.join(free, "Bob");
    assert.equal(chess.timeLeft(free, t0 + HOUR), null);
    assert.equal(chess.flagFall(free, t0 + HOUR), false);
  }
});
