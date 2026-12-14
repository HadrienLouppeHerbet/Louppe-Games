import assert from "node:assert/strict";
import { test } from "node:test";
import {
  lobbyRules, addTeam, advance, approve, timerAdd, chooseTerritory, moveToTeam, pickTeam, removeTeam, setSettings, createRoom, createSolo, eventMoney, join, kick, nextPhase, place, placerOf, planCost, priceOf, propose, setEvent,
  soloNext, soloReplay, startGame, currentProfiles, ensureReachableProfiles, reachableProfiles, startWithBots, statsOf, unplace, viewFor, vote, winningPlan, yearIncome, type Room,
} from "../lib/rural/logic.ts";
import { activeRules, at, bestSpot, cellsFor, CELLS, checkProfile, computeStats, placeError, preview, scoreOf, terrainOf } from "../lib/rural/board.ts";
import { BUILDINGS, BUILDING_IDS, EVENT_IDS, EVENTS, GRID, grantFor, PROFILE_HELP_UNTIL, PROFILE_IDS, PROFILES, TERRITORY_IDS, tiersFor, type Territory } from "../lib/rural/config.ts";

/** Salle de 2 communes × 2 élèves, lancée (année 1, phase « Événement »). */
function room(lands: Territory[] = ["campagne", "campagne"], players = 4) {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: lands.length, rounds: 8 });
  for (let i = 0; i < players; i++) join(r, `Élève ${i}`);
  r.teams.forEach((t, i) => chooseTerritory(r, null, t.id, lands[i]));
  startGame(r, () => 0.42);
  return r;
}
const mem = (r: Room, i: number) => r.players.filter((p) => p.teamId === r.teams[i].id);
function toPhase(r: Room, phase: Room["phase"]) {
  for (let i = 0; i < 20 && r.phase !== phase; i++) nextPhase(r);
  assert.equal(r.phase, phase);
}
/** Première parcelle libre d'un terrain donné. */
const cellOf = (land: Territory, terrain: string, skip = 0) => terrainOf(land).map((x, i) => (x === terrain ? i : -1)).filter((i) => i >= 0)[skip];

test("cartes : 3 territoires de 7 × 7, la campagne a le plus de terrain à bâtir", () => {
  const count = (l: Territory, t: string) => terrainOf(l).filter((x) => x === t).length;
  for (const l of TERRITORY_IDS) assert.equal(terrainOf(l).length, GRID * GRID);
  assert.ok(count("campagne", "constructible") + count("campagne", "agricole") > count("montagne", "constructible") + count("montagne", "agricole"));
  assert.ok(count("littoral", "mer") >= GRID);
  assert.ok(count("montagne", "pente") >= 2);
});

test("placement : terrain, parcelle occupée, bord de carte, terrain à toucher", () => {
  const plage = cellOf("littoral", "plage");
  assert.match(placeError("campagne", "ecole", [cellOf("campagne", "foret")], []) ?? "", /forêt/);
  assert.equal(placeError("campagne", "ecole", [cellOf("campagne", "constructible")], []), null);
  const c = cellOf("campagne", "constructible");
  assert.match(placeError("campagne", "parc", [c], [{ id: "x", b: "ecole", cells: [c] }]) ?? "", /déjà prise/);
  // 2 parcelles : la seconde sort de la carte
  assert.equal(cellsFor("gare", at(GRID - 1, 0), "x"), null);
  assert.deepEqual(cellsFor("gare", at(2, 2), "y"), [at(2, 2), at(2, 3)]);
  // le port doit toucher la mer
  const farFromSea = terrainOf("littoral").findIndex((x, i) => x === "constructible" && i < GRID);
  assert.match(placeError("littoral", "nautique", [plage], []) ?? "ok", /ok|mer/);
  assert.match(placeError("littoral", "voile", [farFromSea], []) ?? "", /prairie/);
  assert.ok(CELLS === 49);
});

test("voisinage : une règle compte une seule fois, et les indicateurs sont recalculés (jamais cumulés)", () => {
  // logements entourés de 2 parcs : Qualité de vie +1 (règle « près de la nature ») une seule fois
  const L = terrainOf("campagne");
  const spot = L.findIndex((x, i) => x === "constructible" && [i - 1, i + 1].every((n) => L[n] === "constructible") && i % GRID > 0 && i % GRID < GRID - 1);
  assert.ok(spot >= 0);
  const base = { territory: "campagne" as Territory, population: 100, buildings: [{ id: "l", b: "logements" as const, cells: [spot] }] };
  const alone = computeStats(base);
  const two = computeStats({ ...base, buildings: [...base.buildings, { id: "p1", b: "parc", cells: [spot - 1] }, { id: "p2", b: "parc", cells: [spot + 1] }] });
  const rules = activeRules("campagne", [...base.buildings, { id: "p1", b: "parc", cells: [spot - 1] }, { id: "p2", b: "parc", cells: [spot + 1] }]);
  assert.equal(rules.filter((r) => r.owner === "l").length, 1);
  assert.equal(two.ind.vie - alone.ind.vie, 2 + 2 + 1); // 2 parcs (+2 chacun) + la règle des logements (+1)
  // recalcul : le même calcul deux fois donne la même chose
  assert.deepEqual(computeStats(base), alone);
});

