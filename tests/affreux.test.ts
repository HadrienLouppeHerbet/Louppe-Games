import assert from "node:assert/strict";
import { test } from "node:test";
import { act, advance, ARMY, AWAY_MS, back, BOT_DELAY_MS, botStep, cardOf, CATCH, choose, copiesOf, createRoom, createSolo, currentId, DATA, endTurn, go, HAND, hintFor, hunters, join, kick, light, LIGHT, pestTargets, pick, progress, replaySolo, RICH, skipBots, startGame, TURN_MS, viewFor, VILLAINS, type Player, type Room, type VillainId } from "../lib/affreux/logic.ts";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Table lancée ; le premier à jouer a le premier méchant de la liste. */
function table(vs: VillainId[], seed = 1, speed?: string) {
  const R = rng(seed), r = createRoom({ name: "T", maxPlayers: vs.length, autoStart: false, speed });
  for (let i = 0; i < vs.length; i++) join(r, ["Ana", "Bob", "Cléo"][i], R);
  startGame(r, R, 0);
  while (r.phase === "pick") pick(r, currentId(r)!, vs[r.turnIdx], 0, R);
  r.order = vs.map((v) => r.players.find((p) => p.villain === v)!.id);
  return r;
}
const P = (r: Room, v: VillainId): Player => r.players.find((p) => p.villain === v)!;
const slotOf = (v: VillainId, s: number, k: string) => DATA[v].spots[s].slots.indexOf(k as never);

test("données : 6 méchants, 16 actions chacun, les mêmes pour tous sauf les pièces", () => {
  for (const v of VILLAINS) {
    const all = DATA[v].spots.flatMap((s) => s.slots);
    for (const [k, n] of [["play", 5], ["pest", 2], ["fight", 2], ["throw", 2], ["move", 1]] as const) assert.equal(all.filter((x) => x === k).length, n, `${v} ${k}`);
    if (v === "witch" || v === "prof") assert.equal(Object.values(DATA[v].cards).filter((c) => c.type === "goal").length, 4);
    assert.ok(copiesOf(v).cards >= 24);
  }
});

test("début : chacun choisit un méchant différent, 4 cartes, 1, 2 puis 3 pièces", () => {
  const r = createRoom({ name: "T", maxPlayers: 3 });
  for (const n of ["Ana", "Bob", "Cléo"]) join(r, n);
  assert.equal(r.phase, "pick");
  const [a, b] = r.order;
  assert.throws(() => pick(r, b, "witch"), /pas à toi/);
  pick(r, a, "witch");
  assert.throws(() => pick(r, b, "witch"), /déjà pris/);
  assert.throws(() => pick(r, b, "x"), /inconnu/);
  pick(r, b, "baron");
  pick(r, currentId(r)!, "prof");
  assert.equal(r.phase, "play");
  assert.deepEqual(r.order.map((id) => r.players.find((p) => p.id === id)!.coins), [1, 2, 3]);
  assert.ok(r.players.every((p) => p.hand.length === HAND));
});

