import assert from "node:assert/strict";
import { test } from "node:test";
import * as A from "../lib/alerte/logic.ts";
import { errorEn } from "../lib/errors-en.ts";
import { cuesFor } from "../lib/sound/cues.ts";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Partie lancée, sans aucun danger ni tempête : métiers dans l'ordre du tour, mains vides. */
function table(jobs: A.JobId[], speed?: string) {
  const R = rng(1), r = A.createRoom({ name: "T", maxPlayers: jobs.length, autoStart: false, speed });
  jobs.forEach((_, i) => A.join(r, ["Ana", "Bob", "Cléo", "Dan"][i], R));
  A.startGame(r, R, 0);
  jobs.forEach((j, i) => A.pick(r, r.players[i].id, j, 0, R));
  r.order = r.players.map((p) => p.id);
  r.danger = {}; r.players.forEach((p) => (p.hand = [])); r.deck = r.deck.filter((c) => !c.startsWith("storm"));
  r.free = jobs[0] === "meca";
  return r;
}
const quiet = (r: A.Room) => (r.calm = true);

test("carte : routes valides, tout est relié, 4 lieux par danger, noms dans les deux langues", () => {
  for (const [a, b] of A.ROADS) assert.ok(A.PLACES[a] && A.PLACES[b] && a !== b);
  assert.equal(Object.keys(A.steps([], A.HOME)).length, Object.keys(A.PLACES).length);
  for (const k of A.KINDS) assert.equal(Object.values(A.PLACES).filter((p) => p.kind === k).length, 4);
  for (const x of [...Object.values(A.PLACES), ...Object.values(A.BOOSTS), ...Object.values(A.LEVELS)]) assert.ok(x.name[0] && x.name[1]);
});

test("début : métiers différents, 3 ou 4 cartes, une tempête par part de pioche", () => {
  for (const level of A.LEVEL_IDS) for (const n of [2, 3, 4]) {
    const r = A.createRoom({ name: "T", maxPlayers: n, level });
    for (const x of ["Ana", "Bob", "Cléo", "Dan"].slice(0, n)) A.join(r, x);
    assert.equal(r.phase, "pick");
    A.pick(r, r.players[0].id, "veto");
    assert.throws(() => A.pick(r, r.players[1].id, "veto"), /déjà pris/);
    r.players.slice(1).forEach((p, i) => A.pick(r, p.id, A.JOB_IDS[i]));
    assert.equal(r.phase, "play");
    assert.ok(r.players.every((p) => p.hand.length === (n === 2 ? 4 : 3) && p.at === A.HOME));
    assert.equal(r.deck.filter((c) => c.startsWith("storm")).length, A.LEVELS[level].storms);
    assert.deepEqual(Object.values(r.danger), A.LEVELS[level].start);
    const all = [...r.deck, ...r.players.flatMap((p) => p.hand)];
    assert.equal(new Set(all).size, all.length);
  }
});

test("bouger : un pas par action, poste à poste, trop loin, premier pas gratuit du mécanicien", () => {
  const r = table(["pompier", "meca"]), [a, b] = r.players;
  A.move(r, a.id, "clairiere", 0);
  assert.equal(r.left, 2);
  assert.throws(() => A.move(r, a.id, "alpage", 0), /trop loin/);
  assert.throws(() => A.move(r, b.id, "pont", 0), /ton tour/);
  assert.throws(() => A.move(r, a.id, "constructor", 0), /autre lieu/);
  r.posts.push("clairiere", "alpage");
  A.move(r, a.id, "alpage", 0);
  assert.equal(r.left, 1);
  quiet(r); A.endTurn(r, a.id, 0, rng(1));
  A.move(r, b.id, "pont", 0);
  assert.equal(r.left, 4);
  A.move(r, b.id, "barrage", 0);
  assert.equal(r.left, 3);
});

