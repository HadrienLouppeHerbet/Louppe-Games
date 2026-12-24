import assert from "node:assert/strict";
import { test } from "node:test";
import { near, parseWords, plain, wordKey } from "../lib/party/common.ts";
import { CODE_PACK_IDS, CODE_PACKS, PACK_IDS, PACKS } from "../lib/party/words.ts";
import * as G from "../lib/gribouille/logic.ts";
import { cleanOps, applyOp, type Stroke } from "../lib/gribouille/drawing.ts";
import { addDrawing, readDrawing } from "../lib/gribouille/store.ts";
import { gribouilleGame, repo as gRepo } from "../lib/gribouille/game.ts";
import * as B from "../lib/petitbac/logic.ts";
import * as C from "../lib/codes/logic.ts";
import { deleteList, getLists, saveList } from "../lib/party/lists.ts";

const T = 1_000_000;
const names = (n: number) => Array.from({ length: n }, (_, i) => `Joueur ${i + 1}`);

test("mots : comparaison sans accents, articles ni pluriels ; listes propres", () => {
  assert.equal(plain("L'Œuf  à la Coque !"), "l oeuf a la coque");
  assert.equal(wordKey("Les châtaignes"), wordKey("chataigne"));
  assert.equal(wordKey("l'âne"), "ane");
  assert.equal(wordKey("the horse"), "horse");
  assert.ok(near("tracteur", "tracteu") && near("vache", "vaches") && near("poule", "poupe") && !near("poule", "coq") && !near("chat", "chien"));
  assert.deepEqual(parseWords("tracteur, Tracteurs\nmerde;vache\n\n x"), ["tracteur", "vache"]);
  for (const id of PACK_IDS) assert.ok(PACKS[id].words.length >= 60, id);
  for (const id of PACK_IDS) assert.equal(new Set(PACKS[id].words).size, PACKS[id].words.length, `doublon ${id}`);
  for (const id of CODE_PACK_IDS) assert.ok(new Set(CODE_PACKS[id].words.map(wordKey)).size >= 60, id);
});

