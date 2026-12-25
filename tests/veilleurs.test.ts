import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, AWAY_MS, BEASTS, BOT_DELAY_MS, botStep, buy, cardOf, CARDS, COURAGE, createRoom, createSolo, currentId, endTurn, give, HAND, HERO_IDS, NIGHT_MS, hit, join, kick, LEVEL_IDS, LEVELS, marketCards, pick, play, playAll, priceOf, refresh, replaySolo, REST, skipBots, starter, startGame, STEPS, take, TURN_MS, viewFor, type HeroId, type Player, type Room } from "../lib/veilleurs/logic.ts";
import { changes } from "../lib/veilleurs/effects.ts";
import { errorEn } from "../lib/errors-en.ts";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Partie lancée : héros dans l'ordre du tour, une créature sans pouvoir sur le 1er chemin. */
function table(hs: HeroId[], speed?: string) {
  const R = rng(1), r = createRoom({ name: "T", maxPlayers: hs.length, autoStart: false, speed });
  hs.forEach((_, i) => join(r, ["Ana", "Bob", "Cléo", "Dan"][i], R));
  startGame(r, R, 0);
  hs.forEach((h, i) => pick(r, r.players[i].id, h, 0, R));
  r.order = r.players.map((p) => p.id);
  r.foes = [{ kind: "puff", hp: 6, max: 6, at: STEPS }, null, null];
  return r;
}
const calm = (r: Room) => (r.nights = Array(20).fill("calm"));
const hold = (p: Player, ...c: string[]) => (p.hand = c);

test("données : paquets de 10 cartes, assez de créatures, tout a un nom dans les deux langues", () => {
  for (const h of HERO_IDS) assert.equal(new Set(starter(h)).size, 10);
  for (const l of LEVEL_IDS) LEVELS[l].waves.forEach((n, w) => assert.ok(Object.values(BEASTS).filter((b) => b.wave === w + 1).length >= n));
  assert.ok(marketCards().length >= 40);
  for (const c of Object.values(CARDS)) assert.ok(c.name[0] && c.name[1]);
});

test("début : héros différents, choisis en même temps, 5 cartes chacun", () => {
  const r = createRoom({ name: "T", maxPlayers: 2 });
  join(r, "Ana"); join(r, "Bob");
  assert.equal(r.phase, "pick");
  const [a, b] = r.players;
  pick(r, b.id, "smith");
  assert.throws(() => pick(r, a.id, "smith"), /déjà pris/);
  assert.throws(() => pick(r, a.id, "x"), /inconnu/);
  pick(r, b.id, "bee"); // on peut changer d'avis
  pick(r, a.id, "smith");
  assert.equal(r.phase, "play");
  assert.ok(r.players.every((p) => p.hand.length === HAND && p.deck.length === 5));
});

test("tour : jouer, acheter, tout défausser, repiocher 5 cartes", () => {
  const r = table(["healer", "smith"]), [a, b] = r.players;
  calm(r);
  assert.throws(() => playAll(r, b.id), /pas ton tour/);
  hold(a, "nut.a", "nut.b", "match.a", "tisane.a");
  playAll(r, a.id);
  assert.deepEqual([r.turn.nuts, r.turn.light, a.hand], [2, 1, ["tisane.a"]]);
  play(r, a.id, "tisane.a");
  assert.equal(r.turn.nuts, 3);
  r.market[0] = "torch.0";
  buy(r, a.id, "torch.0");
  assert.ok(a.trash.includes("torch.0"));
  assert.deepEqual([r.turn.nuts as number, r.market.length], [0, 6]);
  assert.throws(() => buy(r, a.id, r.market[0]), /assez de noisettes/);
  assert.throws(() => refresh(r, a.id), /assez de noisettes/);
  endTurn(r, a.id);
  assert.equal(a.hand.length, HAND);
  assert.equal(a.played.length, 0);
  assert.deepEqual([currentId(r), r.turn.light, r.night], [b.id, 0, "calm"]);
});

test("lumière : les dégâts restent, la créature dispersée donne son cadeau", () => {
  const r = table(["healer", "smith"]), [a] = r.players;
  assert.throws(() => hit(r, a.id, 0), /pas de lumière/);
  r.turn.light = 4;
  hit(r, a.id, 0);
  assert.deepEqual([r.foes[0]!.hp, r.turn.light], [2, 0]);
  r.turn.light = 5;
  hit(r, a.id, 0);
  assert.deepEqual([r.foes[0], r.turn.light, r.turn.nuts, r.beaten], [null, 3, 2, 1]);
  assert.throws(() => hit(r, a.id, 0), /Choisis une créature/);
});