test("intervenir : 1 par action ; tout d'un coup pour la pompière ou quand la solution est trouvée", () => {
  const r = table(["macon", "pompier"]), [a, b] = r.players;
  a.at = b.at = "moulin"; r.danger = { moulin: 3 };
  A.treat(r, a.id, 0);
  assert.equal(r.danger.moulin, 2);
  r.solved = ["eau"]; r.danger.pont = 1;
  A.treat(r, a.id, 0);
  assert.equal(r.danger.moulin, 0);
  assert.deepEqual(r.safe, []);
  assert.throws(() => A.treat(r, a.id, 0), /aucun danger/);
  a.at = "pont"; A.treat(r, a.id, 0);
  assert.deepEqual(r.safe, ["eau"]);
  assert.ok(A.shielded(r, "moulin"));
  quiet(r); A.endTurn(r, a.id, 0, rng(1));
  b.at = "scierie"; r.danger.scierie = 3; A.treat(r, b.id, 0);
  assert.equal(r.danger.scierie, 0);
  assert.equal(b.fixed, 3);
});

test("donner : au même endroit, sauf le facteur ; main pleine refusée", () => {
  const r = table(["agro", "facteur"]), [a, b] = r.players;
  a.hand = ["feu1", "eau1"]; b.hand = ["feu2"];
  A.give(r, a.id, "feu1", b.id, 0);
  assert.deepEqual(b.hand, ["feu2", "feu1"]);
  a.at = "pont";
  assert.throws(() => A.give(r, a.id, "eau1", b.id, 0), /même endroit/);
  assert.throws(() => A.give(r, a.id, "feu1", b.id, 0), /pas dans ta main/);
  quiet(r); a.hand = []; A.endTurn(r, a.id, 0, rng(1));
  A.give(r, b.id, "feu2", a.id, 0);
  assert.ok(a.hand.includes("feu2"));
  a.hand = ["feu1", "feu2", "feu3", "feu4", "feu5", "feu6", "feu7"]; b.hand = ["eau1"];
  assert.throws(() => A.give(r, b.id, "eau1", a.id, 0), /pleine/);
});

test("postes : une carte de matériel, gratuit pour la maçonne, 5 au plus", () => {
  const r = table(["macon", "veto"]), [a, b] = r.players;
  assert.throws(() => A.build(r, a.id, null, 0), /déjà un poste/);
  a.at = "pont"; A.build(r, a.id, null, 0);
  assert.deepEqual(r.posts, ["village", "pont"]);
  quiet(r); A.endTurn(r, a.id, 0, rng(1));
  b.at = "ble"; b.hand = ["helico", "eau3"];
  assert.throws(() => A.build(r, b.id, "helico", 0), /matériel/);
  A.build(r, b.id, "eau3", 0);
  assert.deepEqual(b.hand, ["helico"]);
  r.posts.push("moulin", "foire"); b.at = "verger"; b.hand = ["eau4"];
  assert.throws(() => A.build(r, b.id, "eau4", 0), /déjà 5 postes/);
});

test("solutions : 4 cartes dans un poste (3 pour l'agronome) ; les 4 trouvées, tout le monde gagne", () => {
  const r = table(["pompier", "agro"]), [a, b] = r.players;
  a.hand = ["feu1", "feu2", "feu3"];
  assert.throws(() => A.solve(r, a.id, "feu", 0), /assez de cartes/);
  a.hand.push("feu4", "eau1"); a.at = "pont";
  assert.throws(() => A.solve(r, a.id, "feu", 0), /poste/);
  a.at = A.HOME; A.solve(r, a.id, "feu", 0);
  assert.deepEqual([a.hand, r.solved, r.safe], [["eau1"], ["feu"], ["feu"]]);
  quiet(r); A.endTurn(r, a.id, 0, rng(1));
  r.solved = ["feu", "eau", "plante"]; b.hand = ["bete1", "bete2", "bete3"];
  A.solve(r, b.id, "bete", 0);
  assert.deepEqual([r.phase, r.won, r.players.map((p) => p.wins)], ["end", true, [1, 1]]);
});

