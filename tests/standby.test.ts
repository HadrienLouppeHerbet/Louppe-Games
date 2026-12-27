import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { kv } from "../lib/store.ts";
import { ABSENT_MS, BACK_MS, standbyView } from "../lib/standby.ts";
import { goneFrom } from "../lib/rooms.ts";
import type { GameDef } from "../lib/gameApi.ts";
import { affreuxGame } from "../lib/affreux/game.ts";
import { alerteGame } from "../lib/alerte/game.ts";
import { alpageGame } from "../lib/alpage/game.ts";
import { presidentGame } from "../lib/president/game.ts";
import { rummyGame } from "../lib/rummy/game.ts";
import { ruralGame } from "../lib/rural/game.ts";
import { sillonsGame } from "../lib/sillons/game.ts";
import { tarotGame } from "../lib/tarot/game.ts";
import { trainGame } from "../lib/train/game.ts";
import { veilleursGame } from "../lib/veilleurs/game.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const GAMES: [string, GameDef<any>, number][] = [
  ["affreux", affreuxGame, 2], ["alerte", alerteGame, 2], ["alpage", alpageGame, 2], ["president", presidentGame, 3], ["rummy", rummyGame, 2],
  ["rural", ruralGame, 2], ["sillons", sillonsGame, 2], ["tarot", tarotGame, 2], ["train", trainGame, 3], ["veilleurs", veilleursGame, 2],
];
const NAMES = ["Ana UN", "Bob DEUX", "Cléo TROIS", "Dan QUATRE", "Eve CINQ", "Fay SIX", "Gus SEPT", "Hal HUIT", "Ida NEUF"];
type V = { pid: string; token: string };

async function table(g: GameDef<any>, n: number, more: object = {}) {
  const r = g.create({ autoStart: false, maxPlayers: Math.max(n, 3), speed: "normal", teams: 2, ...more }, "Essai");
  const who: V[] = NAMES.slice(0, n).map((name) => { const p = g.join(r, name); return { pid: p.id, token: p.token }; });
  if (r.phase === "lobby") g.adminActions.start(r, {});
  await g.repo.saveRoom(r);
  return { id: r.id as string, who };
}
/** Avance l'horloge de `ms`, les joueurs `there` ayant leur écran ouvert (une demande toutes les 2,5 s). */
async function live(t: TestContext, g: GameDef<any>, id: string, there: V[], ms: number) {
  for (let left = ms; left > 0; left -= 2500) {
    t.mock.timers.tick(Math.min(left, 2500));
    for (const v of there) await g.repo.readRoom(id, v);
    if (!there.length) await g.repo.readRoom(id);
  }
  return (await kv.get<any>(`${g.repo.prefix}:room:${id}`))!;
}
/** Ce que le jeu ferait avancer : tout sauf les heures et la pause. */
const state = (r: any) => {
  const { standby, updatedAt, actBy, deadline, turnAt, lastActionAt, phaseEndsAt, nextAt, timer, ...rest } = r;
  return JSON.stringify(rest);
};
/** Continue jusqu'à ce que la partie n'attende plus que les partants. */
async function until(t: TestContext, g: GameDef<any>, id: string, there: V[], ok: (r: any) => boolean) {
  let r: any;
  for (let i = 0; i < 400; i++) if (ok((r = await live(t, g, id, there, 2500)))) return r;
  throw new Error("jamais atteint");
}

for (const [slug, g, n] of GAMES)
  test(`${slug} : un joueur parti met la partie en pause, le jeu ne joue pas pour lui`, async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
    const { id, who } = await table(g, n);
    await live(t, g, id, who, 5000);
    // Ana ferme l'application ; les autres restent
    const others = who.slice(1);
    const held = await until(t, g, id, others, (r) => !!r.standby);
    assert.deepEqual(held.standby.ids, [who[0].pid]);
    const later = await live(t, g, id, others, 20 * 60_000);
    assert.equal(state(later), state(held), "rien n'a bougé en 20 minutes");
    assert.ok(!later.players.some((p: any) => p.bot));
    const view: any = standbyView(later, g.view(later, who[1].pid, false) as object);
    assert.deepEqual(view.standby, ["Ana UN"]);
    assert.ok(!view.actBy && !view.turnEndsAt && !view.deadline && !view.timer?.endsAt);
    // elle revient : la partie reprend, avec du temps pour jouer
    const back = await live(t, g, id, who, 2500);
    assert.equal(back.standby, null);
    assert.equal(state({ ...back, players: 0 }), state({ ...later, players: 0 }));
    const soon = await live(t, g, id, who, BACK_MS - 5000);
    assert.equal(soon.phase, back.phase);
    assert.equal(soon.standby, null);
  });