test("brume : au village, des lanternes s'éteignent et la créature repart ; à 0, défaite", () => {
  const r = table(["healer", "smith"]), lamps = r.lamps;
  r.foes[0] = { kind: "scarecrow", hp: 9, max: 9, at: 1 };
  r.nights = ["path0", "path1", "path0"];
  r.queue = [];
  endTurn(r, currentId(r)!);
  assert.deepEqual([r.lamps, r.foes[0]!.at], [lamps - 2, STEPS]);
  // épouvantail : −1 courage au joueur dont le tour commence
  assert.equal(r.players[1].courage, COURAGE - 1);
  r.lamps = 1;
  r.foes[0]!.at = 1;
  r.nights = ["path0"];
  endTurn(r, currentId(r)!);
  assert.deepEqual([r.phase, r.won], ["end", false]);
});

test("à bout de courage : une lanterne, la moitié de la main, puis repos", () => {
  const r = table(["bee", "smith"]), b = r.players[1], lamps = r.lamps;
  b.courage = 1;
  r.nights = ["fright"];
  endTurn(r, currentId(r)!);
  assert.deepEqual([b.courage, b.hand.length, r.lamps], [REST, 3, lamps - 1]);
});

test("coin du feu : une carte change de main pour de bon ; fermé par le crapaud", () => {
  const r = table(["teller", "smith"]), [a, b] = r.players;
  calm(r);
  hold(a, "nut.a", "torch.0");
  give(r, a.id, "torch.0");
  assert.equal(a.hand.length, 2, "le conteur pioche 1 carte");
  assert.throws(() => take(r, a.id), /pour un camarade/);
  assert.throws(() => give(r, a.id, "nut.a"), /déjà laissé/);
  endTurn(r, a.id);
  r.foes[1] = { kind: "bog", hp: 9, max: 9, at: 3 };
  assert.throws(() => take(r, b.id), /empêche/);
  r.foes[1] = null;
  take(r, b.id);
  assert.ok(b.hand.includes("torch.0") && !r.fire);
  assert.ok(![...a.hand, ...a.deck, ...a.trash].includes("torch.0"));
});

test("pouvoirs des héros et des créatures", () => {
  let r = table(["smith", "bee"]), p = r.players[0];
  hold(p, "match.a", "match.b");
  playAll(r, p.id);
  assert.equal(r.turn.light, 3);
  r = table(["bee", "smith"]); p = r.players[0];
  assert.equal(priceOf(r, p, "torch.0"), 2);
  r.foes[1] = { kind: "soot", hp: 4, max: 4, at: 3 };
  assert.equal(priceOf(r, p, "torch.0"), 3);
  r = table(["inventor", "smith"]); p = r.players[0];
  r.market[0] = "torch.0"; r.turn.nuts = 9;
  buy(r, p.id, "torch.0");
  assert.equal(p.deck[0], "torch.0");
  r = table(["shepherd", "smith"]); p = r.players[0];
  r.foes[0]!.at = 1; r.turn.light = 3;
  hit(r, p.id, 0);
  assert.equal(r.foes[0]!.at, 2);
  r = table(["healer", "smith"]); calm(r);
  r.players[1].courage = 4;
  endTurn(r, r.players[0].id);
  assert.equal(r.players[1].courage, 7, "2 par l'herboriste, 1 par le ciel étoilé");
  r = table(["healer", "smith"]); p = r.players[0];
  r.foes[1] = { kind: "owl", hp: 8, max: 8, at: 3 };
  hold(p, "plan.0");
  play(r, p.id, "plan.0");
  assert.equal(p.hand.length, 0, "le hibou empêche de piocher");
});

test("victoire de toute la table quand la Grande Brume est dispersée ; elle arrive seule", () => {
  const r = table(["healer", "smith"]), [a] = r.players;
  calm(r);
  r.queue = ["boss"]; r.beaten = r.total - 2;
  endTurn(r, a.id);
  assert.ok(!r.foes.some((f) => f?.kind === "boss"));
  r.turn.light = 99;
  hit(r, currentId(r)!, 0);
  endTurn(r, currentId(r)!);
  assert.equal(r.foes.find(Boolean)!.kind, "boss");
  r.turn.light = 99;
  hit(r, a.id, r.foes.findIndex(Boolean));
  assert.deepEqual([r.phase, r.won, r.players.map((p) => p.wins)], ["end", true, [1, 1]]);
});

