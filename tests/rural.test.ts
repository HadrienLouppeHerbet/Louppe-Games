import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advance, createRoom, endGame, join, kick, pause, rank, resume, scoreOf, skipPhase, startGame, startWithBots, submitPlan, viewFor, vote,
  winningPlan, type Room, type Team,
} from "../lib/rural/logic.ts";
import { EVENT_IDS, type EventId } from "../lib/rural/config.ts";

const T0 = 1_000_000;

/** Salle de 2 communes × 2 élèves, lancée à T0. */
function room(opts: { teams?: number; players?: number; rounds?: number } = {}) {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: opts.teams ?? 2, rounds: opts.rounds ?? 10 });
  for (let i = 0; i < (opts.players ?? 4); i++) join(r, `Élève ${i}`);
  startGame(r, T0, () => 0.42);
  return r;
}
const team = (r: Room, i: number) => r.teams[i];
const mem = (r: Room, i: number) => r.players.filter((p) => p.teamId === r.teams[i].id);
/** Passe la phase en cours (comme le bouton du formateur). */
function skip(r: Room, now = T0) {
  skipPhase(r, now);
}
function toPhase(r: Room, phase: Room["phase"]) {
  for (let i = 0; i < 20 && r.phase !== phase; i++) skip(r);
  assert.equal(r.phase, phase);
}
/** Joue une manche complète : la 1re commune construit `plan` (vote unanime), les autres ne font rien. */
function playRound(r: Room, plan: { b: Parameters<typeof submitPlan>[2] } | null, event?: EventId) {
  toPhase(r, "event");
  if (event) r.deck[r.round - 1] = event;
  toPhase(r, "discussion");
  if (plan) submitPlan(r, mem(r, 0)[0].id, plan.b, T0);
  toPhase(r, "vote");
  if (plan) for (const p of mem(r, 0)) vote(r, p.id, r.proposals[0].id, T0);
  toPhase(r, "build");
  toPhase(r, "summary");
}

test("setup: teams balanced on join, 100 000 € / 100 inhabitants / indicators at 30", () => {
  const r = room({ teams: 3, players: 7 });
  assert.deepEqual(r.teams.map((t) => r.players.filter((p) => p.teamId === t.id).length).sort(), [2, 2, 3]);
  for (const t of r.teams) {
    assert.equal(t.budget, 100000);
    assert.equal(t.population, 100);
    assert.deepEqual(Object.values(t.ind), [30, 30, 30, 30, 30, 30]);
    assert.equal(t.slots.filter(Boolean).length, 0);
  }
  assert.equal(r.phase, "event");
  assert.equal(r.round, 1);
  assert.equal(new Set(r.deck).size, 10);
});

test("score matches the example of the specification (62.5)", () => {
  const t = { ind: { Q: 70, E: 60, N: 80, S: 50, A: 70, T: 0 }, population: 140, budget: 40000 };
  assert.ok(Math.abs(scoreOf(t) - 62.5) < 1e-9);
});

test("phases follow the timers: event 15 s → discussion 60 s → vote 30 s → build 15 s → summary 15 s", () => {
  const r = room();
  assert.equal(r.phaseEndsAt, T0 + 15000);
  advance(r, T0 + 15000);
  assert.equal(r.phase, "discussion");
  advance(r, T0 + 75000);
  assert.equal(r.phase, "vote");
  advance(r, T0 + 105000);
  assert.equal(r.phase, "build");
  advance(r, T0 + 120000);
  assert.equal(r.phase, "summary");
  advance(r, T0 + 135000);
  assert.equal(r.phase, "event");
  assert.equal(r.round, 2);
});