test("prévisualisation : vert pour un bonus, orange pour une nuisance ou un risque, rouge si impossible", () => {
  const L = terrainOf("campagne");
  const c = L.findIndex((x, i) => x === "constructible" && L[i + 1] === "constructible" && i % GRID < GRID - 1);
  const t = { territory: "campagne" as Territory, population: 100, buildings: [{ id: "l", b: "logements" as const, cells: [c] }] };
  assert.equal(preview(t, "transport", [c + 1]).tone, "good"); // bus près des logements
  assert.equal(preview(t, "usine", [c + 1]).tone, "bad"); // usine près des logements
  assert.equal(preview(t, "ecole", [c]).tone, "no");
  // la nuisance d'un voisin compte aussi : poser des logements à côté d'une usine
  const t2 = { ...t, buildings: [{ id: "u", b: "usine" as const, cells: [c] }] };
  const p = preview(t2, "logements", [c + 1]);
  assert.equal(p.tone, "bad");
  assert.ok(p.gained.some((g) => g.b === "usine" && !g.good));
  // risque : à côté du lac (montagne)
  const M = terrainOf("montagne");
  const nearLake = M.findIndex((x, i) => x === "constructible" && [i - 1, i + 1, i - GRID, i + GRID].some((n) => M[n] === "riviere"));
  assert.ok(nearLake >= 0);
  assert.ok(preview({ territory: "montagne", population: 100, buildings: [] }, "parc", [nearLake]).risk);
});

test("les phases ne passent qu'à la main, dans l'ordre", () => {
  const r = room();
  assert.equal(r.phase, "event");
  advance(r);
  assert.equal(r.phase, "event");
  const seen = [r.phase];
  for (let i = 0; i < 8; i++) {
    nextPhase(r);
    seen.push(r.phase);
  }
  assert.deepEqual(seen, ["event", "profiles", "proposals", "discussion", "vote", "placement", "settle", "summary", "event"]);
  assert.equal(r.round, 2);
});

test("idées : privées pendant « Mon idée », visibles par l'équipe pendant la concertation", () => {
  const r = room();
  toPhase(r, "proposals");
  const [a, b] = mem(r, 0);
  const other = mem(r, 1)[0];
  propose(r, a.id, ["logements"]);
  assert.equal(viewFor(r, b.id, false).proposals.length, 0);
  assert.equal(viewFor(r, a.id, false).proposals.length, 1);
  assert.equal(viewFor(r, null, true).proposals.length, 1);
  nextPhase(r);
  assert.equal(viewFor(r, b.id, false).proposals.length, 1);
  assert.equal(viewFor(r, other.id, false).proposals.length, 0);
  // aucune dépense, rien sur la carte
  assert.equal(r.teams[0].budget, 100000);
  assert.equal(r.teams[0].buildings.length, 0);
});

test("idées refusées : budget, territoire, année de découverte, unique", () => {
  const r = room(["campagne", "montagne"]);
  toPhase(r, "proposals");
  const a = mem(r, 0)[0];
  assert.throws(() => propose(r, a.id, ["ski"]), /montagne/);
  assert.throws(() => propose(r, a.id, ["gare"]), /année 3/);
  assert.throws(() => propose(r, a.id, ["ecole", "ecole"]), /Une seule/);
  assert.throws(() => propose(r, a.id, ["logements", "logements", "logements"]), /Au maximum 2/);
  r.teams[0].budget = 5000;
  assert.throws(() => propose(r, a.id, ["logements"]), /Budget/);
});

/** Joue une année jusqu'au placement : l'équipe 0 achète `list` à l'unanimité. */
function buy(r: Room, list: string[]) {
  toPhase(r, "proposals");
  const [a, b] = mem(r, 0);
  propose(r, a.id, list);
  toPhase(r, "vote");
  const plan = r.proposals.find((x) => x.playerId === a.id)!.id;
  vote(r, a.id, plan);
  vote(r, b.id, plan);
  for (const p of mem(r, 1)) vote(r, p.id, "none");
  nextPhase(r);
  assert.equal(r.phase, "placement");
}

test("vote : l'idée achetée va dans la réserve (pas sur la carte), le budget est débité", () => {
  const r = room();
  buy(r, ["logements", "boulangerie"]);
  const t = r.teams[0];
  assert.equal(t.budget, 100000 - 25000);
  assert.deepEqual(t.reserve.map((x) => x.b), ["logements", "boulangerie"]);
  assert.equal(t.buildings.length, 0);
  assert.equal(r.teams[1].reserve.length, 0);
});

test("vote : égalité → la moins chère ; personne ne vote → rien", () => {
  const r = room();
  toPhase(r, "proposals");
  const [a, b] = mem(r, 0);
  propose(r, a.id, ["ecole"]);
  propose(r, b.id, ["parc"]);
  toPhase(r, "vote");
  vote(r, a.id, r.proposals[0].id);
  vote(r, b.id, r.proposals[1].id);
  assert.deepEqual(winningPlan(r, r.teams[0].id).winner?.buildings, ["parc"]);
  assert.equal(winningPlan(r, r.teams[1].id).winner, null);
});