test("tour : changer de lieu, chaque action une fois, main complétée", () => {
  const r = table(["witch", "baron"]), w = P(r, "witch");
  assert.throws(() => act(r, w.id, 0), /Va d'abord/);
  assert.throws(() => go(r, P(r, "baron").id, 1), /pas ton tour/);
  go(r, w.id, 2);
  assert.throws(() => go(r, w.id, 1), /déjà changé/);
  const c = w.coins;
  act(r, w.id, slotOf("witch", 2, "c3"));
  assert.equal(w.coins, c + 3);
  assert.throws(() => act(r, w.id, 0), /déjà fait/);
  w.hand = ["toad.0", "bat.0", "gold.0", "onion.0"];
  act(r, w.id, slotOf("witch", 2, "play"), { card: "toad.0", spot: 0 });
  assert.deepEqual([w.spots[0].allies, w.coins, w.hand.length], [["toad.0"], c + 2, 3]);
  endTurn(r, w.id);
  assert.equal(w.hand.length, HAND);
  assert.equal(currentId(r), P(r, "baron").id);
  go(r, P(r, "baron").id, 0);
  endTurn(r, P(r, "baron").id);
  assert.throws(() => go(r, w.id, 2), /changer de lieu/);
});

test("embêter : 2 cartes vues par un seul joueur, le gêneur cache 2 actions ; chassé, il quitte la partie", () => {
  const r = table(["witch", "baron", "prof"]), w = P(r, "witch"), b = P(r, "baron");
  go(r, w.id, 1);
  b.pestDeck = ["pig.0", "hunter.0", "tax.0"];
  act(r, w.id, slotOf("witch", 1, "pest"), { target: b.id });
  assert.deepEqual(viewFor(r, w.id, false).me!.pending!.cards, ["pig.0", "hunter.0"]);
  assert.equal(viewFor(r, b.id, false).me!.pending, null);
  assert.ok(!JSON.stringify(viewFor(r, b.id, false)).includes("hunter.0"));
  assert.throws(() => endTurn(r, w.id), /Choisis d'abord/);
  assert.throws(() => choose(r, w.id, "tax.0", 0), /une des cartes/);
  choose(r, w.id, "pig.0", 0);
  assert.deepEqual(b.spots[0].pests, ["pig.0"]);
  assert.deepEqual(b.pestTrash, ["hunter.0"]);
  endTurn(r, w.id);
  // celui qui vient d'être embêté ne peut pas l'être tout de suite
  assert.deepEqual(pestTargets(r, P(r, "prof").id), [w.id]);
  go(r, b.id, 0);
  assert.throws(() => act(r, b.id, 0, { card: b.hand[0], spot: 0 }), /cache cette action/);
  const f = slotOf("baron", 0, "fight");
  assert.throws(() => act(r, b.id, f, { pest: "pig.0" }), /pas assez forts/);
  b.spots[0].allies = ["bull.0", "rat.0", "fox.0", "rat.1"];
  assert.equal(hunters(b, 0, "pig.0")!.reduce((n, c) => n + cardOf("baron", c).str, 0), 2);
  act(r, b.id, f, { pest: "pig.0" });
  assert.ok(!b.spots[0].pests.length && !b.pestDeck.includes("pig.0") && !b.pestTrash.includes("pig.0"));
});

test("mauvais tours et cartes spéciales", () => {
  const r = table(["prof", "witch"]), p = P(r, "prof"), w = P(r, "witch");
  w.coins = 2;
  w.spots[2].allies = ["toad.0", "ogre.0"];
  for (const [i, card] of ["tax.0", "panic.0"].entries()) {
    go(r, p.id, i ? 3 : 1);
    w.pestDeck = [card, "scout.0", "scout.1"];
    act(r, p.id, slotOf("prof", i ? 3 : 1, "pest"), { target: w.id });
    if (i) assert.throws(() => choose(r, p.id, card, 0), /il y a un sbire/);
    choose(r, p.id, card, 2);
    endTurn(r, p.id);
    go(r, w.id, i ? 1 : 0);
    if (!i) endTurn(r, w.id);
  }
  assert.equal(w.coins, 0);
  assert.deepEqual(w.spots[2].allies, ["toad.0"]);
  w.coins = 3;
  w.hand = ["gold.0", "broom.0", "idea.0"];
  w.spots[3].pests = ["knight.0", "scout.0"];
  act(r, w.id, 0, { card: "gold.0" });
  assert.equal(w.coins, 6);
  assert.throws(() => act(r, w.id, 1, { card: "broom.0", pest: "knight.0" }), /force 3 ou moins/);
  act(r, w.id, 1, { card: "broom.0", pest: "scout.0" });
  assert.deepEqual([w.spots[3].pests, w.coins], [["knight.0"], 4]);
});

test("buts : sorcière et baron au début de leur tour, professeur en allumant le robot", () => {
  const win = (v: VillainId, set: (p: Player) => void) => {
    const o: VillainId = v === "baron" ? "witch" : "baron", r = table([o, v]);
    set(P(r, v));
    go(r, P(r, o).id, 0);
    endTurn(r, P(r, o).id);
    return r;
  };
  const potion = (p: Player) => ["onion", "slime", "shroom", "sock"].forEach((k, i) => (p.spots[i].goals = [`${k}.0`]));
  assert.deepEqual(win("witch", potion).phase, "end");
  assert.equal(win("witch", (p) => { potion(p); p.spots[2].pests = ["scout.0"]; }).phase, "play");
  const pack = (p: Player) => p.spots.forEach((s, i) => (s.allies = [["wolf.0"], ["wolf.1"], ["boar.0"], ["fox.0", "rat.0"]][i]));
  assert.equal(win("baron", pack).phase, "end");
  const r = win("prof", (p) => { p.spots[0].goals = ["legs.0", "body.0", "arms.0", "head.0"]; p.coins = LIGHT; });
  const p = P(r, "prof");
  assert.equal(r.phase, "play");
  go(r, p.id, 0);
  assert.throws(() => light(r, p.id), /pas prêt/);
  p.at = 1;
  p.spots[1].pests = ["kid.0"];
  assert.throws(() => light(r, p.id), /pas prêt/);
  p.spots[1].pests = [];
  light(r, p.id);
  assert.deepEqual([r.phase, r.winners], ["end", [p.id]]);
});

test("buts : pas deux fois la même carte, ni avec un gêneur dans le lieu", () => {
  const r = table(["witch", "baron"]), w = P(r, "witch");
  go(r, w.id, 1);
  w.coins = 20;
  w.hand = ["onion.0", "onion.1", "sock.0"];
  w.spots[3].pests = ["scout.0"];
  assert.throws(() => act(r, w.id, 0, { card: "sock.0" }), /empêche/);
  act(r, w.id, 0, { card: "onion.0" });
  assert.throws(() => act(r, w.id, 1, { card: "onion.1" }), /déjà posé/);
  assert.equal(progress(w), 1);
});

test("absent : le jeu finit son tour, puis joue vite jusqu'à son retour ; remplacé par un robot", () => {
  const r = table(["witch", "baron"], 3, "normal");
  const a = currentId(r)!, p = r.players.find((x) => x.id === a)!;
  assert.equal(advance(r, TURN_MS - 1), false);
  assert.ok(advance(r, TURN_MS, rng(1)));
  assert.ok(p.away);
  assert.notEqual(currentId(r), a);
  advance(r, TURN_MS * 2, rng(2));
  assert.equal(r.actBy, TURN_MS * 2 + AWAY_MS);
  back(r, a, TURN_MS * 2);
  assert.equal(r.actBy, TURN_MS * 3);
  kick(r, a);
  assert.ok(p.bot && p.villain);
});

test("solo : le jeu attend l'élève ; rejouer seulement à la fin", () => {
  const { room: r, me } = createSolo("Ana TEST", 1);
  assert.equal(r.players.length, 2);
  assert.equal(currentId(r), me.id);
  assert.equal(advance(r, Date.now() + 1e8), false);
  pick(r, me.id, "prof");
  let now = Date.now();
  for (let i = 0; i < 200 && currentId(r) !== me.id; i++) advance(r, (now += BOT_DELAY_MS));
  assert.equal(currentId(r), me.id);
  assert.equal(advance(r, now + 1e8), false);
  assert.throws(() => replaySolo(r, me.id), /pas terminée/);
  assert.equal(viewFor(r, me.id, false).actBy, null);
});

test("pirate et extraterrestre : but vérifié au début de leur tour", () => {
  const win = (v: VillainId, set: (p: Player) => void) => {
    const r = table(["witch", v]);
    set(P(r, v));
    go(r, P(r, "witch").id, 0);
    endTurn(r, P(r, "witch").id);
    return r.phase;
  };
  assert.equal(win("pirate", (p) => (p.coins = RICH)), "end");
  assert.equal(win("pirate", (p) => (p.coins = RICH - 1)), "play");
  assert.equal(win("pirate", (p) => { p.coins = RICH; p.spots[3].pests = ["sailor.0"]; }), "play");
  // 5 monstres à 4 de force = 20 ; un chien de garde en retire 2, une agente 5
  const crew = ["eyes.0", "eyes.1", "eyes.2", "grey.0", "grey.1", "grey.2"];
  assert.equal(ARMY, 18);
  assert.equal(win("alien", (p) => (p.spots[0].allies = [...crew])), "end");
  assert.equal(win("alien", (p) => (p.spots[1].allies = [...crew])), "play");
  assert.equal(win("alien", (p) => { p.spots[0].allies = [...crew]; p.spots[0].pests = ["agent.0"]; }), "play");
  assert.equal(win("alien", (p) => { p.spots[0].allies = [...crew, "cow.0"]; p.spots[0].pests = ["hound.0"]; }), "end");
});

test("comtesse : elle invite un visiteur ; au dernier chassé, elle gagne tout de suite", () => {
  const r = table(["vampire", "witch"]), p = P(r, "vampire");
  go(r, p.id, 0);
  p.coins = 10;
  p.hand = ["invite.0", "spider.0"];
  const before = p.pestDeck.length;
  assert.throws(() => act(r, p.id, 0, { card: "invite.0" }), /lieu/);
  act(r, p.id, 0, { card: "invite.0", spot: 2 });
  assert.deepEqual([p.spots[2].pests.length, p.pestDeck.length], [1, before - 1]);
  p.spots[2].allies = ["gargoyle.0"];
  p.caught = CATCH - 1;
  act(r, p.id, slotOf("vampire", 0, "fight"), { pest: p.spots[2].pests[0] });
  assert.deepEqual([r.phase, r.winners], ["end", [p.id]]);
});

test("conseil : seulement pour celui qui joue ; le suivre est toujours permis et mène à la fin", () => {
  for (let g = 0; g < 12; g++) {
    const r = table(["witch", "baron", "prof"], g + 50);
    let n = 0;
    while (r.phase === "play") {
      const id = currentId(r)!, h = hintFor(r, id)!;
      assert.equal(hintFor(r, r.players.find((p) => p.id !== id)!.id), null);
      if (r.pending) choose(r, id, h.card, h.spot);
      else if (!r.moved) go(r, id, h.spot);
      else if (h.light) light(r, id);
      else if (h.end) endTurn(r, id);
      else act(r, id, h.slot, h, 0, rng(n));
      // deux joueurs prudents peuvent se neutraliser : on s'arrête après un long moment
      if (++n > 1500) break;
    }
    assert.ok(n > 20);
  }
});

test("résumé : ce que les autres ont fait depuis mon tour ; « Passer » finit les tours des robots", () => {
  const { room: r, me } = createSolo("Ana TEST", 2);
  pick(r, me.id, "baron");
  skipBots(r, me.id);
  assert.equal(currentId(r), me.id);
  go(r, me.id, 1);
  assert.equal(viewFor(r, me.id, false).me!.feed.length, 0);
  endTurn(r, me.id);
  skipBots(r, me.id);
  const feed = viewFor(r, me.id, false).me!.feed;
  assert.equal(currentId(r), me.id);
  assert.equal(new Set(feed.map((e) => e.by)).size, 2);
  assert.ok(feed.every((e) => e.by !== me.id) && feed.filter((e) => e.type === "go").length === 2);
  assert.throws(() => skipBots(table(["witch", "baron"]), "x"), /pas le moment/);
});

test("robots : 200 parties finies, cartes jamais perdues ni en double, chaque méchant gagne", () => {
  const wins: Record<string, number> = {};
  for (let g = 0; g < 200; g++) {
    const vs = ([["witch", "baron", "prof"], ["pirate", "vampire", "alien"], ["witch", "pirate"], ["baron", "alien"], ["prof", "vampire"]] as VillainId[][])[g % 5], r = table(vs, g + 10), R = rng(g + 999);
    let n = 0;
    while (r.phase === "play") {
      botStep(r, currentId(r)!, 0, R);
      assert.ok(++n < 3000, `partie ${g} sans fin`);
      if (n % 10) continue;
      for (const p of r.players) {
        const held = [...p.hand, ...p.deck, ...p.trash, ...p.spots.flatMap((s) => [...s.allies, ...s.goals])];
        assert.equal(new Set(held).size, held.length);
        assert.equal(held.length, copiesOf(p.villain!).cards);
        assert.ok(p.coins >= 0);
      }
    }
    const v = r.players.find((p) => p.id === r.winners[0])!.villain!;
    wins[v] = (wins[v] ?? 0) + 1;
  }
  assert.ok(VILLAINS.every((v) => wins[v] > 10), JSON.stringify(wins));
});
