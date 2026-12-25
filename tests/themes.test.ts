import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { allowsHat, cleanAvatar } from "../lib/avatar/avatar.ts";
import { setFor } from "../lib/chess/sets.ts";
import { decodeGuest, encodeGuest, newGuest } from "../lib/guest.ts";
import { createClass, findStudent, register, setTheme } from "../lib/school.ts";
import { DEFAULT_THEME, savedTheme, THEMES } from "../lib/themes.ts";
import { countGuestTheme, themeStats } from "../lib/themeStats.ts";

test("thème par défaut : la Vieille boutique ; chaque thème a ses images", () => {
  assert.equal(DEFAULT_THEME, "boutique");
  assert.equal(savedTheme("sapin"), "boutique");
  assert.equal(savedTheme("repaire"), "repaire");
  for (const t of THEMES)
    for (const f of ["decor", "apercu", "bouton", "plateau", "feuille", "enseigne", "prix", "tiroir", "cat-cartes", "cat-plateau", "cat-ambiance", "cat-action", "cat-seul", "cat-favoris"])
      assert.ok(existsSync(new URL(`../public/themes/${t.id}/${f}.webp`, import.meta.url)), `${t.id}/${f}`);
});

test("invité : perso au hasard gardé dans le cookie, choix filtrés", () => {
  const g = newGuest({ prenom: "Zoé", nom: "Petit" });
  assert.ok(cleanAvatar(g.avatar));
  assert.deepEqual(decodeGuest(encodeGuest(g)), g);
  const animals = new Set(Array.from({ length: 60 }, () => newGuest(g).avatar.animal));
  assert.ok(animals.size > 5, "le tirage change d'un invité à l'autre");
  for (let i = 0; i < 200; i++) {
    const a = newGuest(g).avatar;
    assert.ok(a.hat || !allowsHat(a.animal), "toujours un accessoire quand l'animal peut en porter un");
  }
  // cookie d'avant (sans avatar) : un perso valide, toujours le même
  const old = encodeURIComponent(JSON.stringify({ prenom: "Léo", nom: "Roy" }));
  assert.ok(cleanAvatar(decodeGuest(old)!.avatar));
  assert.deepEqual(decodeGuest(old), decodeGuest(old));
  // valeurs trafiquées : ignorées
  const bad = decodeGuest(encodeURIComponent(JSON.stringify({ prenom: "A", nom: "B", avatar: { animal: "dragon" }, theme: "x", chessSet: "y", id: "z" })))!;
  assert.ok(cleanAvatar(bad.avatar));
  assert.deepEqual(Object.keys(bad).sort(), ["avatar", "nom", "prenom"]);
  assert.equal(decodeGuest("%%%"), null);
  // pièces d'échecs : classiques tant que l'invité n'a rien choisi
  assert.equal(setFor({}), "classique");
  assert.equal(setFor({ chessSet: "animaux" }), "animaux");
});

test("statistiques : seuls les vrais choix comptent, la classe Formateur non", async () => {
  const c = await createClass("3e T"), f = await createClass("Formateur");
  const add = (prenom: string, classId: string) => register({ prenom, nom: "Test", name: `${prenom} TEST` }, classId, "abcd");
  const [a, b, , d] = [await add("Ana", c.id), await add("Bob", c.id), await add("Cloé", c.id), await add("Dan", f.id)];
  await assert.rejects(() => setTheme(a.id, "sapin"), /inconnu/);
  await setTheme(a.id, "cabane");
  await setTheme(a.id, "repaire"); // il change d'avis : un seul choix compté
  await setTheme(b.id, "boutique"); // choisi exprès : compte
  await setTheme(d.id, "jouets");
  assert.equal((await findStudent(a.id))!.theme, "repaire");
  await countGuestTheme(undefined, "jouets");
  await countGuestTheme("jouets", "cabane");
  await countGuestTheme("cabane", "cabane");
  await countGuestTheme(undefined, "cabane");
  const s = await themeStats();
  assert.deepEqual(s.members, { boutique: 1, cabane: 0, repaire: 1, jouets: 0, bibliotheque: 0 });
  assert.deepEqual(s.guests, { boutique: 0, cabane: 2, repaire: 0, jouets: 0, bibliotheque: 0 });
  assert.equal(s.chosen, 2);
  assert.equal(s.untouched, 1);
});
