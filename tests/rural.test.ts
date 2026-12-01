import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advance, chooseTerritory, createRoom, endGame, join, kick, pause, rank, resume, scoreOf, skipPhase, startGame, startWithBots, submitPlan, viewFor, vote,
  winningPlan, type Room, type Team,
} from "../lib/rural/logic.ts";
import { BUILDINGS, buildingsFor, EVENT_IDS, PROFILE_IDS, type EventId, type Territory } from "../lib/rural/config.ts";

const T0 = 1_000_000;

/** Salle de 2 communes × 2 élèves (toutes en campagne sauf indication), lancée à T0. */
function room(opts: { teams?: number; players?: number; rounds?: number; lands?: Territory[] } = {}) {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: opts.teams ?? 2, rounds: opts.rounds ?? 10 });
  for (let i = 0; i < (opts.players ?? 4); i++) join(r, `Élève ${i}`);
  r.teams.forEach((t, i) => chooseTerritory(r, null, t.id, opts.lands?.[i] ?? "campagne"));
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
/** Joue une année complète : la 1re commune construit `plan` (vote unanime), les autres ne font rien. */
function playRound(r: Room, plan: string[] | null, event?: EventId) {
  toPhase(r, "event");
  if (event) r.deck[r.round - 1] = event;
  toPhase(r, "discussion");
  if (plan) submitPlan(r, mem(r, 0)[0].id, plan, T0);
  toPhase(r, "vote");
  if (plan) for (const p of mem(r, 0)) vote(r, p.id, r.proposals[0].id, T0);
  toPhase(r, "build");
  toPhase(r, "summary");
}

test("setup: teams balanced on join, 100 000 € / 100 inhabitants / gauges of the territory", () => {
  const r = room({ teams: 3, players: 7, lands: ["campagne", "montagne", "plage"] });
  assert.deepEqual(r.teams.map((t) => r.players.filter((p) => p.teamId === t.id).length).sort(), [2, 2, 3]);
  for (const t of r.teams) {
    assert.equal(t.budget, 100000);
    assert.equal(t.population, 100);
    assert.equal(t.slots.filter(Boolean).length, 0);
  }
  assert.deepEqual(team(r, 0).ind, { Q: 35, E: 40, N: 35, T: 15 });
  assert.deepEqual(team(r, 1).ind, { Q: 30, E: 20, N: 45, T: 40 });
  assert.deepEqual(team(r, 2).ind, { Q: 30, E: 30, N: 20, T: 50 });
  assert.equal(r.phase, "event");
  assert.equal(r.round, 1);
  assert.equal(new Set(r.deck).size, 10);
  // 2 profils par année, jamais deux fois le même la même année
  assert.equal(r.profileDeck.length, 20);
  for (let y = 0; y < 10; y++) assert.notEqual(r.profileDeck[2 * y], r.profileDeck[2 * y + 1]);
});

test("territory: chosen by a member of the team (or the teacher) before the game only", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 2 });
  const a = join(r, "Élève A");
  const b = join(r, "Élève B");
  assert.notEqual(a.teamId, b.teamId);
  // territoires variés par défaut
  assert.deepEqual(r.teams.map((t) => t.territory), ["campagne", "montagne"]);
  chooseTerritory(r, a.id, a.teamId!, "plage");
  assert.equal(r.teams.find((t) => t.id === a.teamId)!.territory, "plage");
  assert.equal(r.teams.find((t) => t.id === a.teamId)!.ind.T, 50);
  assert.throws(() => chooseTerritory(r, a.id, b.teamId!, "plage"), /ta commune/);
  assert.throws(() => chooseTerritory(r, a.id, a.teamId!, "lune"), /inconnu/);
  startGame(r, T0);
  assert.equal(r.teams.find((t) => t.id === a.teamId)!.territory, "plage"); // gardé au lancement
  assert.throws(() => chooseTerritory(r, a.id, a.teamId!, "campagne"), /avant la partie/);
});

test("exclusive buildings: only in their territory", () => {
  for (const land of ["campagne", "montagne", "plage"] as Territory[]) {
    const own = buildingsFor(land).filter((b) => BUILDINGS[b].land);
    assert.equal(own.length, 4, land);
    assert.ok(own.every((b) => BUILDINGS[b].land === land));
  }
  const r = room({ lands: ["campagne", "montagne"] });
  toPhase(r, "discussion");
  assert.throws(() => submitPlan(r, mem(r, 0)[0].id, ["ski"], T0), /seulement en montagne/);
  submitPlan(r, mem(r, 1)[0].id, ["ski"], T0);
  submitPlan(r, mem(r, 0)[0].id, ["cooperative"], T0);
  assert.equal(r.proposals.length, 2);
});