test("économiser : un élève peut proposer de ne rien acheter, une voix pour cette idée compte pour « ne rien acheter »", () => {
  const r = room();
  toPhase(r, "proposals");
  const [a, b] = mem(r, 0);
  propose(r, a.id, []);
  propose(r, b.id, ["parc"]);
  assert.deepEqual(r.proposals.find((x) => x.playerId === a.id)!.buildings, []);
  toPhase(r, "vote");
  const save = r.proposals.find((x) => x.playerId === a.id)!.id;
  vote(r, a.id, save);
  assert.equal(r.votes[a.id], "none");
  vote(r, b.id, save);
  assert.equal(winningPlan(r, r.teams[0].id).winner, null);
  nextPhase(r);
  assert.equal(r.teams[0].budget, 100000);
  assert.equal(r.teams[0].reserve.length, 0);
});

test("placement : seul l'architecte de l'année place et valide, sans chevauchement, puis construction", () => {
  const r = room();
  buy(r, ["logements", "transport"]);
  const t = r.teams[0];
  const a = placerOf(r, t)!;
  const b = mem(r, 0).find((p) => p.id !== a.id)!;
  const [l, bus] = t.reserve;
  const c = cellOf("campagne", "constructible");
  // l'autre élève ne peut ni placer ni valider
  assert.throws(() => place(r, b.id, l.id, c), new RegExp(`c'est ${a.name}`));
  place(r, a.id, l.id, c);
  assert.throws(() => unplace(r, b.id, l.id), /qui place/);
  assert.throws(() => place(r, a.id, bus.id, c), /déjà prise/);
  assert.throws(() => approve(r, a.id), /tous les bâtiments/);
  place(r, a.id, bus.id, cellOf("campagne", "constructible", 2));
  unplace(r, a.id, bus.id);
  place(r, a.id, bus.id, c + 1);
  assert.throws(() => approve(r, b.id), /qui place/);
  approve(r, a.id);
  assert.equal(t.buildings.length, 2);
  assert.equal(t.reserve.length, 0);
  assert.deepEqual(t.buildings.find((x) => x.b === "logements")!.cells, [c]);
});

test("placement : l'architecte change chaque année ; s'il part, le suivant prend la main", () => {
  const r = room(["campagne", "campagne"], 6);
  const t = r.teams[0];
  const team = mem(r, 0).map((p) => p.id);
  const seen: string[] = [];
  for (let year = 1; year <= 3; year++) {
    assert.equal(r.round, year);
    seen.push(placerOf(r, t)!.id);
    toPhase(r, "summary");
    nextPhase(r);
  }
  // 3 élèves dans la commune : chacun son tour
  assert.deepEqual([...seen].sort(), [...team].sort());
  assert.equal(placerOf(r, t)!.id, seen[0]);
  // l'architecte est exclu pendant le placement : un autre élève de la commune prend la main et peut valider
  buy(r, ["logements"]);
  const gone = placerOf(r, t)!;
  kick(r, gone.id);
  const next = placerOf(r, t)!;
  assert.notEqual(next.id, gone.id);
  assert.equal(next.teamId, t.id);
  place(r, next.id, t.reserve[0].id, cellOf("campagne", "constructible"));
  approve(r, next.id);
  assert.equal(t.reserve.length, 0);
});

test("placement : l'enseignant passe la phase, les bâtiments non placés le sont au meilleur endroit", () => {
  const r = room();
  buy(r, ["logements"]);
  nextPhase(r);
  assert.equal(r.phase, "settle");
  assert.equal(r.teams[0].buildings.length, 1);
  assert.deepEqual(r.pending![0].autoPlaced, ["logements"]);
});

test("installation : un profil s'installe si toutes ses conditions sont remplies (✅ / ❌ expliqués)", () => {
  const t = { territory: "campagne" as Territory, population: 100, buildings: [] as { id: string; b: "ecole"; cells: number[] }[] };
  const c = checkProfile("famille", t, computeStats(t));
  assert.equal(c.ok, false);
  assert.ok(c.conditions.some((x) => !x.ok && /École/.test(x.label)));
  assert.ok(c.conditions.some((x) => x.ok && /logements? libres?/.test(x.label)));
  const r = room();
  r.profileDeck[0] = "artiste"; // Qualité de vie 8, Tourisme 4
  r.teams[0].buildings.push({ id: "p", b: "parc", cells: [cellOf("campagne", "constructible")] }, { id: "g", b: "gite", cells: [cellOf("campagne", "agricole")] });
  toPhase(r, "settle");
  assert.ok(r.pending![0].arrivals.some((x) => x.profile === "artiste"));
  assert.equal(r.teams[0].population, 100 + PROFILES.artiste.people + r.pending![0].arrivals.filter((x) => x.profile !== "artiste").reduce((s, x) => s + x.people, 0));
  assert.ok(r.pending![1].missed.some((x) => x.profile === "artiste" && x.reasons.length));
});

