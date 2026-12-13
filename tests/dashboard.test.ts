import test from "node:test";
import assert from "node:assert/strict";
import { lastDays, period } from "../lib/dashboard.ts";
import { minutesOn, parisDay, ping } from "../lib/activity.ts";

test("Tableau de bord : 30 jours sans trou ni doublon, même au changement d'heure", () => {
  const days = lastDays(30, Date.parse("2027-04-05T08:00:00Z"));
  assert.equal(days.length, 30);
  assert.equal(new Set(days).size, 30);
  assert.equal(days.at(-1), "2027-04-05");
  assert.equal(days[0], "2027-03-07");
  assert.ok(days.includes("2027-03-28")); // passage à l'heure d'été
  assert.equal(parisDay(Date.parse("2026-12-13T23:30:00Z")), "2026-12-14"); // déjà le 14 à Paris
});

test("Tableau de bord : joueurs, parties, temps moyen, jeux et élèves", () => {
  const days = ["2026-12-11", "2026-12-12", "2026-12-13"];
  const who = new Map([
    ["a", { name: "Ana B", classe: "4e" }],
    ["b", { name: "Bob C", classe: "3e" }],
    ["c", { name: "Cid D", classe: "3e" }],
  ]);
  const plays = [
    { id: "a", day: "2026-12-11", game: "tag-tag" },
    { id: "a", day: "2026-12-11", game: "tag-tag" },
    { id: "a", day: "2026-12-12", game: "rummy" },
    { id: "b", day: "2026-12-12", game: "tag-tag" },
    { id: "b", day: "2026-12-01", game: "rummy" }, // hors période
  ];
  const minutes = new Map([
    ["2026-12-12", new Map([["a", 30], ["c", 10], ["inconnu", 99]])],
    ["2026-12-13", new Map([["a", 20]])],
  ]);
  const p = period(days, plays, minutes, who);
  assert.deepEqual(p.days.map((d) => d.players), [1, 3, 1]); // c est venu sans jouer ; l'inconnu n'est pas compté
  assert.equal(p.players, 3);
  assert.equal(p.games, 4);
  assert.equal(p.minutes, 20); // (30 + 10 + 20) / 3 journées mesurées
  assert.equal(p.best?.day, "2026-12-12");
  assert.deepEqual(p.byGame, [{ game: "tag-tag", games: 3, players: 2 }, { game: "rummy", games: 1, players: 1 }]);
  assert.deepEqual(p.students[0], { id: "a", name: "Ana B", classe: "4e", games: 3, days: 3, minutes: 25, fav: "tag-tag" });
  assert.deepEqual(p.students.map((s) => s.id), ["a", "b", "c"]);
  assert.equal(p.students[2].fav, null);
});

test("Présence : une minute au plus par tranche de 55 s", async () => {
  const t = Date.parse("2026-12-13T10:00:00Z");
  await ping("eleve-x", t);
  await ping("eleve-x", t + 1000);
  const m = await minutesOn(parisDay(t));
  assert.equal(m.get("eleve-x"), 1);
});
