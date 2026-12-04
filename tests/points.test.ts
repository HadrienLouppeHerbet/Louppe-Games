import assert from "node:assert/strict";
import { test } from "node:test";
import { getHistory, logIfEnded } from "../lib/history.ts";
import { applyGame, getPoints, leaderboard, type Points } from "../lib/points.ts";
import { createClass, register } from "../lib/school.ts";

test("points : barème des parties à plusieurs, rien contre les robots", () => {
  const p: Points = { total: 0, games: {} };
  assert.equal(applyGame(p, "rummy", "win", false), 10);
  assert.equal(applyGame(p, "rummy", "lose", false), 3);
  assert.equal(applyGame(p, "train", "draw", false), 6);
  assert.deepEqual(p.games.rummy, { pts: 13, games: 2, wins: 1 });
  assert.equal(p.total, 19);
  // contre les robots : 0 point, et la partie ne compte pas
  assert.equal(applyGame(p, "rummy", "win", true), 0);
  assert.deepEqual(p.games.rummy, { pts: 13, games: 2, wins: 1 });
});

test("points : donnés en fin de partie aux seuls inscrits, classement sans la classe Formateur", async () => {
  const c = await createClass("4e Agri");
  const f = await createClass("Formateur");
  const ana = await register({ prenom: "Ana", nom: "Point", name: "Ana POINT" }, c.id, "motdepasse1");
  const bob = await register({ prenom: "Bob", nom: "Point", name: "Bob POINT" }, c.id, "motdepasse1");
  await register({ prenom: "Prof", nom: "Point", name: "Prof POINT" }, f.id, "motdepasse1");
  const room = {
    name: "Table 1", phase: "end", gamesPlayed: 1,
    players: [{ name: "Ana POINT" }, { name: "Bob POINT" }, { name: "Invité X" }, { name: "Prof POINT" }],
  };
  const outcomes = () => room.players.map((p, i) => ({ name: p.name, result: i === 0 ? "win" as const : "lose" as const }));
  await logIfEnded("rummy", room, outcomes);
  await logIfEnded("rummy", room, outcomes); // une seule fois par partie
  assert.equal((await getPoints(ana.id)).total, 10);
  assert.equal((await getPoints(bob.id)).total, 3);
  assert.equal((await getHistory(ana.id))[0].points, 10);

  // seul contre les robots
  const solo = { name: "Solo", phase: "end", gamesPlayed: 1, solo: true, players: [{ name: "Bob POINT" }, { name: "Robot", bot: true }] };
  await logIfEnded("rummy", solo, (r) => r.players.map((p) => ({ name: p.name, result: p.name === "Bob POINT" ? "win" as const : "lose" as const })));
  assert.equal((await getPoints(bob.id)).total, 3); // inchangé
  assert.equal((await getHistory(bob.id))[0].points, 0);

  const board = await leaderboard();
  assert.deepEqual(board.map((r) => r.name).sort(), ["Ana POINT", "Bob POINT"]);
  assert.equal(board.find((r) => r.id === bob.id)!.games.rummy.games, 1);
});