test("alertes : le lieu annoncé s'aggrave ; à 3 il déborde, chaque lieu une seule fois", () => {
  const r = table(["pompier", "macon"]), [a] = r.players;
  r.alerts = ["scierie", "moulin", ...r.alerts.filter((x) => x !== "scierie" && x !== "moulin")];
  assert.equal(A.viewFor(r, a.id, false).next, "scierie");
  r.danger = { scierie: 3, belvedere: 3 };
  const h = r.hearts;
  A.endTurn(r, a.id, 0, rng(1));
  assert.equal(r.hearts, h - 2);
  assert.deepEqual([r.danger.scierie, r.danger.belvedere, r.danger.clairiere, r.danger.pinede, r.danger.barrage], [3, 3, 1, 1, undefined]);
  assert.equal(r.danger[A.HOME], undefined);
  assert.equal(r.news!.hits.filter((x) => x.over).length, 2);
});

test("vétérinaire : rien n'arrive chez lui ni chez ses voisins ; plus de cœur : perdu", () => {
  const r = table(["veto", "macon"]), [a] = r.players;
  a.at = "belvedere"; r.danger = { pinede: 3, moulin: 3 };
  r.alerts = ["pinede", "moulin", ...r.alerts.filter((x) => x !== "pinede" && x !== "moulin")]; r.hearts = 1; r.storms = 1;
  A.endTurn(r, a.id, 0, rng(1));
  assert.equal(r.danger.pinede, 3);
  assert.deepEqual([r.phase, r.won, r.why], ["end", false, "hearts"]);
});

