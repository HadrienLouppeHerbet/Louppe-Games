import test from "node:test";
import assert from "node:assert/strict";
import { isSolo, summarize } from "../lib/playerStats.ts";
import type { HistoryEntry } from "../lib/history.ts";

const at = (iso: string) => Date.parse(iso);
const e = (game: string, when: string, result: HistoryEntry["result"], more: Partial<HistoryEntry> = {}): HistoryEntry => ({ game, room: "Salle", at: at(when), result, players: 4, ...more });

test("Stats par joueur : résultats, jeux, jours, heures et séries", () => {
  // le plus récent d'abord, comme l'historique enregistré
  const history = [
    e("rummy", "2026-12-14T15:10:00Z", "win", { points: 40, place: 1 }), // lundi 16 h à Paris
    e("rummy", "2026-12-14T14:00:00Z", "win", { points: 40, place: 1 }),
    e("tag-tag", "2026-12-12T09:30:00Z", "lose", { points: 0, base: 0, place: 3 }), // samedi 10 h ; perdant : 0 point fixé par le jeu
    e("rummy", "2026-12-12T09:00:00Z", "draw", { points: 24 }),
    e("imposter", "2026-12-11T23:30:00Z", "win", { points: 10 }), // samedi 0 h 30 à Paris (encore vendredi en UTC)
    e("imposter", "2026-12-11T10:00:00Z", "win", { points: 10 }),
  ];
  const days = ["2026-12-12", "2026-12-13", "2026-12-14"];
  const s = summarize(history, new Map([["2026-12-13", 12], ["2026-12-14", 30]]), days);
  assert.equal(s.total, 6);
  assert.deepEqual(s.results, { win: 4, draw: 1, lose: 1 });
  assert.equal(s.winRate, 67);
  assert.deepEqual(s.days, [
    { day: "2026-12-12", games: 3, minutes: 0 }, // dont la partie de 0 h 30 (vendredi en UTC)
    { day: "2026-12-13", games: 0, minutes: 12 },
    { day: "2026-12-14", games: 2, minutes: 30 },
  ]);
  assert.equal(s.activeDays, 3); // venu le 13 sans jouer
  assert.equal(s.avgMinutes, 21);
  assert.equal(s.totalMinutes, 42);
  assert.equal(s.weekdays[0], 2); // lundi
  assert.equal(s.weekdays[4], 1); // vendredi
  assert.equal(s.weekdays[5], 3); // samedi
  assert.equal(s.hours[16], 1);
  assert.equal(s.hours[0], 1);
  assert.equal(s.bestStreak, 2);
  assert.equal(s.streak, 2); // les deux dernières parties gagnées
  assert.equal(s.bestGame?.points, 40);
  assert.equal(s.first, at("2026-12-11T10:00:00Z"));
  assert.equal(s.last, at("2026-12-14T15:10:00Z"));
  assert.deepEqual(
    s.games.map((g) => [g.game, g.played, g.wins, g.draws, g.losses, g.avgPlace]),
    [
      ["rummy", 3, 2, 1, 0, 1], // place de l'égalité inconnue
      ["imposter", 2, 2, 0, 0, 1], // gagné à l'Imposteur : 1re place
      ["tag-tag", 1, 0, 0, 1, 3],
    ],
  );
});

test("Stats par joueur : élève sans partie", () => {
  const s = summarize([], new Map(), ["2026-12-14"]);
  assert.equal(s.total, 0);
  assert.equal(s.winRate, null);
  assert.equal(s.avgMinutes, null);
  assert.equal(s.bestGame, null);
  assert.equal(s.first, null);
  assert.equal(s.activeDays, 0);
  assert.deepEqual(s.games, []);
});

test("Stats par joueur : victoires en solo et à plusieurs", () => {
  const history = [
    e("dog-shepherd", "2026-12-14T15:00:00Z", "win", { points: 0, players: 1 }),
    e("dog-shepherd", "2026-12-14T14:00:00Z", "lose", { points: 0, players: 1 }),
    e("rummy", "2026-12-14T13:00:00Z", "win", { room: "Solo · Léa", points: 0 }), // contre les robots
    e("werewolf", "2026-12-14T12:00:00Z", "win", { points: 0 }), // contre les robots (0 point, sans invité)
    e("chess", "2026-12-14T11:00:00Z", "lose", { room: "Solo · Léa" }), // ancienne partie contre le robot
    e("tag-tag", "2026-12-14T10:00:00Z", "lose", { points: 0, base: 0 }), // à plusieurs, perdant
    e("imposter", "2026-12-14T09:00:00Z", "win", { points: 0, guests: true }), // à plusieurs, avec un invité
    e("rummy", "2026-12-14T08:00:00Z", "draw", { points: 24 }),
    e("train", "2026-12-14T07:00:00Z", "win"), // ancienne partie sans points notés
  ];
  assert.deepEqual(history.map(isSolo), [true, true, true, true, true, false, false, false, false]);
  const s = summarize(history, new Map(), ["2026-12-14"]);
  assert.deepEqual(s.solo, { games: 5, wins: 3, draws: 0, losses: 2, winRate: 60 });
  assert.deepEqual(s.multi, { games: 4, wins: 2, draws: 1, losses: 1, winRate: 50 });
});