test("invalid plans are refused: too expensive, occupied slot, same slot twice, duplicate unique, out of phase", () => {
  const r = room();
  const p = mem(r, 0)[0].id;
  assert.throws(() => submitPlan(r, p, [{ b: "ferme", slot: 0 }], T0), /concertation/);
  toPhase(r, "discussion");
  assert.throws(() => submitPlan(r, p, [], T0));
  assert.throws(() => submitPlan(r, p, [{ b: "ferme", slot: 0 }, { b: "gite", slot: 0 }], T0), /même emplacement/);
  assert.throws(() => submitPlan(r, p, [{ b: "ecole", slot: 0 }, { b: "ecole", slot: 1 }], T0), /Une seule/);
  assert.throws(() => submitPlan(r, p, [{ b: "ferme", slot: 12 }], T0), /Emplacement/);
  assert.throws(() => submitPlan(r, p, [{ b: "ferme", slot: 0 }, { b: "gite", slot: 1 }, { b: "parc", slot: 2 }], T0), /maximum/);
  team(r, 0).budget = 20000;
  assert.throws(() => submitPlan(r, p, [{ b: "ecole", slot: 0 }], T0), /Budget/);
  team(r, 0).slots[3] = "ferme";
  assert.throws(() => submitPlan(r, p, [{ b: "parc", slot: 3 }], T0), /occupé/);
  submitPlan(r, p, [{ b: "parc", slot: 4 }], T0);
  assert.equal(r.proposals.length, 1);
  // modifier son plan le remplace (un seul plan par élève)
  submitPlan(r, p, [{ b: "sentier", slot: 5 }], T0);
  assert.equal(r.proposals.length, 1);
  assert.equal(r.proposals[0].purchases[0].b, "sentier");
});

test("building: budget debited, building placed, effects added; income paid the same round", () => {
  const r = room();
  playRound(r, { b: [{ b: "ferme", slot: 0 }, { b: "gite", slot: 1 }] }, "exode");
  const t = team(r, 0);
  // 100 000 - 35 000 + revenu (5 000 + 4 000 + 4 000)
  assert.equal(t.budget, 100000 - 35000 + 13000);
  assert.deepEqual(t.slots.slice(0, 2), ["ferme", "gite"]);
  assert.equal(t.ind.E, 30 + 8 + 3);
  assert.equal(t.ind.N, 28);
  assert.equal(t.ind.T, 42);
  // l'autre commune n'a rien acheté : revenu de base seulement
  assert.equal(team(r, 1).budget, 105000);
});

test("vote: plurality, tie → cheapest plan (« ne rien acheter » costs 0), no vote → nothing", () => {
  const r = room({ teams: 2, players: 8 });
  toPhase(r, "discussion");
  const [a, b, c, d] = mem(r, 0);
  submitPlan(r, a.id, [{ b: "ecole", slot: 0 }], T0);
  submitPlan(r, b.id, [{ b: "parc", slot: 0 }], T0 + 1);
  toPhase(r, "vote");
  const [pa, pb] = r.proposals;
  assert.equal(winningPlan(r, r.teams[0].id).winner, null); // aucun vote
  vote(r, a.id, pa.id, T0);
  vote(r, b.id, pb.id, T0);
  assert.equal(winningPlan(r, r.teams[0].id).winner?.id, pb.id); // égalité : le moins cher
  vote(r, c.id, pa.id, T0);
  assert.equal(winningPlan(r, r.teams[0].id).winner?.id, pa.id); // majorité
  vote(r, c.id, "none", T0); // vote modifiable
  vote(r, d.id, "none", T0);
  assert.equal(winningPlan(r, r.teams[0].id).winner, null); // « ne rien acheter » : 2 voix
  for (const p of mem(r, 1)) vote(r, p.id, "none", T0);
  // tout le monde a voté : la phase se termine sans attendre le chrono
  assert.equal(r.phaseEndsAt, T0);
});

test("a vote for a plan of another team or out of phase is rejected", () => {
  const r = room();
  toPhase(r, "discussion");
  submitPlan(r, mem(r, 1)[0].id, [{ b: "parc", slot: 0 }], T0);
  assert.throws(() => vote(r, mem(r, 0)[0].id, "none", T0), /moment/);
  toPhase(r, "vote");
  assert.throws(() => vote(r, mem(r, 0)[0].id, r.proposals[0].id, T0), /équipe/);
});

