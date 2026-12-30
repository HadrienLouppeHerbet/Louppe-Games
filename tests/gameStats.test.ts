import assert from "node:assert/strict";
import { test } from "node:test";
import { repo as affreux } from "../lib/affreux/game.ts";
import { repo as alerte } from "../lib/alerte/game.ts";
import { repo as alpage } from "../lib/alpage/game.ts";
import { repo as chess } from "../lib/chess/game.ts";
import { createRoom, createSolo, join, play, start } from "../lib/chess/logic.ts";
import { readDetail, roomFacts, type Rec } from "../lib/gameFacts.ts";
import { getLog, LOG_MAX, logGame } from "../lib/gameLog.ts";
import { allGameStats, dur, gameStats, pastGames } from "../lib/gameStats.ts";
import { PLAYED_GAMES } from "../lib/games.ts";
import { getHistory, type HistoryEntry } from "../lib/history.ts";
import { repo as president } from "../lib/president/game.ts";
import { markEnded } from "../lib/roomExpiry.ts";
import { repo as rummy } from "../lib/rummy/game.ts";
import { repo as rural } from "../lib/rural/game.ts";
import { createClass, getSchool, register } from "../lib/school.ts";
import { repo as sillons } from "../lib/sillons/game.ts";
import { repo as tarot } from "../lib/tarot/game.ts";
import { repo as train } from "../lib/train/game.ts";
import { repo as veilleurs } from "../lib/veilleurs/game.ts";
import { PLAY } from "./gameStatsRooms.ts";

const REPOS: Record<string, { saveRoom: (r: never) => Promise<void> }> = { affreux, alerte, alpage, president, rummy, rural, sillons, tarot, train, veilleurs };
const NAMES = ["Ana Bleu", "Bob Vert", "Prof Gris"];
await createClass("4e");
await createClass("Formateur");
const cls = (await getSchool()).classes;
for (const [i, n] of NAMES.entries()) await register({ prenom: n.split(" ")[0], nom: n.split(" ")[1], name: n }, cls.find((c) => c.name === (i < 2 ? "4e" : "Formateur"))!.id, "secret-1234");
const ids = NAMES.map((n) => getSchool().then((s) => s.students.find((x) => x.name === n)!.id));
const tile = (s: { tiles: { label: string; value: string }[] }, label: string) => s.tiles.find((t) => t.label === label)?.value;
const clean = (x: unknown) => assert.doesNotMatch(JSON.stringify(x), /NaN|undefined|Infinity/);

test("durée : début noté au départ, jamais inventé pour une partie déjà commencée", () => {
  const r: { phase: string; playAt?: number; endedAt?: number | null; createdAt: number } = { phase: "lobby", createdAt: 0 };
  markEnded(r, 100_000);
  r.phase = "play"; markEnded(r, 200_000); markEnded(r, 250_000);
  assert.equal(r.playAt, 200_000);
  r.phase = "end"; markEnded(r, 500_000); markEnded(r, 600_000);
  assert.equal(r.endedAt! - r.playAt!, 300_000);
  r.phase = "play"; markEnded(r, 700_000); // rejouée sans repasser par le salon
  assert.equal(r.playAt, 700_000);
  const old = { phase: "play", createdAt: 0 } as typeof r;
  markEnded(old, 900_000);
  assert.equal(old.playAt, undefined);
  const solo = { phase: "play", createdAt: 899_000 } as typeof r;
  markEnded(solo, 900_000);
  assert.equal(solo.playAt, 900_000);
});

test("échecs : une vraie partie donne la couleur, les coups, la durée et l'écart de niveau", async () => {
  const r = createRoom("Échiquier", false);
  join(r, NAMES[0]); join(r, NAMES[1]);
  await chess.saveRoom(r);
  start(r);
  await chess.saveRoom(r);
  (r as { playAt?: number }).playAt! -= 8 * 60_000;
  for (const [from, to] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) play(r, r.players[r.moves.length % 2].id, { from, to, ply: r.moves.length });
  await chess.saveRoom(r);
  await chess.saveRoom(r); // la salle est enregistrée plusieurs fois après la fin
  const log = await getLog("chess");
  assert.equal(log.length, 1);
  assert.deepEqual([log[0].f.win, log[0].f.plies, log[0].f.first, log[0].f.reason, log[0].n], ["b", 4, "f3", "Échec et mat", 2]);
  assert.doesNotMatch(JSON.stringify(log), /Ana Bleu|Bob Vert/);
  const s = gameStats("chess", log);
  assert.equal(tile(s, "Couleur qui gagne le plus"), "Les noirs");
  assert.equal(tile(s, "Coups par partie"), "2");
  assert.equal(tile(s, "Durée moyenne"), "8 min");
  assert.equal(tile(s, "Écart de niveau"), "0 points");
  // la même partie n'est pas comptée une deuxième fois à partir de l'historique
  assert.equal((await allGameStats()).find((g) => g.slug === "chess")!.games, 1);
});