const g = (n = 4, o = {}) => { const r = G.createRoom({ name: "A", maxPlayers: 30, autoStart: false, ...o }); names(n).forEach((x) => G.join(r, x)); return r; };
test("Gribouille : choix, bonnes réponses, points, fin", () => {
  assert.throws(() => G.start(g(2), T), /au moins 3/);
  const r = g(4); G.start(r, T);
  assert.equal(r.phase, "pick"); assert.equal(r.choices.length, 3);
  const d = r.drawer!, [a, b, c] = r.players.map((p) => p.id).filter((x) => x !== d);
  assert.deepEqual(G.viewFor(r, a).choices, []); assert.equal(G.viewFor(r, d).choices.length, 3);
  assert.throws(() => G.choose(r, a, 0, T));
  r.choices[1] = "tracteur"; G.choose(r, d, 1, T);
  assert.equal(G.viewFor(r, a).word, null); assert.equal(G.viewFor(r, null).word, null); assert.equal(G.viewFor(r, d).word, "tracteur"); assert.equal(G.viewFor(r, a).mask!.replace(/[^_]/g, "").length >= 5, true);
  assert.throws(() => G.guess(r, d, "tracteur", T), /dessines/);
  G.guess(r, a, "tractuer", T + 1000); G.guess(r, a, "tracteu", T + 2000);
  assert.equal(G.viewFor(r, a).near, "tracteu"); assert.equal(G.viewFor(r, b).near, null); assert.ok(!r.feed.some((f) => f.text === "tracteu"));
  G.guess(r, a, "c'est un tracteur !", T + 3000);
  assert.ok(!r.feed.some((f) => /tracteur/.test(f.text)));
  assert.throws(() => G.guess(r, a, "tracteur", T + 4000), /déjà trouvé/);
  G.guess(r, b, "TRACTEURS", T + 60_000);
  const sc = (id: string) => r.players.find((p) => p.id === id)!.score;
  assert.ok(sc(a) > sc(b) && sc(b) >= 50);
  G.markDrew(r); G.guess(r, c, "le tracteur", T + 61_000);
  assert.equal(r.phase, "reveal"); assert.equal(r.drawerPts, 100); assert.equal(sc(d), 100);
  let now = T + 62_000;
  for (let i = 0; i < 400 && r.phase !== "end"; i++) G.advance(r, (now += 1000));
  assert.equal(r.phase, "end"); assert.deepEqual(r.winners, [a]); assert.equal(r.gallery.length, 1);
  G.start(r, now); assert.equal(r.gallery.length, 0); assert.equal(sc(a), 0);
});
test("Gribouille : absent, départs, 10 dessins, effacer, listes du formateur, lettres montrées", () => {
  const r = g(4); G.start(r, T); G.advance(r, T + 15_000);
  assert.equal(r.phase, "draw"); assert.equal(G.advance(r, T + 30_000), false); G.advance(r, T + 41_000);
  assert.equal(r.reason, "idle");
  G.skip(r, T); assert.equal(r.phase, "pick"); const d = r.drawer!; G.leave(r, d, T); assert.notEqual(r.drawer, d); assert.ok(!r.order.includes(d));
  G.choose(r, r.drawer!, 0, T); const k = G.drawKey(r); G.wipe(r); assert.notEqual(G.drawKey(r), k);
  G.leave(r, r.players[0].id, T); G.leave(r, r.players[0].id, T); assert.equal(r.phase, "end");
  const big = g(24, { rounds: 0 }); G.start(big, T); assert.equal(G.viewFor(big, null).turns, 10);
  const own = g(3, { custom: names(12).join("\n") }); assert.deepEqual(own.packs, []); G.start(own, T); assert.ok(own.choices.every((w) => w.startsWith("Joueur")));
  assert.equal(G.mask("pomme de terre", 0), "_____ __ _____"); assert.equal(G.mask("tracteur", 0.8).replace(/_/g, "").length, 2); assert.equal(G.mask("clé", 0.9).replace(/_/g, "").length, 1);
  assert.equal(G.mask("dog|chien", 0), "___");
});
test("Gribouille : dessin envoyé par morceaux, sans doublon, seulement par le dessinateur", async () => {
  assert.equal(cleanOps([[0, 99, 0, 1, 1]]), null); assert.equal(cleanOps([[1, 5]]), null); assert.equal(cleanOps([[1, 5, 9999]]), null); assert.equal(cleanOps("x"), null); assert.equal(cleanOps([[0, 0, 0, 1.5, 2]]), null);
  assert.ok(cleanOps([[0, 1, 2, 10, 20, 30, 40], [1, 5, 5], [2], [3]]));
  const l: Stroke[] = []; for (const o of [[0, 1, 1, 5, 5], [1, 6, 6], [0, 2, 0, 1, 1], [2]]) applyOp(l, o); assert.deepEqual(l, [{ color: 1, size: 1, pts: [5, 5, 6, 6] }]);
  const r = g(3); G.start(r); G.choose(r, r.drawer!, 0); await gRepo.saveRoom(r);
  const me = r.players.find((p) => p.id === r.drawer)!, other = r.players.find((p) => p.id !== r.drawer)!, k = G.drawKey(r), base = { pid: me.id, token: me.token, k };
  assert.deepEqual(await addDrawing(r.id, { ...base, base: 0, ops: [[0, 0, 0, 1, 1]] }), { n: 1 });
  assert.deepEqual(await addDrawing(r.id, { ...base, base: 0, ops: [[0, 0, 0, 1, 1], [1, 2, 2]] }), { n: 2 }, "envoi répété");
  assert.deepEqual(await readDrawing(r.id, k, 1), { n: 2, ops: [[1, 2, 2]] });
  assert.equal((await gRepo.getRoom(r.id))!.drew, true);
  await assert.rejects(addDrawing(r.id, { ...base, pid: other.id, token: other.token, base: 2, ops: [[3]] }));
  await assert.rejects(addDrawing(r.id, { ...base, token: "x", base: 2, ops: [[3]] }));
  await assert.rejects(addDrawing(r.id, { ...base, k: "9-9-9", base: 2, ops: [[3]] }));
  assert.ok(!JSON.stringify(gribouilleGame.view(r, null, false)).includes(me.token));
  await gRepo.deleteRoom(r.id);
});