test("événements : propres à un territoire, réparations des bâtiments exposés, moitié prix, revenus réduits", () => {
  const r = room(["littoral", "campagne"]);
  const L = terrainOf("littoral");
  const bySea = L.findIndex((x, i) => x === "plage" && [i + GRID].some((n) => L[n] === "mer"));
  r.teams[0].buildings.push({ id: "v", b: "voile", cells: [bySea] });
  setEvent(r, "tempete");
  assert.equal(eventMoney(r.teams[0], "tempete"), -3000);
  assert.equal(eventMoney(r.teams[1], "tempete"), 0);
  setEvent(r, "fibre");
  assert.equal(priceOf(r, "fibre"), BUILDINGS.fibre.cost / 2);
  assert.equal(planCost(r, ["fibre", "parc"]), BUILDINGS.fibre.cost / 2 + BUILDINGS.parc.cost);
  r.teams[1].buildings.push({ id: "f", b: "ferme", cells: [cellOf("campagne", "agricole")] });
  assert.equal(yearIncome(r.teams[1], "secheresse"), yearIncome(r.teams[1], null) - BUILDINGS.ferme.income / 2);
  // les indicateurs ne baissent que pour l'année : pas dans le score
  setEvent(r, "soins");
  const before = scoreOf(r.teams[0]);
  toPhase(r, "summary");
  assert.equal(r.teams[0].mods.san, -2);
  assert.equal(statsOf(r.teams[0]).ind.san, statsOf(r.teams[0], false).ind.san - 2);
  assert.equal(r.teams[0].score, before + Math.floor((r.teams[0].population - 100) / 2));
  nextPhase(r);
  assert.deepEqual(r.teams[0].mods, {});
});

test("événements : aides de l'État supprimées + impôt de 20 %, inflation, amende de l'usine", () => {
  const r = room();
  setEvent(r, "austerite");
  toPhase(r, "summary");
  const tr = r.rounds[0].teams[0];
  assert.equal(tr.grant, 0);
  const total = 100000 + tr.income;
  assert.equal(tr.eventMoney, -Math.round(total * 0.2));
  assert.equal(r.teams[0].budget, total - Math.round(total * 0.2));
  assert.ok(tr.eventNotes.some((n) => /Impôt de 20 %/.test(n)));
  setEvent({ ...r, phase: "event" } as Room, "inflation");
  assert.equal(priceOf({ round: 1, event: "inflation" }, "parc"), BUILDINGS.parc.cost * 1.25);
  const t = { ...r.teams[0], buildings: [{ id: "u", b: "usine" as const, cells: [cellOf("campagne", "constructible")] }] };
  assert.equal(eventMoney(t, "pollution"), -5000);
  assert.equal(eventMoney(r.teams[1], "pollution"), 0);
  assert.equal(EVENTS.austerite.tax, 0.2);
});

test("habitants : de plus en plus exigeants selon l'année, et certains refusent l'usine", () => {
  const r = room();
  for (let round = 1; round <= 10; round++) {
    const year = r.profileDeck.slice((round - 1) * 3, round * 3);
    assert.equal(new Set(year).size, 3, `année ${round} : 3 profils différents`);
    for (const p of year) assert.ok(tiersFor(round).includes(PROFILES[p].tier), `année ${round} : ${p} (niveau ${PROFILES[p].tier})`);
  }
  for (const tier of [1, 2, 3]) assert.ok(PROFILE_IDS.filter((p) => PROFILES[p].tier === tier).length >= 6, `niveau ${tier}`);
  // la même commune : les retraités viennent sans usine, plus avec
  const base = { territory: "campagne" as Territory, population: 100, buildings: [] as { id: string; b: "usine"; cells: number[] }[] };
  assert.ok(checkProfile("retraites", base, computeStats(base)).conditions.some((c) => c.ok && /Pas de .*usine/i.test(c.label)));
  const withU = { ...base, buildings: [{ id: "u", b: "usine" as const, cells: [cellOf("campagne", "constructible")] }] };
  assert.ok(checkProfile("retraites", withU, computeStats(withU)).conditions.some((c) => !c.ok && /Pas de .*usine/i.test(c.label)));
  // deux bâtiments exigés : coworking ET fibre
  assert.equal(checkProfile("startup", base, computeStats(base)).conditions.filter((c) => /Coworking|Fibre/.test(c.label)).length, 2);
});

test("bilan : revenus versés, score = indicateurs + habitants, l'argent ne compte pas", () => {
  const r = room();
  setEvent(r, "fibre");
  toPhase(r, "summary");
  const tr = r.rounds[0].teams[0];
  assert.equal(tr.income, 5000);
  // dotation de l'État : 8 k€ la 1re année, puis 2 k€ de plus chaque année
  assert.equal(tr.grant, grantFor(r.round));
  assert.deepEqual([1, 2, 5].map(grantFor), [8000, 10000, 16000]);
  assert.equal(r.teams[0].budget, 100000 + 5000 + tr.grant! + tr.eventMoney);
  const t = { ...r.teams[0], budget: 999999 };
  assert.equal(scoreOf(t), scoreOf(r.teams[0]));
});

test("partie de test : seul dans sa commune contre des IA qui construisent, jusqu'au bout", () => {
  const { room: r, me } = createSolo("Formateur", { teams: 3, rounds: 6, territory: "montagne" }, () => 0.3);
  assert.equal(r.solo, true);
  assert.deepEqual(r.teams.map((t) => t.territory), ["montagne", "campagne", "littoral"]);
  assert.deepEqual(r.players.filter((p) => p.teamId === r.teams[0].id).map((p) => p.id), [me.id]);
  for (let i = 0; i < 200 && r.phase !== "end"; i++) {
    advance(r); // les IA jouent
    soloNext(r, me.id);
  }
  assert.equal(r.phase, "end");
  assert.equal(r.rounds.length, 6);
  for (const t of r.teams.slice(1)) {
    assert.ok(t.buildings.length >= 4, `${t.territory} : ${t.buildings.length} bâtiments`);
    assert.ok(t.budget >= 0);
    // aucun chevauchement
    const cells = t.buildings.flatMap((b) => b.cells);
    assert.equal(new Set(cells).size, cells.length);
    for (const b of t.buildings) assert.equal(placeError(t.territory, b.b, b.cells, t.buildings.filter((x) => x !== b)), null);
  }
  soloReplay(r, me.id);
  assert.equal(r.phase, "event");
  assert.throws(() => soloNext(room(), "x"), /enseignant/);
});