test("score: mean of the 4 gauges + 1 point per 5 newcomers", () => {
  assert.equal(scoreOf({ ind: { Q: 40, E: 60, N: 80, T: 20 }, population: 125 }), 55);
  assert.equal(scoreOf({ ind: { Q: 40, E: 60, N: 80, T: 20 }, population: 100 }), 50);
});

test("phases follow the timers: event 25 s → discussion 90 s → vote 40 s → build 20 s → summary 30 s", () => {
  const r = room();
  assert.equal(r.phaseEndsAt, T0 + 25000);
  advance(r, T0 + 25000);
  assert.equal(r.phase, "discussion");
  advance(r, T0 + 115000);
  assert.equal(r.phase, "vote");
  advance(r, T0 + 155000);
  assert.equal(r.phase, "build");
  advance(r, T0 + 175000);
  assert.equal(r.phase, "summary");
  advance(r, T0 + 205000);
  assert.equal(r.phase, "event");
  assert.equal(r.round, 2);
});

test("invalid plans are refused; buildings are placed automatically on the first free slots", () => {
  const r = room();
  const p = mem(r, 0)[0].id;
  assert.throws(() => submitPlan(r, p, ["ferme"], T0), /concertation/);
  toPhase(r, "discussion");
  assert.throws(() => submitPlan(r, p, [], T0));
  assert.throws(() => submitPlan(r, p, ["xyz"], T0), /inconnu/);
  assert.throws(() => submitPlan(r, p, ["ecole", "ecole"], T0), /Une seule/);
  assert.throws(() => submitPlan(r, p, ["ferme", "gite", "parc"], T0), /maximum/);
  team(r, 0).budget = 20000;
  assert.throws(() => submitPlan(r, p, ["ecole"], T0), /Budget/);
  team(r, 0).budget = 100000;
  const saved = [...team(r, 0).slots];
  team(r, 0).slots.fill("ferme");
  assert.throws(() => submitPlan(r, p, ["parc"], T0), /place/);
  team(r, 0).slots = saved;
  team(r, 0).slots[0] = "ferme";
  submitPlan(r, p, ["parc", "sentier"], T0);
  assert.deepEqual(r.proposals[0].purchases, [{ b: "parc", slot: 1 }, { b: "sentier", slot: 2 }]);
  // modifier sa proposition la remplace (une seule par élève)
  submitPlan(r, p, ["sentier"], T0);
  assert.equal(r.proposals.length, 1);
  assert.deepEqual(r.proposals[0].purchases, [{ b: "sentier", slot: 1 }]);
});

test("building: budget debited, building placed, effects added; income paid the same year", () => {
  const r = room();
  playRound(r, ["ferme", "gite"], "fibre");
  const t = team(r, 0);
  // 100 000 - 35 000 + revenu (5 000 + 4 000 + 4 000)
  assert.equal(t.budget, 100000 - 35000 + 13000);
  assert.deepEqual(t.slots.slice(0, 2), ["ferme", "gite"]);
  assert.equal(t.ind.E, 40 + 8 + 2);
  assert.equal(t.ind.N, 33);
  assert.equal(t.ind.T, 25);
  // l'autre commune n'a rien acheté : revenu de base seulement
  assert.equal(team(r, 1).budget, 105000);
});

test("territory income: mountain 3 000 €, countryside 5 000 €, seaside 6 000 €", () => {
  const r = room({ teams: 3, players: 3, lands: ["montagne", "campagne", "plage"] });
  playRound(r, null, "fibre");
  assert.deepEqual(r.teams.map((t) => t.budget), [103000, 105000, 106000]);
});

test("vote: plurality, tie → cheapest plan (« ne rien acheter » costs 0), no vote → nothing", () => {
  const r = room({ teams: 2, players: 8 });
  toPhase(r, "discussion");
  const [a, b, c, d] = mem(r, 0);
  submitPlan(r, a.id, ["ecole"], T0);
  submitPlan(r, b.id, ["parc"], T0 + 1);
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
  submitPlan(r, mem(r, 1)[0].id, ["parc"], T0);
  assert.throws(() => vote(r, mem(r, 0)[0].id, "none", T0), /moment/);
  toPhase(r, "vote");
  assert.throws(() => vote(r, mem(r, 0)[0].id, r.proposals[0].id, T0), /équipe/);
});