const b = (n = 3, o = {}) => { const r = B.createRoom({ name: "A", maxPlayers: 30, autoStart: false, cats: ["prenom", "animal", "ville"], rounds: 2, ...o }); names(n).forEach((x) => B.join(r, x)); return r; };
test("Petit Bac : réponses, stop, contestations, points", () => {
  assert.ok(B.starts("la Girafe", "G") && B.starts("Émile", "E") && B.starts("l'âne", "A") && !B.starts("g", "G") && !B.starts("chat", "G"));
  const r = b(3); B.start(r, T); r.letter = "L";
  const [x, y, z] = r.players.map((p) => p.id);
  B.draft(r, y, ["Louis", "lapin", ""], 1); B.draft(r, z, ["Léa", "les lapins", "chat"], 1); B.draft(r, z, ["vieux", "", ""], 9);
  assert.throws(() => B.stop(r, x, ["Luc", "", "Lyon"], T), /Remplis toutes/);
  B.stop(r, x, ["Luc", "lion", "Lyon"], T + 5000);
  assert.equal(r.endsAt, T + 20_000); assert.equal(B.viewFor(r, y).rows.length, 0); assert.ok(!JSON.stringify(B.viewFor(r, y)).includes("Lyon"));
  B.advance(r, T + 20_000); assert.equal(r.phase, "vote"); assert.equal(r.cat, 0);
  assert.throws(() => B.contest(r, x, x, 0)); assert.throws(() => B.contest(r, x, y, 1));
  B.contest(r, x, y, 0); assert.equal(B.refused(r, y, 0), false); B.contest(r, z, y, 0); assert.equal(B.refused(r, y, 0), true);
  B.contest(r, z, y, 0); assert.equal(B.refused(r, y, 0), false); B.contest(r, z, y, 0);
  B.judge(r, z, false); assert.equal(B.refused(r, z, 0), true);
  for (const p of [x, y, z]) B.ready(r, p, T + 21_000);
  assert.equal(r.cat, 1); B.advance(r, r.endsAt!); assert.equal(r.cat, 2); B.advance(r, r.endsAt!);
  assert.equal(r.phase, "scores");
  assert.deepEqual([x, y, z].map((p) => r.lines[p].map((l) => l.pts)), [[15, 10, 15], [0, 5, 0], [0, 5, 0]]);
  B.advance(r, r.endsAt!); assert.equal(r.round, 2); assert.notEqual(r.letter, "");
  B.advance(r, r.endsAt!); assert.equal(r.phase, "scores", "aucune réponse : pas de vote"); B.advance(r, r.endsAt!);
  assert.equal(r.phase, "end"); assert.deepEqual(r.winners, [x]);
});
test("Petit Bac : catégories du créateur, tout le monde a fini, départs", () => {
  assert.deepEqual(B.createRoom({ name: "A" }).cats, B.DEFAULT_CATS);
  assert.deepEqual(b(0, { cats: ["animal", "zzz"], custom: "Outils du jardin, merde" }).cats.slice(0, 2), ["animal", "Outils du jardin"]);
  assert.equal(b(0, { cats: B.CAT_IDS }).cats.length, B.MAX_CATS);
  const r = b(3); B.start(r, T); r.letter = "A"; const [x, y, z] = r.players.map((p) => p.id);
  B.stop(r, x, ["Al", "âne", "Aix"], T); B.stop(r, y, ["Al", "âne", "Aix"], T); assert.equal(r.phase, "write"); B.leave(r, z, T); assert.equal(r.phase, "vote");
  B.leave(r, y, T); assert.equal(r.phase, "end");
});

