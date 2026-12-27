import assert from "node:assert/strict";
import { test } from "node:test";
import { cuesFor } from "../lib/sound/cues.ts";
import { SOUNDS, type Cue } from "../lib/sound/engine.ts";
import { dogCues, dogEnd, kartCues, kartMark, shopCues, tagCues, type TagFrame } from "../lib/sound/live.ts";
import * as affreux from "../lib/affreux/logic.ts";
import * as alpage from "../lib/alpage/logic.ts";
import * as chess from "../lib/chess/logic.ts";
import * as codes from "../lib/codes/logic.ts";
import * as gribouille from "../lib/gribouille/logic.ts";
import * as imposter from "../lib/imposter/logic.ts";
import * as petitbac from "../lib/petitbac/logic.ts";
import * as president from "../lib/president/logic.ts";
import * as rummy from "../lib/rummy/logic.ts";
import * as rural from "../lib/rural/logic.ts";
import * as sillons from "../lib/sillons/logic.ts";
import * as tarot from "../lib/tarot/logic.ts";
import * as train from "../lib/train/logic.ts";
import * as werewolf from "../lib/werewolf/logic.ts";
import { newRace, ME } from "../lib/kart/race.ts";
import { botInput, ranking, step } from "../lib/kart/sim.ts";
import { TRACKS } from "../lib/kart/track.ts";

type View = { id: string; phase: string; players: unknown[] };
const T = 1_000_000;
const names = (l: Cue[]) => l.map((c) => (typeof c === "string" ? c : c[0]));
const seeded = (n: number) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
/** Note les sons d'un joueur à chaque appel, comme son écran. */
function ear(slug: string, view: () => unknown) {
  let last = structuredClone(view()) as View;
  const heard: string[] = [];
  return { heard, listen: () => { const v = structuredClone(view()) as View, l = names(cuesFor(slug, last, v)); last = v; heard.push(...l); return l; } };
}
const has = (heard: string[], ...l: string[]) => { for (const x of l) assert.ok(heard.includes(x), `${x} manque : ${[...new Set(heard)]}`); };

test("parties entières contre des robots : chaque jeu a ses sons, et une fin", () => {
  // un robot tient la place de l'élève : le jeu l'attendrait
  const solos = {
    affreux: [affreux, () => affreux.createSolo("Ana", 2, seeded(3)), ["steps", "card", "turn"]],
    alpage: [alpage, () => alpage.createSolo("Ana", 8, seeded(3)), ["dice", "build", "growl", "turn"]],
    president: [president, () => president.createSolo("Ana", 3, seeded(2)), ["card", "pass", "trick", "shuffle", "turn"]],
    rummy: [rummy, () => rummy.createSolo("Ana", 3, seeded(2)), ["card", "draw", "turn", "shuffle"]],
    sillons: [sillons, () => sillons.createSolo("Ana", 500, seeded(2)), ["tractor", "bark", "turn"]],
    tarot: [tarot, () => tarot.createSolo("Ana", 5, seeded(2)), ["pop", "card", "trick", "shuffle", "turn"]],
  } as const;
  for (const [slug, [g, make, want]] of Object.entries(solos)) {
    const { room: r, me } = make() as { room: { phase: string }; me: { id: string } }, L = g as unknown as { advance: (r: unknown, now: number, rng: () => number) => boolean; viewFor: (r: unknown, id: string, a: boolean) => unknown };
    if (slug !== "tarot") Object.assign(me, { bot: true });
    const e = ear(slug, () => L.viewFor(r, me.id, false)), R = seeded(7);
    for (let i = 0, now = Date.now(); i < 20_000 && r.phase !== "end"; i++, now += 1000) {
      const t = r as unknown as tarot.Room; // Tarot : sans élève, la partie s'arrêterait tout de suite
      if (slug === "tarot" && tarot.currentId(t) === me.id) {
        if (t.phase === "bid") tarot.bid(t, me.id, tarot.botBid(t, me.id), now);
        else if (t.phase === "play") { const c = tarot.botCard(t, me.id); tarot.play(t, me.id, tarot.isBlind(t) ? null : c.card, c.high, now); }
        e.listen();
      }
      L.advance(r, now, R); e.listen();
    }
    assert.equal(r.phase, "end", slug);
    has(e.heard, ...want);
    assert.equal(e.heard.filter((x) => x === "win" || x === "lose").length, 1, `${slug} : une seule fin`);
    assert.ok(e.heard.every((x) => x in SOUNDS), slug);
  }
});