test("temps : un absent est joué par le jeu ; sans limite, on attend", () => {
  const r = table(["healer", "smith"]), t0 = r.lastActionAt;
  calm(r);
  assert.equal(advance(r, t0 + TURN_MS - 1), false);
  assert.equal(advance(r, t0 + TURN_MS), true);
  assert.ok(r.players[0].away && currentId(r) === r.players[1].id);
  assert.equal(r.actBy, t0 + 2 * TURN_MS + NIGHT_MS, "le temps de lire la carte Nuit est rendu au joueur");
  advance(r, t0 + 2 * TURN_MS + NIGHT_MS);
  assert.equal(r.actBy, t0 + 2 * TURN_MS + 2 * NIGHT_MS + AWAY_MS);
  const free = table(["healer", "smith"], "libre");
  assert.equal(advance(free, 1e12), false);
});

test("solo : les robots jouent, on peut passer leurs tours et rejouer ; un exclu est remplacé", () => {
  const { room: r, me } = createSolo("Ana", 2, "longue", rng(3));
  assert.equal(r.level, "longue");
  pick(r, me.id, "bee");
  assert.equal(new Set(r.players.map((p) => p.hero)).size, 3);
  r.lamps = 8;
  r.order = [me.id, ...r.players.filter((p) => p.bot).map((p) => p.id)];
  r.turnIdx = 0;
  endTurn(r, me.id);
  assert.equal(advance(r, r.lastActionAt + BOT_DELAY_MS), true);
  skipBots(r, me.id);
  assert.ok(r.phase === "end" || currentId(r) === me.id);
  assert.throws(() => replaySolo({ ...r, phase: "play" }, me.id), /pas terminée/);
  const m = table(["healer", "smith"]);
  kick(m, m.players[0].id);
  assert.ok(m.players[0].bot && m.phase === "play");
});

test("vue : pioches jamais envoyées, mains visibles des seuls joueurs", () => {
  const r = table(["healer", "smith"]), v = viewFor(r, r.players[0].id, false);
  assert.equal(typeof v.players[0].deck, "number");
  assert.equal(v.players[1].hand.length, HAND);
  assert.equal(viewFor(r, null, false).players[1].hand.length, 0);
  assert.ok(!JSON.stringify(v).includes(r.players[0].token));
});

test("messages traduits en anglais", () => {
  for (const m of ["Ce héros est déjà pris.", "Choisis une créature.", "Il y a déjà une carte au coin du feu."]) assert.ok(errorEn(m), m);
});

test("parties de robots : toujours finies, de plus en plus dures", () => {
  const rate = LEVEL_IDS.map((level) => {
    let won = 0;
    for (let s = 0; s < 90; s++) {
      const R = rng(s), { room: r, me } = createSolo("Ana", 1 + (s % 3), level, R);
      pick(r, me.id, HERO_IDS[s % 6], 0, R);
      for (let i = 0; i < 5000 && r.phase === "play"; i++) botStep(r, currentId(r)!, 0, R);
      assert.equal(r.phase, "end");
      // aucune carte perdue ni en double
      const all = [...r.players.flatMap((p) => [...p.hand, ...p.deck, ...p.trash, ...p.played]), ...r.market, ...r.stock, ...(r.fire ? [r.fire.card] : [])];
      assert.equal(new Set(all).size, all.length);
      assert.equal(all.length, marketCards().length + 10 * r.players.length);
      assert.ok(all.every(cardOf));
      won += Number(r.won);
    }
    return won / 90;
  });
  assert.ok(rate[0] > 0.9 && rate[1] < rate[0] && rate[2] < rate[1] && rate[2] > 0.2, rate.join());
});

test("effets : chaque changement est vu une fois, rien quand rien ne bouge", () => {
  const r = table(["healer", "smith"]), [a, b] = r.players;
  calm(r);
  const snap = () => structuredClone(viewFor(r, a.id, false));
  let old = snap();
  const seen = () => { const now = snap(), l = changes(old, now, a.id).map((e) => e.k); old = now; return l; };
  assert.deepEqual(seen(), []);
  hold(a, "match.a");
  playAll(r, a.id);
  assert.deepEqual(seen(), ["card"]);
  hit(r, a.id, 0);
  assert.deepEqual(seen(), ["hit"]);
  r.turn.light = 9;
  hit(r, a.id, 0);
  assert.deepEqual(seen(), ["beat"]);
  r.queue = ["bear"];
  endTurn(r, a.id);
  assert.deepEqual(seen(), ["come", "night"]);
  r.foes = [{ kind: "bear", hp: 13, max: 13, at: 1 }, null, null];
  old = snap();
  r.nights = ["path0"];
  endTurn(r, b.id);
  assert.deepEqual(seen(), ["strike", "lamps", "night", "turn"]);
  r.lamps = 1; r.foes[0]!.at = 1; r.nights = ["path0"];
  old = snap();
  endTurn(r, a.id);
  assert.ok(seen().includes("lose"));
});