test("partie en classe avec des IA : l'élève est toujours l'architecte, les IA votent sans placer à sa place", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 2, rounds: 3 });
  const me = join(r, "Élève");
  startWithBots(r, () => 0.5);
  assert.equal(r.players.length, 4);
  toPhase(r, "placement");
  advance(r);
  const mine = r.teams.find((t) => t.id === me.teamId)!;
  assert.equal(placerOf(r, mine)!.id, me.id);
  assert.equal(Object.keys(mine.drafts).length, 0);
});

test("données : chaque bâtiment a 1 ou 2 effets et au plus 3 voisinages, et un emplacement possible dans son territoire", () => {
  for (const b of BUILDING_IDS) {
    const B = BUILDINGS[b];
    assert.ok(Object.keys(B.effects).length <= 2, b);
    assert.ok((B.neighbors ?? []).length <= 3, b);
    for (const land of B.land ?? TERRITORY_IDS) assert.ok(bestSpot({ territory: land, population: 100, buildings: [] }, b), `${b} en ${land}`);
  }
  assert.ok(EVENT_IDS.length >= 12);
});

test("1re année : toujours l'un des 4 événements formation et animaux, et son bâtiment s'achète dès l'année 1", async () => {
  const { FIRST_YEAR_EVENTS } = await import("../lib/rural/config.ts");
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const r = createRoom({ name: "R", maxPlayers: 30, teams: 2, rounds: 8 });
    for (let j = 0; j < 4; j++) join(r, `Élève ${j}`);
    r.teams.forEach((t) => chooseTerritory(r, null, t.id, "campagne"));
    startGame(r, Math.random);
    toPhase(r, "event");
    const ev = r.deck[0];
    assert.ok(FIRST_YEAR_EVENTS.includes(ev), ev);
    assert.equal(new Set(r.deck).size, r.deck.length); // pas deux fois le même événement
    seen.add(ev);
    for (const b of EVENTS[ev].with ?? []) assert.equal(BUILDINGS[b].from, 1, b);
  }
  assert.equal(seen.size, 4); // les 4 sortent selon les parties
});

test("exclusion d'un joueur : ses idées et votes disparaissent", () => {
  const r = room();
  toPhase(r, "proposals");
  const [a, b] = mem(r, 0);
  propose(r, a.id, ["parc"]);
  toPhase(r, "vote");
  vote(r, b.id, r.proposals[0].id);
  kick(r, a.id);
  assert.equal(r.proposals.length, 0);
  assert.equal(r.votes[b.id], undefined);
});

/* ------------------------------ cartes : 3 configurations cohérentes par territoire ------------------------------ */
import { MAP_VARIANTS, MAPS } from "../lib/rural/config.ts";
import { setMapVariant } from "../lib/rural/logic.ts";

const allMaps = TERRITORY_IDS.flatMap((l) => [0, 1, 2].map((v) => ({ l, v, land: terrainOf(l, v) })));

test("cartes : 3 configurations par territoire, 49 parcelles chacune", () => {
  assert.equal(MAP_VARIANTS, 3);
  for (const l of TERRITORY_IDS) assert.equal(MAPS[l].length, 3);
  for (const m of allMaps) {
    assert.equal(m.land.length, GRID * GRID, `${m.l} ${m.v}`);
    for (const row of MAPS[m.l][m.v].rows) assert.equal(row.replace(/\s/g, "").length, GRID, `${m.l} ${m.v} : ${row}`);
  }
});

test("cartes V2 : une image par carte ; on ne construit ni en forêt, ni sur le relief, ni dans l'eau", async () => {
  const { existsSync } = await import("node:fs");
  for (const { l, v } of allMaps) assert.ok(existsSync(`public/games/rural/cartes/${MAPS[l][v].file}.webp`), `${l} ${v} : image manquante`);
  const blocked = ["foret", "rocher", "riviere", "mer"];
  for (const b of BUILDING_IDS) for (const t of BUILDINGS[b].on) assert.ok(!blocked.includes(t), `${b} sur ${t}`);
});

test("cartes : tous les bâtiments plaçables sur chaque carte", () => {
  for (const { l, v } of allMaps)
    for (const b of BUILDING_IDS) {
      const B = BUILDINGS[b];
      if (B.land && !B.land.includes(l)) continue;
      // la base nautique demande de l'eau : la carte de montagne sans lac (le Col des Alpages) n'en a pas
      if (B.touch && !terrainOf(l, v).some((t) => B.touch!.includes(t))) {
        assert.equal(bestSpot({ territory: l, variant: v, population: 100, buildings: [] }, b), null, `${b} en ${l} ${v}`);
        continue;
      }
      assert.ok(bestSpot({ territory: l, variant: v, population: 100, buildings: [] }, b), `${b} impossible en ${l} ${v}`);
    }
});