test("double resolution is impossible: skipping phases never debits twice", () => {
  const r = room({ teams: 2, players: 2 });
  toPhase(r, "discussion");
  submitPlan(r, mem(r, 0)[0].id, [{ b: "ecole", slot: 0 }], T0);
  toPhase(r, "vote");
  vote(r, mem(r, 0)[0].id, r.proposals[0].id, T0);
  vote(r, mem(r, 1)[0].id, "none", T0);
  advance(r, T0);
  advance(r, T0);
  assert.equal(r.phase, "build");
  assert.equal(r.teams[0].budget, 70000);
  advance(r, T0 + 1);
  assert.equal(r.teams[0].budget, 70000);
});

test("events: drought halves farm income, market of producers, tourist season, transition aid", () => {
  const cases: [EventId, number][] = [["secheresse", 5000 + 2000], ["producteurs", 5000 + 4000 + 3000], ["tourisme", 5000 + 4000], ["transition", 5000 + 4000]];
  for (const [ev, gain] of cases) {
    const r = room({ players: 2 });
    r.teams[0].slots[0] = "ferme";
    const before = r.teams[0].budget;
    playRound(r, null, ev);
    assert.equal(r.teams[0].budget - before, gain, ev);
  }
  // saison touristique : +5 000 € par gîte
  const r = room({ players: 2 });
  r.teams[0].slots[0] = "gite";
  r.teams[0].slots[1] = "gite";
  playRound(r, null, "tourisme");
  assert.equal(r.teams[0].budget, 100000 + 5000 + 8000 + 10000);
});

test("events: indicator effects are permanent and bounded", () => {
  const r = room({ teams: 2, players: 2 });
  team(r, 0).slots[0] = "boulangerie";
  playRound(r, null, "commerce");
  assert.equal(team(r, 0).ind.Q, 30);
  assert.equal(team(r, 1).ind.Q, 20);
  playRound(r, null, "soins");
  assert.equal(team(r, 1).ind.Q, 15);
  team(r, 1).ind.Q = 3;
  playRound(r, null, "mobilite");
  assert.equal(team(r, 1).ind.Q, 0); // borné à 0
  team(r, 0).slots[1] = "parc";
  team(r, 0).ind.T = 97;
  playRound(r, null, "patrimoine");
  assert.equal(team(r, 0).ind.T, 100); // borné à 100
  team(r, 0).slots[2] = "fibre";
  playRound(r, null, "fibre");
  assert.equal(team(r, 0).ind.A, 38);
});

test("urban exodus: +20 inhabitants within free places", () => {
  const r = room({ teams: 2, players: 2 });
  team(r, 1).population = 110;
  playRound(r, null, "exode");
  assert.equal(team(r, 0).population, 120);
  assert.equal(team(r, 1).population, 120);
});

test("profiles: a family settles in the only commune that fits; ties → best indicator, then least populated", () => {
  const r = room({ teams: 3, players: 3 });
  // manche 1 : profil « famille » (école + Q ≥ 40)
  team(r, 0).slots[0] = "ecole";
  team(r, 0).ind.Q = 45;
  team(r, 1).slots[0] = "ecole";
  team(r, 1).ind.Q = 50;
  team(r, 2).ind.Q = 90; // pas d'école
  playRound(r, null, "fibre");
  assert.equal(team(r, 1).population, 104);
  assert.equal(team(r, 0).population, 100);
  assert.equal(r.rounds[0].profileTo, team(r, 1).id);
  // manche 2 : télétravailleur, personne ne convient
  playRound(r, null, "fibre");
  assert.equal(r.rounds[1].profileTo, null);
  // manche 3 : artisans, égalité d'indicateur → la moins peuplée
  for (const i of [0, 1]) {
    team(r, i).slots[5] = "veto";
    team(r, i).ind.E = 60;
  }
  playRound(r, null, "fibre");
  assert.equal(r.rounds[2].profileTo, team(r, 0).id);
});

