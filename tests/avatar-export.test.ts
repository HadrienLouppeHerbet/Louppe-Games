import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_AVATAR, randomAvatar } from "../lib/avatar/avatar.ts";
import { buildAvatarReport } from "../lib/avatar/export.ts";

test("rapport des avatars : anonyme, comptages, éléments jamais choisis, combinaisons", () => {
  const other = randomAvatar(() => 0.7);
  const students = [
    { classe: "4e A", avatar: { ...DEFAULT_AVATAR } },
    { classe: "4e A", avatar: { ...DEFAULT_AVATAR } },
    { classe: "3e B", avatar: other },
    { classe: "3e B", avatar: null, prenom: "Zoélie", nom: "Martinez" } as { classe: string; avatar: null },
  ];
  const r = buildAvatarReport(students, new Date("2026-12-01"));
  assert.equal(r.resume.eleves, 4);
  assert.equal(r.resume.avecAvatar, 3);
  assert.equal(r.resume.avatarParDefautInchange, 2 + (JSON.stringify(other) === JSON.stringify(DEFAULT_AVATAR) ? 1 : 0));
  assert.deepEqual(r.avatars.map((a) => a.ref), ["A001", "A002", "A003"]);
  assert.equal(r.avatars[0].classe, "3e B"); // trié par classe
  const face = r.utilisation.face.items.find((i) => i.id === DEFAULT_AVATAR.face)!;
  assert.ok(face.count >= 2);
  assert.ok(r.jamaisChoisis.hat.length > 0);
  assert.ok(r.combinaisons["hair+torso"][0].count >= 2);
  assert.deepEqual(r.resume.parClasse["3e B"], { eleves: 2, avecAvatar: 1 });
  // aucune donnée personnelle
  const text = JSON.stringify(r);
  assert.ok(!text.includes("Zoélie") && !text.includes("Martinez"));
});