test("cartes : un bâtiment de 2 parcelles ne peut pas être à cheval sur deux niveaux (Pointe sableuse)", () => {
  const where = { territory: "littoral" as const, variant: 0 };
  const two = BUILDING_IDS.find((b) => BUILDINGS[b].size === 2 && BUILDINGS[b].on.includes("constructible") && !BUILDINGS[b].touch && (!BUILDINGS[b].land || BUILDINGS[b].land!.includes("littoral")))!;
  const one = BUILDING_IDS.find((b) => BUILDINGS[b].size === 1 && BUILDINGS[b].on.includes("constructible") && !BUILDINGS[b].touch && !BUILDINGS[b].land)!;
  assert.equal(placeError(where, one, [at(0, 0)], []), null, "1 parcelle sur le sommet");
  assert.equal(placeError(where, two, [at(1, 0), at(1, 1)], []), null, "palier (1,0)+(1,1)");
  assert.equal(placeError(where, two, [at(0, 1), at(1, 1)], []), null, "palier (0,1)+(1,1)");
  assert.match(placeError(where, two, [at(0, 0), at(1, 0)], []) ?? "", /deux niveaux/);
  assert.match(placeError(where, two, [at(1, 1), at(2, 1)], []) ?? "", /deux niveaux/);
});

test("cartes : chaque commune a sa configuration, l'enseignant peut la changer", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 6 });
  assert.deepEqual(r.teams.map((t) => t.variant), [0, 0, 0, 1, 1, 1]);
  chooseTerritory(r, null, r.teams[3].id, "campagne"); // déjà « campagne » : inchangé
  chooseTerritory(r, null, r.teams[1].id, "campagne"); // 2 autres campagnes (cartes 0 et 1) : il prend la 3e
  assert.equal(r.teams[1].variant, 2);
  setMapVariant(r, r.teams[0].id, 2);
  assert.equal(r.teams[0].variant, 2);
  assert.throws(() => setMapVariant(r, r.teams[0].id, 5), /inconnue/);
  for (let i = 0; i < 6; i++) join(r, `Joueur ${i}`);
  startGame(r, () => 0.1);
  assert.equal(r.teams[0].variant, 2);
});

test("début d'année : chaque commune peut accueillir au moins un des habitants présentés (si l'argent suit)", () => {
  const r = room(["campagne", "littoral"]);
  const reach = reachableProfiles(r, r.teams[0]);
  const out = PROFILE_IDS.filter((p) => !reach.has(p));
  assert.ok(reach.size > 0 && out.length >= 3, "il faut des habitants inaccessibles en année 1 pour ce test");
  r.profileDeck.splice(0, 3, ...out.slice(0, 3));
  ensureReachableProfiles(r);
  for (const t of r.teams) assert.ok(currentProfiles(r).some((p) => reachableProfiles(r, t).has(p)), t.territory);
  // toujours 3 habitants différents dans l'année, et ceux ajoutés sont du niveau de l'année
  assert.equal(new Set(currentProfiles(r)).size, 3);
  for (const p of currentProfiles(r).filter((p) => !out.includes(p))) assert.ok(tiersFor(1).includes(PROFILES[p].tier), p);
});

test("partie complète : les premières années, chaque commune a au moins un habitant accessible", () => {
  for (const land of ["campagne", "montagne", "littoral"] as const) {
    let seed = land.length * 97;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const { room: r, me } = createSolo("Formateur", { teams: 3, rounds: 8, territory: land }, rng);
    let last = 0;
    for (let i = 0; i < 400 && r.phase !== "end"; i++) {
      if (r.phase === "event" && r.round !== last && r.round <= PROFILE_HELP_UNTIL) {
        last = r.round;
        for (const t of r.teams) assert.ok(currentProfiles(r).some((p) => reachableProfiles(r, t).has(p)), `${t.territory}, année ${r.round}`);
      }
      advance(r);
      soloNext(r, me.id);
    }
    assert.equal(r.phase, "end");
  }
});

test("équipes : les élèves choisissent leur commune, l'enseignant peut verrouiller, le lancement garde les choix", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 3, rounds: 5 });
  const ps = ["Ana", "Bob", "Cléo", "Dan", "Eve", "Fred"].map((n) => join(r, n));
  const [t1, t2, t3] = r.teams.map((t) => t.id);
  // au plus une personne de plus qu'une répartition égale : 6 élèves, 3 communes → 3 par commune
  // à l’arrivée : répartis à tour de rôle (Ana, Dan → t1 ; Bob, Eve → t2 ; Cléo, Fred → t3)
  pickTeam(r, ps[1].id, t1);
  assert.throws(() => pickTeam(r, ps[2].id, t1), /complète/);
  pickTeam(r, ps[2].id, t2);
  pickTeam(r, ps[5].id, t2);
  assert.deepEqual(r.teams.map((t) => r.players.filter((p) => p.teamId === t.id).map((p) => p.name).sort().join(",")), ["Ana,Bob,Dan", "Cléo,Eve,Fred", ""]);
  assert.equal(viewFor(r, ps[0].id, false).teamChoice, true);
  // verrouillé par l'enseignant
  setSettings(r, { teamChoice: false });
  assert.throws(() => pickTeam(r, ps[0].id, t3), /enseignant/);
  assert.equal(viewFor(r, ps[0].id, false).teamChoice, false);
  // au lancement, la commune vide reçoit un seul élève ; les autres choix restent
  startGame(r, () => 0.3);
  assert.deepEqual(r.teams.map((t) => r.players.filter((p) => p.teamId === t.id).length).sort(), [1, 2, 3]);
  // seul le dernier arrivé d’une commune pleine (Dan ou Fred) a été déplacé
  assert.equal(r.players.filter((p) => p.teamId === t3).map((p) => p.name).join(), r.players.filter((p) => p.teamId === t3)[0].name);
  assert.ok(["Dan", "Fred"].includes(r.players.find((p) => p.teamId === t3)!.name));
  assert.throws(() => pickTeam(r, ps[0].id, t3));
});