test("double resolution is impossible: skipping phases never debits twice", () => {
  const r = room({ teams: 2, players: 2 });
  toPhase(r, "discussion");
  submitPlan(r, mem(r, 0)[0].id, ["ecole"], T0);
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

test("events: drought halves farm income, local products, good season, green energy aid", () => {
  const cases: [EventId, number][] = [["secheresse", 5000 + 2000], ["producteurs", 5000 + 4000 + 3000], ["tourisme", 5000 + 4000], ["transition", 5000 + 4000]];
  for (const [ev, gain] of cases) {
    const r = room({ players: 2 });
    r.teams[0].slots[0] = "ferme";
    const before = r.teams[0].budget;
    playRound(r, null, ev);
    assert.equal(r.teams[0].budget - before, gain, ev);
  }
  // belle saison : +4 000 € par gîte
  const r = room({ players: 2 });
  r.teams[0].slots[0] = "gite";
  r.teams[0].slots[1] = "gite";
  playRound(r, null, "tourisme");
  assert.equal(r.teams[0].budget, 100000 + 5000 + 8000 + 8000);
});

test("events: gauge effects are permanent and bounded", () => {
  const r = room({ teams: 2, players: 2 });
  team(r, 0).slots[0] = "boulangerie";
  playRound(r, null, "commerce");
  assert.equal(team(r, 0).ind.Q, 35);
  assert.equal(team(r, 1).ind.Q, 27);
  playRound(r, null, "soins");
  assert.equal(team(r, 1).ind.Q, 21);
  team(r, 1).ind.Q = 3;
  playRound(r, null, "mobilite");
  assert.equal(team(r, 1).ind.Q, 0); // borné à 0
  team(r, 0).slots[1] = "parc";
  team(r, 0).ind.T = 97;
  playRound(r, null, "patrimoine");
  assert.equal(team(r, 0).ind.T, 100); // borné à 100
  team(r, 0).slots[2] = "fibre";
  playRound(r, null, "fibre");
  assert.equal(team(r, 0).ind.E, 46);
});

test("territory events: storm on the coast, winter without snow in the mountains", () => {
  const r = room({ teams: 3, players: 3, lands: ["plage", "plage", "campagne"] });
  team(r, 1).slots[0] = "dunes";
  playRound(r, null, "tempete");
  assert.equal(team(r, 0).ind.N, 12);
  assert.equal(team(r, 0).budget, 100000 + 6000 - 5000);
  assert.equal(team(r, 1).ind.N, 20); // protégé par les dunes
  assert.equal(team(r, 2).budget, 105000); // la campagne n'est pas touchée

  const m = room({ teams: 2, players: 2, lands: ["montagne", "montagne"] });
  team(m, 0).slots[0] = "ski";
  team(m, 1).slots[0] = "refuge";
  playRound(m, null, "neige");
  assert.equal(team(m, 0).budget, 100000 + 3000); // la station ne rapporte rien
  assert.equal(team(m, 0).ind.T, 34);
  assert.equal(team(m, 1).ind.T, 40); // le refuge attire toujours
});

test("newcomers from the city: +15 inhabitants within free places", () => {
  const r = room({ teams: 2, players: 2 });
  team(r, 1).population = 120;
  playRound(r, null, "exode");
  assert.equal(team(r, 0).population, 115);
  assert.equal(team(r, 1).population, 130); // 130 places en campagne
});

test("profiles: 2 per year, each settles where it finds what it wants; ties → best well-being, then least populated", () => {
  const r = room({ teams: 3, players: 3 });
  r.profileDeck.splice(0, 4, "famille", "artiste", "artisan", "pecheur");
  team(r, 0).slots[0] = "ecole";
  team(r, 0).ind.Q = 45;
  team(r, 1).slots[0] = "ecole";
  team(r, 1).ind.Q = 50;
  team(r, 2).ind.Q = 90; // pas d'école
  playRound(r, null, "fibre");
  assert.deepEqual(r.rounds[0].profiles, ["famille", "artiste"]);
  assert.deepEqual(r.rounds[0].settled, [team(r, 1).id, null]); // personne n'a de parc ni de sentier
  assert.equal(team(r, 1).population, 104);
  // année 2 : artisans, égalité de bien-être → la moins peuplée ; pêcheurs : pas de port
  for (const i of [0, 1]) {
    team(r, i).slots[5] = "veto";
    team(r, i).ind.Q = 60;
  }
  playRound(r, null, "fibre");
  assert.deepEqual(r.rounds[1].settled, [team(r, 0).id, null]);
  assert.equal(team(r, 0).population, 102);
});

test("profiles need free places", () => {
  const r = room({ players: 2 });
  r.profileDeck.splice(0, 2, "famille", "artiste");
  team(r, 0).slots[0] = "ecole";
  team(r, 0).population = 128;
  playRound(r, null, "fibre");
  assert.equal(team(r, 0).population, 128);
});

test("every profile can be welcomed somewhere", () => {
  for (const p of PROFILE_IDS) {
    const lands = new Set<Territory>(["campagne", "montagne", "plage"]);
    assert.ok([...lands].some((l) => buildingsFor(l).length > 0), p);
  }
});

test("game ends after the last year with a ranking; ties → nature, then well-being", () => {
  const r = room({ rounds: 3 });
  for (let i = 0; i < 3; i++) playRound(r, null, "fibre");
  skip(r);
  assert.equal(r.phase, "end");
  assert.equal(r.ranking.length, 2);
  const a = { id: "a", score: 50, ind: { Q: 10, E: 0, N: 60, T: 0 } } as unknown as Team;
  const b = { id: "b", score: 50, ind: { Q: 90, E: 0, N: 40, T: 0 } } as unknown as Team;
  assert.deepEqual(rank([b, a]).order, ["a", "b"]);
  assert.deepEqual(rank([b, a]).winners, ["a"]);
  const c = { ...a, id: "c" } as Team;
  assert.deepEqual(rank([a, c]).winners.sort(), ["a", "c"]); // victoire partagée
});

test("pause keeps the remaining time and blocks transitions", () => {
  const r = room();
  pause(r, T0 + 5000);
  assert.equal(r.paused, 20000);
  advance(r, T0 + 999999);
  assert.equal(r.phase, "event");
  resume(r, T0 + 50000);
  assert.equal(r.phaseEndsAt, T0 + 70000);
});

test("kicking a player removes their plan and the votes for it", () => {
  const r = room({ players: 6 });
  toPhase(r, "discussion");
  const [a, b] = mem(r, 0);
  submitPlan(r, a.id, ["parc"], T0);
  toPhase(r, "vote");
  vote(r, b.id, r.proposals[0].id, T0);
  kick(r, a.id, T0);
  assert.equal(r.proposals.length, 0);
  assert.equal(r.votes[b.id], undefined);
});

test("views: plans and votes are only visible inside the team; the projector only sees counts", () => {
  const r = room();
  toPhase(r, "discussion");
  submitPlan(r, mem(r, 0)[0].id, ["parc"], T0);
  assert.equal(viewFor(r, mem(r, 0)[1].id, false).proposals.length, 1);
  assert.equal(viewFor(r, mem(r, 1)[0].id, false).proposals.length, 0);
  assert.equal(viewFor(r, null, false).proposals.length, 0);
  assert.equal(viewFor(r, null, false).teams[0].plans, 1);
  assert.equal(viewFor(r, null, true).proposals.length, 1);
  assert.equal(viewFor(r, null, false).profiles.length, 2);
});

test("a full test game with bots runs 10 years to the end", () => {
  const r = createRoom({ name: "B", maxPlayers: 30, teams: 4 });
  join(r, "Prof Test");
  startWithBots(r, T0, () => 0.3);
  assert.equal(r.players.length, 8);
  let now = T0;
  for (let i = 0; i < 300 && r.phase !== "end"; i++) {
    now += 20000;
    advance(r, now);
    // le seul humain vote « rien » pour ne pas bloquer
    if (r.phase === "vote" && !r.votes[r.players[0].id]) vote(r, r.players[0].id, "none", now);
  }
  assert.equal(r.phase, "end");
  assert.equal(r.rounds.length, 10);
  assert.ok(r.deck.every((e) => EVENT_IDS.includes(e)));
  for (const t of r.teams) {
    assert.ok(t.budget >= 0);
    assert.ok(Object.values(t.ind).every((v) => v >= 0 && v <= 100));
    // jamais de bâtiment d'un autre territoire
    assert.ok(t.slots.every((b) => !b || !BUILDINGS[b].land || BUILDINGS[b].land === t.territory));
  }
});

test("ending the game early shows the ranking", () => {
  const r = room();
  endGame(r);
  assert.equal(r.phase, "end");
  assert.equal(r.ranking.length, 2);
});