const c = (n = 6, o = {}) => { const r = C.createRoom({ name: "A", maxPlayers: 30, autoStart: false, ...o }); names(n).forEach((x) => C.join(r, x)); return r; };
test("Mission Codée : équipes, chefs, indice, votes, piège", () => {
  for (let n = 4; n < 12; n++) { const r = c(n); if (n > 5) r.players.forEach((p) => C.pickTeam(r, p.id, 0)); C.start(r, T); for (const t of [0, 1]) { assert.ok(r.players.filter((p) => p.team === t).length >= 2); assert.equal(r.players.filter((p) => p.team === t && p.captain).length, 1); } }
  const r = c(6);
  r.players.forEach((p, i) => C.pickTeam(r, p.id, i % 2)); C.volunteer(r, r.players[0].id, true); assert.throws(() => C.volunteer(r, r.players[2].id, true), /déjà un chef/);
  C.start(r, T); assert.ok(r.players[0].captain); assert.equal(new Set(r.grid.map((x) => x.w)).size, 25);
  assert.deepEqual([r.team, 1 - r.team, 2, 3].map((k) => r.grid.filter((x) => x.k === k).length), [9, 8, 7, 1]);
  const cap = r.players.find((p) => p.team === r.team && p.captain)!, [u, v] = C.guessers(r, r.team);
  assert.ok(C.viewFor(r, u.id).grid.every((x) => x.k === null) && C.viewFor(r, null).grid.every((x) => x.k === null) && C.viewFor(r, cap.id).grid.every((x) => x.k !== null));
  assert.throws(() => C.giveClue(r, u.id, "zzyzx", 2, T)); assert.throws(() => C.giveClue(r, cap.id, "deux mots", 2, T), /un seul mot/); assert.throws(() => C.giveClue(r, cap.id, r.grid[0].w.replace(/ /g, "-"), 2, T), /ressemble|un seul/); assert.throws(() => C.giveClue(r, cap.id, "zzyzx", 0, T));
  C.giveClue(r, cap.id, "zzyzx", 1, T); assert.equal(r.left, 2);
  const t0 = r.team, mine = r.grid.findIndex((x) => x.k === t0), trap = r.grid.findIndex((x) => x.k === 3), grey = r.grid.findIndex((x) => x.k === 2);
  assert.throws(() => C.vote(r, cap.id, mine, T), /chef/); C.vote(r, u.id, mine, T); assert.ok(!r.grid[mine].open, "un seul des deux ne suffit pas"); C.vote(r, u.id, mine, T); assert.deepEqual(r.votes, {}); C.vote(r, u.id, mine, T); C.vote(r, v.id, mine, T);
  assert.ok(r.grid[mine].open); assert.equal(r.left, 1); assert.equal(r.team, t0);
  C.vote(r, u.id, grey, T); C.advance(r, r.endsAt!); assert.ok(r.grid[grey].open); assert.equal(r.team, 1 - t0); assert.equal(r.phase, "clue");
  C.advance(r, r.endsAt!); assert.equal(r.team, t0); C.giveClue(r, cap.id, "zzyzx", 2, T); C.vote(r, u.id, C.PASS, T); C.vote(r, v.id, C.PASS, T); assert.equal(r.team, 1 - t0); C.skip(r, T);
  C.giveClue(r, cap.id, "zzyzx", 2, T); for (const p of [u, v]) C.vote(r, p.id, trap, T); assert.equal(r.phase, "end"); assert.equal(r.winner, 1 - t0); assert.equal(r.reason, "trap");
  const caps = r.players.filter((p) => p.captain).map((p) => p.id), used = new Set(r.grid.map((x) => x.w)); C.start(r, T); assert.ok(r.players.filter((p) => p.captain).every((p) => !caps.includes(p.id))); assert.ok(r.grid.every((x) => !used.has(x.w)));
});
test("Mission Codée : dernier mot, départ du chef, parties au hasard", () => {
  const r = c(6); C.start(r, T); const t = r.team, cap = r.players.find((p) => p.team === t && p.captain)!;
  C.leave(r, cap.id, T); assert.equal(r.players.filter((p) => p.team === t && p.captain).length, 1); assert.equal(r.phase, "clue");
  C.leave(r, C.guessers(r, t)[0].id, T); assert.equal(r.winner, 1 - t); assert.equal(r.reason, "left");
  for (let i = 0; i < 200; i++) {
    const q = c(4 + (i % 9)); C.start(q, T); let now = T, n = 0;
    while (q.phase !== "end" && n++ < 500) { now += 500; if (q.phase === "clue") C.giveClue(q, q.players.find((p) => p.team === q.team && p.captain)!.id, "zzyzx", 1 + (n % 3), now); else { const open = q.grid.map((x, j) => (x.open ? -1 : j)).filter((j) => j >= 0), j = open[Math.floor(Math.random() * open.length)]; for (const p of C.guessers(q, q.team)) { if (q.phase !== "guess" || q.team !== p.team || q.grid[j].open) break; C.vote(q, p.id, j, now); } } }
    assert.equal(q.phase, "end"); assert.ok(q.winner !== null);
  }
});
test("listes du formateur : créer, modifier, supprimer", async () => {
  await assert.rejects(saveList({ name: "Machines", words: "a,b" }), /10 mots/); await assert.rejects(saveList({ name: "", words: names(12).join() }));
  const [l] = await saveList({ name: "Machines", words: names(12).join() }); assert.equal(l.words.length, 12);
  assert.equal((await saveList({ id: l.id, name: "Outils", words: names(11).join() }))[0].name, "Outils"); await deleteList(l.id); assert.deepEqual(await getLists(), []);
});