test("tout le monde parti, même sans que personne ne regarde : à leur retour rien n'a été joué", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  for (const [slug, g, n] of GAMES) {
    const { id, who } = await table(g, n);
    const a = await live(t, g, id, who, 5000);
    t.mock.timers.tick(60 * 60_000);
    // l'un puis l'autre reviennent
    await g.repo.readRoom(id, who[1]);
    await g.repo.readRoom(id, who[0]);
    const b = await live(t, g, id, who, 5000);
    assert.equal(b.standby ?? null, null, slug);
    assert.equal(b.phase, a.phase, slug);
    assert.ok(!b.players.some((p: any) => p.away), slug);
    if ("order" in b && "turnIdx" in b) assert.equal(b.turnIdx, a.turnIdx, slug);
  }
});

test("parti juste avant la fin de son temps : le jeu ne joue pas non plus", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const { id, who } = await table(rummyGame, 2);
  const r0 = await live(t, rummyGame, id, who, 2500);
  const cur = who.findIndex((v) => v.pid === r0.order[r0.turnIdx]);
  await live(t, rummyGame, id, who, 70_000); // il lui reste moins de 5 s
  const r = await live(t, rummyGame, id, [who[1 - cur]], 60_000);
  assert.equal(r.turnIdx, r0.turnIdx);
  assert.deepEqual(r.standby.ids, [who[cur].pid]);
});

test("présent mais trop lent : le tempo de la salle s'applique comme avant", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const { id, who } = await table(rummyGame, 2);
  const r0 = await live(t, rummyGame, id, who, 2500);
  const r = await live(t, rummyGame, id, who, 80_000);
  assert.notEqual(r.turnIdx, r0.turnIdx);
});

test("ce n'est pas au tour de l'absent : les autres continuent ; retiré par l'hôte : la partie repart", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const { id, who } = await table(rummyGame, 3);
  const r0 = await live(t, rummyGame, id, who, 2500);
  const next = r0.order[(r0.turnIdx + 1) % 3], there = who.filter((v) => v.pid !== next);
  const a = await live(t, rummyGame, id, there, ABSENT_MS + 10_000);
  assert.ok(!a.standby);
  await until(t, rummyGame, id, there, (r) => !!r.standby);
  await live(t, rummyGame, id, there, 10 * 60_000);
  const { room } = await rummyGame.repo.mutateRoom(id, (r) => rummyGame.adminActions.kick(r, { target: next }), there[0]);
  assert.equal((room as any).standby, null);
  const at = Date.now();
  assert.ok(Math.abs((room as any).turnAt - at) < 1000, "temps du suivant : à partir de maintenant");
});

test("alarme de l'écran de classe : l'élève parti est signalé, puis plus à son retour ni après la fin", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const { id, who } = await table(trainGame, 9, { maxPlayers: 9 });
  await live(t, trainGame, id, who, 5000);
  assert.deepEqual(await goneFrom("train", id), []);
  await live(t, trainGame, id, who.slice(1), 15_000);
  assert.deepEqual(await goneFrom("train", id), [{ id: who[0].pid, name: "Ana UN" }]);
  await live(t, trainGame, id, who, 2500);
  assert.deepEqual(await goneFrom("train", id), []);
  await trainGame.repo.mutateRoom(id, (r) => { r.phase = "end"; });
  t.mock.timers.tick(60_000);
  assert.deepEqual(await goneFrom("train", id), []);
});

test("grande partie en classe (plus de 8 joueurs) : un téléphone en veille ne bloque pas tout le monde", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const { id, who } = await table(trainGame, 9, { maxPlayers: 9 });
  const r = await live(t, trainGame, id, who.slice(1), 90_000);
  assert.ok(!r.standby);
  assert.notEqual(r.phase, "planning");
});