test("Train : sifflet, cartes révélées, wagon détaché, fin", () => {
  const { room: r, me } = train.createSolo("Ana", {}, seeded(4)), e = ear("train", () => train.viewFor(r, me.id, false)), R = seeded(5);
  for (let i = 0, now = Date.now(); i < 5000 && r.phase !== "end"; i++, now += 1000) { if (r.phase === "planning") train.autoPlan(r, R, now); else if (r.phase === "resolving" && r.steps[r.stepIndex]?.playerId === me.id) try { train.reveal(r, me.id, now); } catch { /* animation en cours */ } train.advance(r, now); e.listen(); }
  assert.equal(r.phase, "end");
  has(e.heard, "whistle", "shoot", "steps", "detach");
});

test("Échecs : coup, prise, échec, mat", () => {
  const r = chess.createRoom("A");
  chess.join(r, "Ana"); chess.join(r, "Bob");
  if (r.phase === "lobby") chess.start(r);
  const ids = r.players.map((p) => p.id), e = ear("chess", () => chess.view(r, ids[0])), f = ear("chess", () => chess.view(r, ids[1]));
  const seen: string[][] = [];
  for (const [i, m] of ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6", "h5f7"].entries()) { chess.play(r, ids[i % 2], { from: m.slice(0, 2), to: m.slice(2, 4), ply: i }); seen.push(e.listen()); f.listen(); }
  assert.deepEqual(seen[0], ["wood"]);
  assert.deepEqual(seen[6], ["capture", "win"]);
  assert.equal(f.heard.at(-1), "lose");
});

test("Loup-Garou : la nuit, le même son pour tout le monde, quel que soit le rôle et quoi qu'on fasse", () => {
  const r = werewolf.createRoom({ name: "A", maxPlayers: 12 });
  for (let i = 0; i < 9; i++) werewolf.join(r, `Joueur ${"ABCDEFGHI"[i]}`, i === 0);
  werewolf.startGame(r, seeded(3));
  const ears = [...r.players.map((p) => p.id), null].map((id) => ear("werewolf", () => werewolf.viewFor(r, id, id === null)));
  const phase = () => r.phase as string;
  const same = (what: string) => { const l = ears.map((e) => e.listen().join()); assert.equal(new Set(l).size, 1, `${what} : ${l}`); return l[0]; };
  const roles = new Set(r.players.map((p) => p.role));
  assert.ok(roles.has("wolf") && roles.size > 2);
  for (let turn = 0; turn < 8 && r.phase !== "end"; turn++) {
    for (let i = 0; i < 9 && r.phase === "night" && r.nightStep !== "done"; i++) {
      const victim = werewolf.alive(r).find((p) => p.role !== "wolf")!.id;
      try { werewolf.wolvesKill(r, victim); } catch { try { werewolf.seerLook(r, victim); } catch { werewolf.skipStep(r); } }
      const l = same("nuit");
      if (r.phase === "night") assert.equal(l, "", "aucun son pendant les étapes de la nuit");
    }
    if (r.phase === "night") { werewolf.dawn(r); if (phase() !== "end") same("aube"); }
    if (r.phase === "hunter") { werewolf.hunterShoot(r, null); if (phase() !== "end") same("chasseur"); }
    if (r.phase === "day") {
      const l = werewolf.alive(r);
      for (const p of l) { werewolf.vote(r, p.id, l.find((x) => x !== p)!.id); assert.ok(["", "pop"].includes(same("vote"))); }
      werewolf.tally(r);
      if (phase() !== "end") same("jugement");
    }
  }
  assert.ok(ears[1].heard.includes("rooster") && ears[1].heard.includes("toll"));
});

test("L'Imposteur : avant la fin, rien ne distingue l'imposteur", () => {
  const r = imposter.createRoom({ name: "A", maxPlayers: 8 } as Parameters<typeof imposter.createRoom>[0]);
  for (let i = 0; i < 5; i++) imposter.joinRoom(r, `Joueur ${"ABCDE"[i]}`);
  imposter.startGame(r, seeded(3));
  const all = r.players.map((p) => ({ id: p.id, e: ear("imposter", () => imposter.viewFor(r, p.id, false)) }));
  const listen = () => {
    const now = imposter.currentSpeaker(r);
    const l = all.map(({ id, e }) => { const x = e.listen(); if (r.phase === "clues" && x.includes("turn")) assert.equal(id, (now as { id?: string } | null)?.id ?? now); return x.filter((s) => s !== "turn").join(); });
    if (r.phase !== "end") assert.equal(new Set(l).size, 1, l.join(" / "));
  };
  for (let i = 0; i < 60 && r.phase !== "end"; i++) {
    if (r.phase === "clues") imposter.skipTurn(r);
    else if (r.phase === "voting") { const l = imposter.alivePlayers(r); for (const p of l) { if (r.phase !== "voting") break; imposter.castVote(r, p.id, l.find((x) => x.id !== p.id)!.id); listen(); } }
    else imposter.nextRound(r);
    listen();
  }
  assert.equal(r.phase, "end");
  assert.ok(all.every(({ e }) => e.heard.includes("win") || e.heard.includes("lose")));
});

test("Gribouille et Petit Bac", () => {
  const o = { name: "A", maxPlayers: 30, autoStart: false };
  const g = gribouille.createRoom(o); ["Ana", "Bob", "Cléo", "Dan"].forEach((x) => gribouille.join(g, x)); gribouille.start(g, T);
  const d = g.drawer!, [a, b] = g.players.map((p) => p.id).filter((x) => x !== d), ea = ear("gribouille", () => gribouille.viewFor(g, a)), eb = ear("gribouille", () => gribouille.viewFor(g, b));
  g.choices[1] = "tracteur"; gribouille.choose(g, d, 1, T); assert.deepEqual(ea.listen(), ["go"]); eb.listen();
  gribouille.guess(g, a, "tracteu", T + 1); assert.deepEqual([...ea.listen(), ...eb.listen()], [], "« presque » ne s'entend pas");
  gribouille.guess(g, a, "tracteur", T + 2000); assert.deepEqual([ea.listen(), eb.listen()], [["good"], ["pop"]]);
  gribouille.advance(g, g.endsAt!); assert.deepEqual(ea.listen(), ["reveal"]);

  const p = petitbac.createRoom({ ...o, cats: ["prenom", "animal", "ville"], rounds: 1 }); ["Ana", "Bob"].forEach((x) => petitbac.join(p, x)); petitbac.start(p, T); p.letter = "L";
  const [x, y] = p.players.map((q) => q.id), e = ear("petitbac", () => petitbac.viewFor(p, y));
  petitbac.draft(p, y, ["Louis", "lapin", ""], 1); petitbac.stop(p, x, ["Luc", "lion", "Lyon"], T + 5000);
  assert.deepEqual(e.listen(), ["buzzer"], "on entend le buzzer dès que quelqu'un dit stop"); petitbac.advance(p, p.endsAt!);
  assert.deepEqual(e.listen(), ["bell"]);
  for (let i = 0; i < 9 && p.phase !== "end"; i++) { petitbac.advance(p, p.endsAt!); e.listen(); }
  has(e.heard, "page", "round", "lose");
});

test("Mots codés : bonne case, mauvaise case, piège", () => {
  const r = codes.createRoom({ name: "A", maxPlayers: 30, autoStart: false }); ["Ana", "Bob", "Cléo", "Dan"].forEach((x) => codes.join(r, x)); codes.start(r, T);
  const v = () => codes.viewFor(r, r.players[0].id), a = v();
  const after = (k: number) => { const b = structuredClone(a), i = r.grid.findIndex((g) => g.k === k); b.grid[i] = { ...b.grid[i], open: true, k: k as never }; return names(cuesFor("codes", a, b)); };
  assert.deepEqual([after(a.team), after(1 - a.team), after(2), after(3)], [["good"], ["bad"], ["dull"], ["boom"]]);
});

test("Terres d'avenir : une année entière", () => {
  const { room: r, me } = rural.createSolo("Ana", {}, seeded(2)), id = (me as { id: string }).id, e = ear("rural", () => rural.viewFor(r, id, false));
  for (let i = 0; i < 200 && r.phase !== "end"; i++) { rural.soloNext(r, id); e.listen(); }
  assert.equal(r.phase, "end");
  has(e.heard, "reveal", "page", "round");
});

test("salle : arrivées, lancement, rejouer ; rien au premier affichage ni d'une salle à l'autre", () => {
  const v = (phase: string, n: number, id = "A") => ({ id, phase, players: Array(n).fill({}) });
  assert.deepEqual(cuesFor("chess", v("lobby", 1), v("lobby", 2)), ["pop"]);
  assert.deepEqual(cuesFor("veilleurs", v("lobby", 2), v("play", 2)), ["start"]);
  assert.deepEqual(cuesFor("train", v("end", 2), v("planning", 2)), ["start"]);
  assert.deepEqual(cuesFor("train", v("end", 2), v("lobby", 2)), []);
  assert.deepEqual(cuesFor("chess", v("play", 2), v("play", 2, "B")), []);
});

test("Grand Prix : départ, bonus, tours, arrivée", () => {
  const race = newRace({ circuit: TRACKS[0].id, car: "geometrie" as never, level: "easy" as never, seed: 5 }, "Toi"), me = race.karts[ME], heard: string[] = [];
  let a = kartMark(race.time, me);
  for (let i = 0; i < 60 * 400 && me.finish === null; i++) { step(race, { [ME]: botInput(race, me) }); const b = kartMark(race.time, me); heard.push(...names(kartCues(a, b, ranking(race).indexOf(me) + 1))); a = b; }
  assert.ok(me.finish !== null);
  assert.equal(heard.filter((x) => x === "go").length, 1);
  assert.equal(heard.filter((x) => x === "lap").length, race.track.laps - 1);
  assert.equal(heard.filter((x) => x === "win" || x === "round").length, 1);
  has(heard, "tick", "boost");
});

test("Dog Shepherd et animalerie", () => {
  assert.deepEqual(dogCues([{ type: "bark", dog: 0 }, { type: "penned", sheep: 1, pen: 0 }, { type: "killed", sheep: 2, by: "mine" }, { type: "killed", sheep: 2, by: "wolf" }, { type: "end" }]), ["bark", "baa", "growl"]);
  const o = { tick: 1, saved: 5, lost: 0, total: 5, perfect: true };
  assert.deepEqual([dogEnd(o, null), dogEnd({ ...o, saved: 2 }, null), dogEnd({ ...o, saved: 0 }, null), dogEnd({ ...o, winner: 1 }, 1), dogEnd({ ...o, winner: 1 }, 0), dogEnd({ ...o, winner: null }, 0)], ["win", "round", "lose", "win", "lose", "round"]);
  assert.deepEqual(shopCues([{ k: "coin", x: 0, z: 0 }, { k: "build", x: 0, z: 0 }]), ["buy", "levelup"]);
});

test("Tag-Tag : décompte, chat, fin", () => {
  const f = (phase: string, now: number, cat = 1, pts = [0, 0]): TagFrame => ({ room: { phase: phase as never, cat, until: 10_000, round: 1, players: pts.map((p, n) => ({ n: n + 1, pts: p })) }, me: 1, now });
  assert.deepEqual(tagCues(f("ready", 7900), f("ready", 8100)), ["tick"]);
  assert.deepEqual(tagCues(f("ready", 8100), f("ready", 8200)), []);
  assert.deepEqual(tagCues(f("ready", 9900), f("play", 10_000)), ["go"]);
  assert.deepEqual(tagCues(f("play", 0), f("play", 60, 2)), ["tag"]);
  assert.deepEqual(tagCues(f("play", 0), f("end", 60, 1, [3, 1])), ["win"]);
  assert.deepEqual(tagCues(f("play", 0), f("end", 60, 1, [1, 3])), ["lose"]);
  assert.deepEqual(tagCues(f("play", 0), f("end", 60, 1, [2, 2])), ["round"]);
});