test("équipes : ajouter et retirer des communes avant la partie, déplacer un élève pendant la partie", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 2, rounds: 5 });
  for (const n of ["Ana", "Bob", "Cléo", "Dan", "Eve", "Fred"]) join(r, n);
  const added = addTeam(r)!;
  assert.equal(r.teams.length, 3);
  assert.equal(new Set(r.teams.map((t) => t.id)).size, 3);
  assert.equal(new Set(r.teams.map((t) => t.symbol)).size, 3);
  const firstSymbol = r.teams[0].symbol;
  removeTeam(r, r.teams[0].id);
  assert.equal(r.teams.length, 2);
  assert.ok(r.players.every((p) => r.teams.some((t) => t.id === p.teamId)));
  assert.throws(() => removeTeam(r, r.teams[0].id), /au moins/);
  // la commune ajoutée de nouveau reprend la place libre, sans doublon
  const again = addTeam(r)!;
  assert.equal(again.symbol, firstSymbol);
  assert.equal(new Set(r.teams.map((t) => t.id)).size, 3);
  startGame(r, () => 0.5);
  assert.ok(r.teams.some((t) => t.id === added.id && t.symbol === added.symbol)); // couleur et symbole gardés
  assert.throws(() => addTeam(r));
  // pendant la partie : l'élève change de commune et perd son idée et son vote
  toPhase(r, "proposals");
  const [a, b] = [mem(r, 0), mem(r, 1)];
  const mover = a.length > 1 ? a[0] : b[0];
  const from = mover.teamId!;
  const to = r.teams.find((t) => t.id !== from)!.id;
  propose(r, mover.id, ["logements"]);
  assert.ok(r.proposals.some((x) => x.playerId === mover.id));
  moveToTeam(r, mover.id, to);
  assert.equal(mover.teamId, to);
  assert.ok(!r.proposals.some((x) => x.playerId === mover.id));
  // une commune ne peut pas rester vide pendant la partie
  const alone = r.teams.map((t) => r.players.filter((p) => p.teamId === t.id)).find((m) => m.length === 1)!;
  assert.throws(() => moveToTeam(r, alone[0].id, r.teams.find((t) => t.id !== alone[0].teamId)!.id), /sans élève/);
});

test("équipes : 2, 3… jusqu'à une commune par joueur", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 2, rounds: 5 });
  for (const n of ["Ana", "Bob", "Cléo", "Dan", "Eve", "Fred", "Gus", "Hugo"]) join(r, n);
  for (let n = 3; n <= 7; n++) assert.ok(addTeam(r)); // 3, 4… 7 communes partagées
  assert.equal(r.teams.length, 7);
  assert.equal(addTeam(r), null); // la 8e : une commune par joueur
  assert.ok(r.settings.oneEach);
  assert.equal(r.teams.length, 8);
  assert.equal(new Set(r.players.map((p) => p.teamId)).size, 8);
  assert.throws(() => addTeam(r), /déjà une commune par joueur/);
  assert.equal(viewFor(r, r.players[0].id, false).teamChoice, false);
  // un joueur de plus : sa propre commune ; un joueur part : sa commune disparaît
  join(r, "Inès");
  assert.equal(r.teams.length, 9);
  assert.equal(new Set(r.players.map((p) => p.teamId)).size, 9);
  kick(r, r.players[0].id);
  assert.equal(r.teams.length, 8);
  // retirer une commune : retour aux communes partagées (une de moins que de joueurs)
  removeTeam(r, r.teams[0].id);
  assert.ok(!r.settings.oneEach);
  assert.equal(r.teams.length, 7);
  assert.ok(r.players.every((p) => r.teams.some((t) => t.id === p.teamId)));
  // chacun sa commune, puis lancement : une commune par joueur
  addTeam(r);
  startGame(r, () => 0.5);
  assert.equal(r.teams.length, 8);
  assert.ok(r.teams.every((t) => r.players.filter((p) => p.teamId === t.id).length === 1));
});

test("équipes : 22 élèves, n'importe quel nombre de communes de 2 à 22", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 2, rounds: 5 });
  for (let i = 0; i < 22; i++) join(r, `Élève ${i + 1}`);
  while (r.teams.length < 15) assert.ok(addTeam(r));
  startGame(r, () => 0.5);
  assert.equal(r.teams.length, 15);
  assert.ok(r.teams.every((t) => r.players.some((p) => p.teamId === t.id)));
  const r2 = createRoom({ name: "R2", maxPlayers: 30, teams: 2, rounds: 5 });
  for (let i = 0; i < 22; i++) join(r2, `Élève ${i + 1}`);
  while (addTeam(r2)) {}
  assert.equal(r2.teams.length, 22);
  assert.ok(r2.settings.oneEach);
});