test("échecs : partie contre le robot, à part", async () => {
  const { room } = createSolo(NAMES[0], 2);
  const s = gameStats("chess", [{ at: 1, n: 1, solo: true, f: roomFacts("chess", { ...room, winner: room.players[1].id }), p: [{ w: 0 }] }]);
  assert.equal(tile(s, "Couleur qui gagne le plus"), undefined);
  assert.equal(s.panels.find((p) => p.title.startsWith("Contre le robot"))!.lines[0].name, "Difficile");
});

for (const [slug, make] of Object.entries(PLAY))
  test(`${slug} : une vraie partie donne des chiffres complets`, async () => {
    const before = (await getLog(slug)).length, r = make(NAMES.slice(0, 2)) as never as { gamesPlayed: number; playAt?: number };
    r.playAt = Date.now() - 20 * 60_000;
    await REPOS[slug].saveRoom(r as never);
    const log = await getLog(slug);
    assert.equal(log.length, before + 1);
    assert.equal(log[0].p.length, 2);
    assert.equal(log[0].n, 2);
    const s = gameStats(slug, log);
    clean(s);
    assert.equal(tile(s, "Durée moyenne"), "20 min");
    assert.ok(s.tiles.length >= 4, `${slug} : ${s.tiles.map((t) => t.label)}`);
    assert.ok(s.panels.length >= 1);
    // la même partie, relue dans l'historique seulement (parties d'avant le journal)
    const hist = await Promise.all((await Promise.all(ids)).slice(0, 2).map(getHistory)), past = pastGames(slug, hist, Infinity);
    assert.equal(past.length, 1);
    assert.deepEqual(past[0].p, log[0].p);
    assert.equal(past[0].ms, undefined);
    clean(gameStats(slug, past));
  });

test("une partie jouée seulement par un formateur n'est pas comptée", async () => {
  const r = PLAY.president([NAMES[2]]), n = (await getLog("president")).length;
  await president.saveRoom(r as never);
  assert.equal((await getLog("president")).length, n);
  await logGame("kart", { at: 1, n: 1, f: {}, p: [{ w: 1 }] }, await ids[2]);
  assert.equal((await getLog("kart")).length, 0);
});

test("journal : durée absurde ignorée, taille limitée", async () => {
  await logGame("essai", { at: 1, n: 1, ms: 5 * 3600_000, f: {}, p: [] });
  assert.equal((await getLog("essai"))[0].ms, undefined);
  await Promise.all([2, 3, 4].map((at) => logGame("essai", { at, n: 1, ms: 1000, f: {}, p: [] })));
  assert.equal((await getLog("essai")).length, 4);
  assert.ok(LOG_MAX >= 500);
});

test("lignes de l'historique : chaque jeu est bien relu", () => {
  assert.deepEqual(readDetail("dog-shepherd", "🐑 8/10 · 2:05.3 · pas classé (brebis perdues)", "Normal · Alpage"), { ms: 125_300, f: { mode: "Normal", map: "Alpage", saved: 8, total: 10 } });
  assert.deepEqual(readDetail("dog-shepherd", "⭐ 87 points · 1:00.0 · 1er du classement", "Concours · Parcours du berger"), { ms: 60_000, f: { mode: "Concours", map: "Parcours du berger", stars: 87 } });
  assert.deepEqual(readDetail("kart", "🏁 1:32.45 · 2e sur 6 (facile) · record battu", "Solo · La ferme"), { v: 2, ms: 92_450, f: { circuit: "La ferme", level: "Facile", record: true } });
  assert.deepEqual(readDetail("chess", "Abandon · cote 812 → 800"), { s: 812, f: { reason: "Abandon" } });
  assert.deepEqual(readDetail("tarot", "éliminé manche 4"), { v: 4 });
  assert.deepEqual(readDetail("sillons", "350 sillons · 425 pts"), { s: 425, v: 350 });
  assert.deepEqual(readDetail("tag-tag", "🐈 1 pt · 2e · 3 manches"), { s: 1, f: { rounds: 3 } });
  assert.deepEqual(readDetail("rural", "🐄 Les Vaches · 2e · 120 pts"), { s: 120 });
});