test("profiles need free places", () => {
  const r = room({ players: 2 });
  team(r, 0).slots[0] = "ecole";
  team(r, 0).ind.Q = 80;
  team(r, 0).population = 118;
  playRound(r, null, "fibre");
  assert.equal(team(r, 0).population, 118);
});

test("game ends after the last round with a ranking; ties → environment, then quality of life", () => {
  const r = room({ rounds: 3 });
  for (let i = 0; i < 3; i++) playRound(r, null, "fibre");
  skip(r);
  assert.equal(r.phase, "end");
  assert.equal(r.ranking.length, 2);
  // égalité de score : meilleur environnement
  const a = { id: "a", score: 50, ind: { Q: 10, E: 0, N: 60, S: 0, A: 0, T: 0 } } as unknown as Team;
  const b = { id: "b", score: 50, ind: { Q: 90, E: 0, N: 40, S: 0, A: 0, T: 0 } } as unknown as Team;
  assert.deepEqual(rank([b, a]).order, ["a", "b"]);
  assert.deepEqual(rank([b, a]).winners, ["a"]);
  const c = { ...a, id: "c" } as Team;
  assert.deepEqual(rank([a, c]).winners.sort(), ["a", "c"]); // victoire partagée
});

test("pause keeps the remaining time and blocks transitions", () => {
  const r = room();
  pause(r, T0 + 5000);
  assert.equal(r.paused, 10000);
  advance(r, T0 + 999999);
  assert.equal(r.phase, "event");
  resume(r, T0 + 50000);
  assert.equal(r.phaseEndsAt, T0 + 60000);
});

test("kicking a player removes their plan and the votes for it", () => {
  const r = room({ players: 6 });
  toPhase(r, "discussion");
  const [a, b] = mem(r, 0);
  submitPlan(r, a.id, [{ b: "parc", slot: 0 }], T0);
  toPhase(r, "vote");
  vote(r, b.id, r.proposals[0].id, T0);
  kick(r, a.id, T0);
  assert.equal(r.proposals.length, 0);
  assert.equal(r.votes[b.id], undefined);
});

test("views: plans and votes are only visible inside the team; the projector only sees counts", () => {
  const r = room();
  toPhase(r, "discussion");
  submitPlan(r, mem(r, 0)[0].id, [{ b: "parc", slot: 0 }], T0);
  assert.equal(viewFor(r, mem(r, 0)[1].id, false).proposals.length, 1);
  assert.equal(viewFor(r, mem(r, 1)[0].id, false).proposals.length, 0);
  assert.equal(viewFor(r, null, false).proposals.length, 0);
  assert.equal(viewFor(r, null, false).teams[0].plans, 1);
  assert.equal(viewFor(r, null, true).proposals.length, 1);
  assert.equal(JSON.stringify(viewFor(r, null, false)).includes(r.deck[1]) && r.deck[1] !== r.deck[0] ? "leak" : "ok", "ok");
});

test("a full test game with bots runs 10 rounds to the end", () => {
  const r = createRoom({ name: "B", maxPlayers: 30, teams: 4 });
  join(r, "Prof Test");
  startWithBots(r, T0, () => 0.3);
  assert.equal(r.players.length, 8);
  let now = T0;
  for (let i = 0; i < 200 && r.phase !== "end"; i++) {
    now += 20000;
    advance(r, now);
    // le seul humain vote « rien » pour ne pas bloquer
    if (r.phase === "vote" && !r.votes[r.players[0].id]) vote(r, r.players[0].id, "none", now);
  }
  assert.equal(r.phase, "end");
  assert.equal(r.rounds.length, 10);
  assert.deepEqual([...r.deck].sort(), [...EVENT_IDS].sort());
  for (const t of r.teams) {
    assert.ok(t.budget >= 0);
    assert.ok(Object.values(t.ind).every((v) => v >= 0 && v <= 100));
  }
});

test("ending the game early shows the ranking", () => {
  const r = room();
  endGame(r);
  assert.equal(r.phase, "end");
  assert.equal(r.ranking.length, 2);
});