test("une commune par élève : pas d'étape de concertation (idée puis vote) ; communes partagées : concertation gardée", () => {
  const solo = createRoom({ name: "R", maxPlayers: 30, teams: 2, rounds: 3 });
  for (const n of ["Ana", "Bob", "Cléo"]) join(solo, n);
  while (addTeam(solo)) {}
  assert.ok(solo.settings.oneEach);
  startGame(solo, () => 0.5);
  nextPhase(solo); // habitants
  nextPhase(solo); // idée
  assert.equal(solo.phase, "proposals");
  nextPhase(solo);
  assert.equal(solo.phase, "vote");
  const shared = createRoom({ name: "R2", maxPlayers: 30, teams: 2, rounds: 3 });
  for (const n of ["Ana", "Bob", "Cléo", "Dan"]) join(shared, n);
  startGame(shared, () => 0.5);
  nextPhase(shared);
  nextPhase(shared);
  nextPhase(shared);
  assert.equal(shared.phase, "discussion");
});

test("chrono : chaque étape a son temps, puis phase suivante ; pause et temps ajouté", () => {
  const r = createRoom({ name: "R", maxPlayers: 30, teams: 2, rounds: 5, speed: "rapide" });
  for (const n of ["Ana", "Bob", "Cléo", "Dan"]) join(r, n);
  startGame(r, () => 0.5);
  const t0 = 1_000_000;
  advance(r, t0);
  assert.equal(r.phase, "event");
  assert.equal(r.timer!.total, 25_000); // 40 s × 0,6 arrondi à 5 s
  advance(r, t0 + 24_000);
  assert.equal(r.phase, "event");
  advance(r, t0 + 25_000);
  assert.equal(r.phase, "profiles");
  assert.equal(r.timer!.endsAt, t0 + 25_000 + 35_000);
  // pause : le temps ne passe plus
  r.timerPaused = true;
  advance(r, t0 + 30_000);
  assert.equal(r.timer!.left, 30_000);
  advance(r, t0 + 500_000);
  assert.equal(r.phase, "profiles");
  r.timerPaused = false;
  advance(r, t0 + 500_000);
  assert.equal(r.timer!.endsAt, t0 + 530_000);
  timerAdd(r);
  assert.equal(r.timer!.endsAt, t0 + 560_000);
  advance(r, t0 + 560_000);
  assert.equal(r.phase, "proposals");
  // partie de test : pas de chrono
  const { room: solo } = createSolo("Léa", { teams: 2 });
  advance(solo, t0);
  assert.ok(!solo.timer);
});

test("illustrations V2 : une image par bâtiment, quatre orientations pour ceux de 2 parcelles", async () => {
  const { existsSync } = await import("node:fs");
  // bâtiments marqués `art` : leurs illustrations doivent être là (les autres s'affichent en emoji en attendant)
  for (const b of BUILDING_IDS.filter((x) => BUILDINGS[x].art)) {
    const files = BUILDINGS[b].size === 2 ? ["_x", "_y", "_x_inverse", "_y_inverse"].map((s) => `${b}${s}`) : [b];
    for (const f of files) assert.ok(existsSync(`public/games/rural/batiments/${f}.webp`), `${f}.webp manquant`);
  }
});

test("décor des cartes : une grille par carte, et assez de place pour que les habitants se promènent", async () => {
  const { DECOR } = await import("../lib/rural/decor.ts");
  const { DECOR_SUB } = await import("../lib/rural/decorGrid.ts");
  const { MAPS } = await import("../lib/rural/config.ts");
  const N = GRID * DECOR_SUB;
  for (const land of TERRITORY_IDS) MAPS[land].forEach((m, v) => {
    const rows = DECOR[m.file];
    assert.ok(rows, `${m.file} : relancer scripts/rural-decor.ts`);
    assert.equal(rows.length, N);
    for (const r of rows) assert.match(r, new RegExp(`^[.#]{${N}}$`));
    // petites cases marchables (terrain praticable) restées libres malgré le décor
    const walk = terrainOf(land, v).map((t) => ["constructible", "agricole", "plage", "pente", "protege"].includes(t));
    let ok = 0, all = 0;
    for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++)
      if (walk[Math.floor(sy / DECOR_SUB) * GRID + Math.floor(sx / DECOR_SUB)]) { all++; if (rows[sy][sx] === ".") ok++; }
    assert.ok(ok / all > 0.6, `${m.file} : ${Math.round((100 * ok) / all)} % libre`);
  });
});

test("réglages de la salle et achats répétés", () => {
  const r = createRoom({ name: "R", maxPlayers: 8 });
  assert.equal(r.settings.rounds, 8);
  assert.equal(r.settings.maxPurchases, 2);
  lobbyRules(r, { rounds: 2, maxPurchases: 0 });
  assert.equal(r.settings.rounds, 4);
  assert.equal(r.settings.maxPurchases, 1);
  lobbyRules(r, { rounds: 15, maxPurchases: 5 });
  assert.equal(r.settings.rounds, 12);
  assert.equal(r.settings.maxPurchases, 3);
  const game = room();
  assert.throws(() => lobbyRules(game, { rounds: 4 }), /commencé/);
  buy(game, ["logements", "logements"]);
  const team = game.teams[0];
  assert.equal(team.budget, 70000);
  assert.deepEqual(team.reserve.map(x => x.b), ["logements", "logements"]);
  assert.notEqual(team.reserve[0].id, team.reserve[1].id);
});
