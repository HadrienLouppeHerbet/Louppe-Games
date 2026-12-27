import assert from "node:assert/strict";
import { test } from "node:test";
import { backfillPointsOnce, getHistory, logIfEnded, rebuildPoints } from "../lib/history.ts";
import { kv } from "../lib/store.ts";
import { applyGame, getPoints, leaderboard, type Points } from "../lib/points.ts";
import { createClass, register } from "../lib/school.ts";

test("points : barème × coefficient du jeu, rien contre les robots", () => {
  const p: Points = { total: 0, games: {} };
  assert.equal(applyGame(p, "imposter", "win", false), 10); // ×1
  assert.equal(applyGame(p, "rummy", "win", false), 40); // ×4
  assert.equal(applyGame(p, "rummy", "lose", false), 12);
  assert.equal(applyGame(p, "train", "draw", false), 12); // ×2
  assert.equal(applyGame(p, "jeu-inconnu", "lose", false), 3); // ×1 par défaut
  assert.deepEqual(p.games.rummy, { pts: 52, games: 2, wins: 1 });
  assert.equal(p.total, 77);
  // contre les robots : 0 point, et la partie ne compte pas
  assert.equal(applyGame(p, "rummy", "win", true), 0);
  assert.deepEqual(p.games.rummy, { pts: 52, games: 2, wins: 1 });
});

test("points : donnés en fin de partie aux seuls inscrits, classement avec la classe Formateur", async () => {
  const c = await createClass("4e Agri");
  const f = await createClass("Formateur");
  const ana = await register({ prenom: "Ana", nom: "Point", name: "Ana POINT" }, c.id, "motdepasse1");
  const bob = await register({ prenom: "Bob", nom: "Point", name: "Bob POINT" }, c.id, "motdepasse1");
  const prof = await register({ prenom: "Prof", nom: "Point", name: "Prof POINT" }, f.id, "motdepasse1");
  const room = {
    name: "Table 1", phase: "end", gamesPlayed: 1,
    players: [{ name: "Ana POINT" }, { name: "Bob POINT" }, { name: "Robot", bot: true }, { name: "Prof POINT" }],
  };
  const outcomes = () => room.players.map((p, i) => ({ name: p.name, result: i === 0 ? "win" as const : "lose" as const }));
  await logIfEnded("rummy", room, outcomes);
  await logIfEnded("rummy", room, outcomes); // une seule fois par partie
  assert.equal((await getPoints(ana.id)).total, 40);
  assert.equal((await getPoints(bob.id)).total, 12);
  assert.equal((await getHistory(ana.id))[0].points, 40);

  // un invité parmi les joueurs : dans l'historique, mais la partie ne compte que pour le formateur
  const withGuest = { ...room, name: "Table 2", historyLogged: undefined, players: [...room.players, { name: "Invité X" }] };
  await logIfEnded("rummy", withGuest, (r) => r.players.map((p, i) => ({ name: p.name, result: i === 0 ? "win" as const : "lose" as const })));
  assert.deepEqual((await getPoints(ana.id)).games.rummy, { pts: 40, games: 1, wins: 1 });
  assert.equal((await getPoints(bob.id)).total, 12);
  const [g] = await getHistory(ana.id);
  assert.deepEqual([g.room, g.result, g.points, g.guests], ["Table 2", "win", 0, true]);
  assert.equal((await getPoints(prof.id)).total, 24); // défaites aux Tables 1 et 2
  const [gp] = await getHistory(prof.id);
  assert.deepEqual([gp.room, gp.points, gp.guests], ["Table 2", 12, undefined]);
  // le recalcul du classement donne la même chose
  await rebuildPoints();
  assert.equal((await getPoints(prof.id)).total, 24);
  assert.equal((await getPoints(ana.id)).total, 40);

  // seul contre les robots
  const solo = { name: "Solo", phase: "end", gamesPlayed: 1, solo: true, players: [{ name: "Bob POINT" }, { name: "Robot", bot: true }] };
  await logIfEnded("rummy", solo, (r) => r.players.map((p) => ({ name: p.name, result: p.name === "Bob POINT" ? "win" as const : "lose" as const })));
  assert.equal((await getPoints(bob.id)).total, 12); // inchangé
  assert.equal((await getHistory(bob.id))[0].points, 0);

  // exception : un formateur seul contre les robots au Rami gagne des points (et pas dans les autres jeux)
  const profSolo = { name: "Solo", phase: "end", gamesPlayed: 1, solo: true, players: [{ name: "Prof POINT" }, { name: "Robot", bot: true }] };
  const profWins = (r: typeof profSolo) => r.players.map((p) => ({ name: p.name, result: p.bot ? "lose" as const : "win" as const }));
  assert.equal((await getPoints(prof.id)).total, 24); // défaites aux Tables 1 et 2
  await logIfEnded("rummy", profSolo, profWins);
  assert.equal((await getPoints(prof.id)).total, 64); // + victoire ×4
  assert.equal((await getHistory(prof.id))[0].points, 40);
  await logIfEnded("rural", { ...profSolo }, profWins);
  assert.equal((await getPoints(prof.id)).total, 64); // Rural Empire seul : toujours rien

  const board = await leaderboard();
  assert.deepEqual(board.map((r) => r.name).sort(), ["Ana POINT", "Bob POINT", "Prof POINT"]);
  assert.equal(board.find((r) => r.name === "Prof POINT")!.classe, "Formateur");
  assert.equal(board.find((r) => r.id === bob.id)!.games.rummy.games, 1);
});