test("chien de berger, imposteur, loup-garou : moyennes et vainqueurs", () => {
  const dog = (saved: number, ms: number, mode = "Normal"): Rec => ({ at: 5, n: 1, solo: true, ms, f: { mode, map: "Alpage", saved, total: 10, dogs: ["Ranger"] }, p: [{ w: saved === 10 ? 1 : 0 }] });
  const s = gameStats("dog-shepherd", [dog(10, 60_000), dog(5, 120_000)], 2);
  assert.equal(tile(s, "Durée moyenne"), "1 min 30 s");
  assert.equal(tile(s, "Brebis rentrées par partie"), "7,5 sur 10");
  assert.equal(tile(s, "Troupeau au complet"), "50 %");
  // un seul joueur connu suffit pour savoir quel camp a gagné
  const imp = (k: string, w: number): Rec => ({ at: 5, n: 4, f: {}, p: [{ k, w }] });
  assert.equal(tile(gameStats("imposter", [imp("🕵️ Imposteur", 1), imp("🧑‍🤝‍🧑 Équipage", 0), imp("🧑‍🤝‍🧑 Équipage", 1), imp("🕵️ Imposteur", 0)]), "L'imposteur gagne"), "50 %");
  assert.equal(tile(gameStats("werewolf", [imp("🐺 Loup-Garou", 1), imp("🔮 Voyante", 1), imp("🧪 Sorcière", 1), imp("🏹 Chasseur", 1)]), "Les loups gagnent"), "25 %");
});

test("imposteur, loup-garou, mission codée, dessin, petit bac : faits lus dans la salle", () => {
  assert.deepEqual(roomFacts("imposter", { round: 2, gameImposterMode: "decoy", clueMode: "written", imposterIds: ["a"], history: [{ wasImposter: true }] }), { rounds: 2, mode: "decoy", clue: "written", imposters: 1, first: true });
  assert.deepEqual(roomFacts("werewolf", { round: 3, players: [{ role: "wolf" }, { role: "seer" }], deaths: [{ cause: "vote" }] }), { rounds: 3, wolves: 1, deaths: ["vote"] });
  const codes = roomFacts("codes", { reason: "trap", log: [{ team: 0, clue: "mer", n: 2 }, { team: 0, word: "plage", kind: 0 }, { team: 0, word: "lune", kind: 3 }], speed: "normal" });
  assert.deepEqual(codes, { reason: "trap", clues: 1, asked: 2, words: 2, good: 1, speed: "normal" });
  const list: Rec[] = [{ at: 1, n: 6, f: codes, p: [{ k: "🦊 Renards", w: 0 }] }];
  assert.equal(tile(gameStats("codes", list), "Bons mots touchés"), "50 %");
  clean(gameStats("gribouille", [{ at: 1, n: 3, f: roomFacts("gribouille", { gallery: [1, 2], packs: ["facile"] }), p: [{ w: 1, s: 50 }] }]));
  assert.equal(gameStats("petitbac", [{ at: 1, n: 3, f: roomFacts("petitbac", { round: 4, cats: ["animal", "Nos chansons"] }), p: [{ w: 1, s: 50 }] }]).panels[0].lines.length, 2);
});

test("tous les jeux : aucun chiffre cassé, même sans partie", async () => {
  for (const { slug } of PLAYED_GAMES) {
    clean(gameStats(slug, []));
    clean(gameStats(slug, [{ at: 1, n: 2, f: {}, p: [{ w: 1 }] }]));
  }
  const all = await allGameStats();
  assert.equal(all.length, PLAYED_GAMES.length);
  clean(all);
  assert.doesNotMatch(JSON.stringify(all), /Ana Bleu|Bob Vert|Prof Gris/);
});

test("durées lisibles", () => {
  assert.deepEqual([45_000, 200_000, 180_000, 18 * 60_000, 65 * 60_000].map(dur), ["45 s", "3 min 20 s", "3 min", "18 min", "1 h 05"]);
});

test("historique : une partie à plusieurs n'est comptée qu'une fois", () => {
  const e = (result: "win" | "lose", at = 50): HistoryEntry => ({ game: "tag-tag", room: "Salle AB", at, result, players: 4, base: 0, points: 0, detail: "🐈 3 pts · 1er · 3 manches" });
  assert.equal(pastGames("tag-tag", [[e("win"), e("win", 60)], [e("lose")]], Infinity).length, 2);
  assert.equal(pastGames("tag-tag", [[e("win"), e("win", 60)]], 55).length, 1);
});