test("tempête : un lieu à 3, les lieux déjà touchés reviennent ; cartes jetées avant le bulletin", () => {
  const r = table(["pompier", "macon"]), [a] = r.players, last = r.alerts.at(-1)!, past = [...r.past];
  a.hand = ["feu1", "feu2", "feu3", "feu4", "feu5", "feu6", "feu7"]; r.deck.unshift("storm1", "eau1");
  A.endTurn(r, a.id, 0, rng(1));
  assert.deepEqual([r.drop, r.storms, r.news], [true, 0, null]);
  assert.throws(() => A.treat(r, a.id, 0), /Jette d'abord/);
  A.drop(r, a.id, "feu1", 0, rng(1));
  assert.deepEqual([r.news!.storms, r.storms, r.danger[last], r.turnIdx], [1, 1, 3, 1]);
  assert.equal(r.alerts.length + r.past.length, 16);
  assert.ok(past.every((p) => r.past.includes(p) || r.alerts.slice(0, past.length + 1).includes(p)));
});

test("plus de cartes : perdu", () => {
  const r = table(["pompier", "macon"]);
  r.deck = ["feu1"];
  A.endTurn(r, r.players[0].id, 0, rng(1));
  assert.deepEqual([r.phase, r.why], ["end", "deck"]);
});

test("coups de pouce : sans action", () => {
  const r = table(["pompier", "macon"]), [a] = r.players;
  a.hand = [...A.BOOST_IDS]; r.danger = { alpage: 3 }; r.left = 0; r.deck.unshift("storm1", "eau1", "eau2");
  assert.throws(() => A.use(r, a.id, "renfort", "pont", 0), /aucun danger/);
  A.use(r, a.id, "renfort", "alpage", 0);
  assert.equal(r.danger.alpage, 0);
  A.use(r, a.id, "helico", "foire", 0);
  A.use(r, a.id, "chantier", null, 0);
  assert.ok(a.at === "foire" && r.posts.includes("foire"));
  A.use(r, a.id, "colis", null, 0);
  assert.deepEqual([a.hand, r.deck[0]], [["repit", "eau1", "eau2"], "storm1"]);
  A.use(r, a.id, "repit", null, 0);
  r.deck.shift(); A.endTurn(r, a.id, 0, rng(1));
  assert.deepEqual([r.news!.calm, r.news!.hits.length, Object.values(r.danger).every((n) => !n)], [true, 0, true]);
});

test("robots : la partie finit toujours, dangers entre 0 et 3 ; chaque niveau est plus dur", () => {
  const won = A.LEVEL_IDS.map((level) => {
    let w = 0;
    for (let s = 0; s < 90; s++) {
      const R = rng(s), { room: r, me } = A.createSolo("Ana", 1 + (s % 3), level, R);
      A.pick(r, me.id, A.JOB_IDS[s % 6], 0, R);
      for (let i = 0; i < 2000 && r.phase === "play"; i++) {
        A.botStep(r, A.currentId(r)!, 0, R);
        assert.ok(Object.values(r.danger).every((n) => n >= 0 && n <= A.MAX) && r.left >= 0 && r.hearts >= 0);
      }
      assert.equal(r.phase, "end");
      w += +r.won;
    }
    return w;
  });
  assert.ok(won[0] > won[1] && won[1] > won[2] && won[2] > 5, won.join(" "));
});

test("temps : un absent est remplacé pour ce tour ; les robots attendent le bulletin", () => {
  const r = table(["pompier", "macon"]), [a, b] = r.players;
  assert.equal(A.advance(r, r.actBy! - 1, rng(1)), false);
  const t = r.actBy!;
  A.advance(r, t, rng(1));
  assert.ok(a.away && r.turns === 1);
  A.back(r, a.id, t);
  assert.ok(!a.away);
  b.bot = true;
  assert.equal(A.advance(r, t + A.NEWS_MS, rng(1)), false);
  assert.equal(A.advance(r, t + A.NEWS_MS + A.BOT_DELAY_MS, rng(1)), true);
});

test("solo : passer un robot, rejouer ; exclure : un robot prend la place", () => {
  const { room: r, me } = A.createSolo("Ana", 2, "calme", rng(3));
  A.pick(r, me.id, "agro", 0, rng(3));
  for (let i = 0; i < 60 && r.phase === "play" && r.turns < 4; i++) A.currentId(r) === me.id ? A.botStep(r, me.id, 0, rng(i)) : A.skipBots(r, me.id, 0, rng(i));
  assert.ok(r.turns > 1);
  r.phase = "end"; A.replaySolo(r, me.id, rng(4));
  assert.deepEqual([r.phase, r.hearts, r.solved], ["pick", 0, []]);
  const q = table(["pompier", "macon"]);
  A.kick(q, q.players[0].id);
  assert.ok(q.players[0].bot && q.phase === "play");
  A.kick(q, q.players[1].id);
  assert.equal(q.phase, "lobby");
});

test("vue : mains de l'équipe pour les joueurs seulement, pioche jamais montrée", () => {
  const r = table(["pompier", "macon"]), [a, b] = r.players;
  b.hand = ["feu1"];
  assert.deepEqual(A.viewFor(r, a.id, false).players[1].hand, ["feu1"]);
  const out = A.viewFor(r, null, false);
  assert.deepEqual([out.players[1].hand, out.players[1].cards], [[], 1]);
  assert.equal(typeof out.deck, "number");
  for (const v of [out, A.viewFor(r, a.id, false)]) assert.ok(!JSON.stringify(v).includes(a.token) && !("alerts" in v) && !("pending" in v));
});

test("sons : pas, intervention, bulletin, solution, fin", () => {
  const r = table(["pompier", "macon"]), [a] = r.players, v = () => structuredClone(A.viewFor(r, a.id, false));
  const hear = (f: () => void) => { const x = v(); f(); return cuesFor("alerte", x, v()).map((c) => (Array.isArray(c) ? c[0] : c)); };
  assert.deepEqual(hear(() => A.move(r, a.id, "pont", 0)), ["steps"]);
  r.danger.pont = 2;
  assert.deepEqual(hear(() => A.treat(r, a.id, 0)), ["clean"]);
  assert.ok(hear(() => A.endTurn(r, a.id, 0, rng(1))).includes("bell"));
  r.turnIdx = 0; r.left = 4; a.at = A.HOME; a.hand = ["feu1", "feu2", "feu3", "feu4"];
  assert.ok(hear(() => A.solve(r, a.id, "feu", 0)).includes("levelup"));
  assert.ok(hear(() => { r.phase = "end"; r.won = true; }).includes("win"));
});

test("erreurs : toutes traduites en anglais", async () => {
  const src = (await import("node:fs")).readFileSync("lib/alerte/logic.ts", "utf8");
  const list = [...src.matchAll(/GameError\((?:"([^"]+)"|`([^`]+)`)\)/g)].map((m) => m[1] ?? m[2].replace("${POSTS}", "5").replaceAll("${MIN_PLAYERS}", "2").replace("${MAX_PLAYERS}", "4"));
  assert.ok(list.length > 20);
  for (const m of new Set(list)) assert.notEqual(errorEn(m), m, m);
});