test("points : classement rétroactif à partir de l'historique", async () => {
  const c = await createClass("3e Retro");
  const zoe = await register({ prenom: "Zoé", nom: "Retro", name: "Zoé RETRO" }, c.id, "motdepasse1");
  // historique d'avant les points (sans champ points), du plus récent au plus ancien
  await kv.set(`history:${zoe.id}`, [
    { game: "rummy", room: "Solo · Zoé RETRO", at: 4, result: "win", players: 3 },
    { game: "train", room: "Train 2", at: 3, result: "draw", players: 4 },
    { game: "imposter", room: "Salle 1", at: 2, result: "lose", players: 5 },
    { game: "rural", room: "Test · Zoé RETRO", at: 1, result: "win", players: 6 },
  ]);
  await backfillPointsOnce();
  const p = await getPoints(zoe.id);
  assert.equal(p.total, 15); // 12 (égalité au train, ×2) + 3 (défaite à l'Imposteur) ; les parties solo ne comptent pas
  assert.deepEqual(Object.keys(p.games).sort(), ["imposter", "train"]);
  assert.deepEqual((await getHistory(zoe.id)).map((e) => e.points), [0, 12, 3, 0]);
  // relancer ne compte rien en double, et une ancienne partie notée avec l'ancien barème est recalculée
  await kv.set(`history:${zoe.id}`, (await getHistory(zoe.id)).map((e) => (e.game === "train" ? { ...e, points: 6 } : e)));
  await rebuildPoints();
  assert.equal((await getPoints(zoe.id)).total, 15);
});

test("points : Échecs ×1 (cote) et Tag-Tag ×2 sur les points fixés par le jeu, recalcul rétroactif sans double coefficient", async () => {
  const p: Points = { total: 0, games: {} };
  assert.equal(applyGame(p, "chess", "win", false, 1, 16), 16); // cote +16, sans coefficient
  assert.equal(applyGame(p, "tag-tag", "win", false, 1, 9), 18); // 3 manches × 3 pts × 2
  assert.equal(applyGame(p, "tag-tag", "lose", false, 2, 0), 0);
  assert.equal(p.games["tag-tag"].games, 2);

  const c = await createClass("2nde Coef");
  const lou = await register({ prenom: "Lou", nom: "Coef", name: "Lou COEF" }, c.id, "motdepasse1");
  // partie d'avant le coefficient (points = base), partie récente (base gardée à part)
  await kv.set(`history:${lou.id}`, [
    { game: "chess", room: "Échiquier", at: 3, result: "win", players: 2, points: 54, base: 18 },
    { game: "tag-tag", room: "Salle 12", at: 2, result: "win", players: 4, points: 9 },
    { game: "chess", room: "Échiquier", at: 1, result: "lose", players: 2, points: 3 },
    { game: "chess", room: "Échiquier", at: 0, result: "win", players: 2, points: 30, base: 10, guests: true }, // avec un invité : hors classement
  ]);
  await rebuildPoints();
  assert.deepEqual((await getHistory(lou.id)).map((e) => [e.base, e.points]), [[18, 18], [9, 18], [3, 3], [10, 0]]);
  assert.equal((await getPoints(lou.id)).total, 39);
  await rebuildPoints(); // relancer ne multiplie pas une deuxième fois
  assert.equal((await getPoints(lou.id)).total, 39);
});
