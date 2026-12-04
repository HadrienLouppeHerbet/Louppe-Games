import assert from "node:assert/strict";
import { test } from "node:test";
import { hasBadWord } from "../lib/chatFilter.ts";
import { addChat, CHAT_KEEP, CHAT_MAX, chatFor, clearChat, type ChatMessage } from "../lib/chat.ts";

test("tchat de salle : message nettoyé, limité, une seconde entre deux messages", () => {
  const r: { chat?: ChatMessage[] } = {};
  const ana = { id: "a", name: "Ana" }, bob = { id: "b", name: "Bob" };
  addChat(r, ana, "  bonjour   à tous ", 1000);
  assert.equal(r.chat![0].text, "bonjour à tous");
  assert.throws(() => addChat(r, ana, "encore", 1500), /attends/);
  addChat(r, bob, "salut", 1500); // un autre joueur peut écrire
  addChat(r, ana, "x".repeat(500), 2100);
  assert.equal(r.chat![2].text.length, CHAT_MAX);
  assert.throws(() => addChat(r, bob, "   ", 5000), /vide/);
  // élève : 2 messages par minute au plus (Ana en a déjà envoyé 2) ; le formateur n'est pas limité
  // (plus d'une seconde après son dernier message, sinon c'est la règle « une seconde entre deux messages » qui s'applique)
  assert.throws(() => addChat(r, ana, "trop", 3200), /2 messages en une minute : réessaie dans 58 s/);
  addChat(r, ana, "enfin", 61_000);
  const prof = { id: "p", name: "Prof", staff: true };
  for (let i = 0; i < 5; i++) addChat(r, prof, `p${i}`, 62_000 + i * 1000);
  for (let i = 0; i < 80; i++) addChat(r, prof, `m${i}`, 100_000 + i * 1000);
  assert.equal(r.chat!.length, CHAT_KEEP);
  assert.equal(chatFor(r, false), null); // hors de la salle : rien
  assert.equal(chatFor(r, true)!.length, CHAT_KEEP);
  clearChat(r);
  assert.deepEqual(chatFor(r, true), []);
});

test("tchat : les insultes sont refusées, même déguisées ou mal écrites, sans bloquer les mots normaux", () => {
  const bad = "t'es un connard|CONNNNARD|c o n n a r d|c.o.n|espèce d'enculé|enkulé|anculé|$alope|salaupe|c0nn4rd|konar|connart|konasse|ta gueule|TA GEULE|tagueule|fdp|fils de put|nique ta mère|nik ta mer|niker|nicker|nique|bâtard|batar|batards|putain|ptain|putte|fuck|fuk|merdeee|anfoiré|enfoaré|pétace|poufiace|pédé|tapete|tarlouse|abrutie|debil|kretin|inbecile|idiote|ta mère|ta race|va te faire foutre|biatch|salo|kouillon|niktamere";
  const ok = "bonjour à tous|le député est content|je joue le cinquante|computer|on a 15 points|bien joué !|la conférence|un cochon|un canard|le salon|un conte|le compte|contre|un bouillon|bavard|youpi|une biche|merci|en retard|c'est nul|la ferme du voisin|ta carte|ma mère|la mer est belle|un débit|un abri|négocier|connaître|concours|réputation|culture|calcul|reculer|bascule|petite|bateau|salade|salopette|garçon|gars|pédagogie|pied|nickel|niveau";
  for (const b of bad.split("|")) assert.ok(hasBadWord(b), b);
  for (const o of ok.split("|")) assert.ok(!hasBadWord(o), o);
  const r: { chat?: ChatMessage[] } = {};
  assert.throws(() => addChat(r, { id: "a", name: "Ana" }, "espèce de connard", 1000), /insultes/);
  assert.equal(r.chat, undefined);
  addChat(r, { id: "a", name: "Ana" }, "pardon", 1200); // le message refusé ne compte pas
  assert.equal(r.chat!.length, 1);
});
