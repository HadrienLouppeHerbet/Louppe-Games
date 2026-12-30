import assert from "node:assert/strict";
import { test } from "node:test";
import { addIdea, allAvis, deleteAvis, ideas, IDEAS_EACH, myAvis, removeAvis, removeIdea, saveAvis } from "../lib/avis.ts";
import { cleanText, IDEA_MAX } from "../lib/avisForm.ts";
import { PLAYED_GAMES, SOON_GAMES } from "../lib/games.ts";
import { freshNews, LAST_NEWS, NEWS, NEWS_MAX } from "../lib/news.ts";
import { deleteNewsSeen, newsFor, sawNews } from "../lib/newsSeen.ts";

test("avis : un par élève et par jeu, modifiable, réponses vérifiées", async () => {
  await saveAvis("a", "chess", { fun: "super", duree: "n'importe quoi", idee: "  des  dragons\n" });
  assert.deepEqual((await myAvis("a")).chess.fun, "super");
  assert.equal((await myAvis("a")).chess.duree, undefined);
  assert.equal((await myAvis("a")).chess.idee, "des dragons");
  await saveAvis("a", "chess", { fun: "bof" });
  await Promise.all(["b", "c", "d"].map((x) => saveAvis(x, "chess", { plus: "oui" })));
  const chess = (await allAvis()).games.find((g) => g.slug === "chess")!.avis;
  assert.equal(chess.length, 4);
  assert.equal(chess.find((x) => x.by === "a")!.fun, "bof");
  await assert.rejects(() => saveAvis("a", "chess", {}), /au moins une/);
  await assert.rejects(() => saveAvis("a", "chess", { idee: "c'est de la merde" }), /gros mots/);
  for (const s of ["idees", "__proto__", 3, undefined, ...SOON_GAMES.map((g) => g.slug)]) await assert.rejects(() => saveAvis("a", s, { fun: "super" }), /Jeu inconnu/);
});

test("idées de jeux : polies, sans doublon, quelques-unes par élève", async () => {
  for (let i = 0; i < IDEAS_EACH + 3; i++) await addIdea("a", `jeu numéro ${i}`);
  await addIdea("a", `jeu numéro ${IDEAS_EACH + 2}`);
  await addIdea("b", "un jeu de foot");
  const mine = (await ideas()).filter((x) => x.by === "a");
  assert.equal(mine.length, IDEAS_EACH);
  assert.equal(mine.at(-1)!.text, `jeu numéro ${IDEAS_EACH + 2}`);
  await assert.rejects(() => addIdea("a", " "), /Écris/);
  await removeIdea(mine[0].id);
  assert.equal((await ideas()).length, IDEAS_EACH);
  assert.equal([...cleanText("é".repeat(999))].length, IDEA_MAX);
});

test("compte supprimé : ses avis et ses idées partent, pas ceux des autres", async () => {
  await removeAvis("chess", "d");
  await deleteAvis("a");
  assert.deepEqual(await myAvis("a"), {});
  const all = await allAvis();
  assert.deepEqual(all.ideas.map((x) => x.by), ["b"]);
  assert.deepEqual(all.games.find((g) => g.slug === "chess")!.avis.map((x) => x.by).sort(), ["b", "c"]);
});

test("nouveautés : liste bien tenue", () => {
  NEWS.forEach((x, i) => {
    assert.equal(x.n, i + 1);
    assert.ok(!i || x.day >= NEWS[i - 1].day, `date ${x.n}`);
    assert.ok(x.fr.length <= 60 && x.en.length <= 60, `trop long : ${x.fr}`);
    assert.ok(x.slug ? [...PLAYED_GAMES, ...SOON_GAMES].some((g) => g.slug === x.slug) : x.title && x.emoji, `titre ${x.n}`);
  });
});

test("nouveautés : seulement depuis le dernier passage, une seule fois, rien pour un nouveau", async () => {
  assert.deepEqual(freshNews(LAST_NEWS, null), []);
  assert.deepEqual(freshNews(LAST_NEWS - 2, null).map((x) => x.n), [LAST_NEWS, LAST_NEWS - 1]);
  assert.equal(freshNews(null, "2026-01-01").length, NEWS_MAX);
  assert.deepEqual(freshNews(null, NEWS.at(-1)!.day), []);
  assert.deepEqual(freshNews(null, null), []);
  assert.deepEqual(freshNews(10, null).filter((x) => x.slug === "toboggan").map((x) => x.n), [13], "un jeu annoncé deux fois : la dernière ligne");
  const old = Date.parse("2026-11-01"), now = Date.parse("2027-06-01");
  assert.equal((await newsFor("a", old)).length, NEWS_MAX);
  assert.deepEqual(await newsFor("b", now), []);
  await sawNews("a");
  assert.deepEqual(await newsFor("a", old), []);
  await deleteNewsSeen("a");
});
