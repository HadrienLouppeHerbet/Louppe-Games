import assert from "node:assert/strict";
import { test } from "node:test";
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
  for (let i = 0; i < 80; i++) addChat(r, ana, `m${i}`, 10_000 + i * 1000);
  assert.equal(r.chat!.length, CHAT_KEEP);
  assert.equal(chatFor(r, false), null); // hors de la salle : rien
  assert.equal(chatFor(r, true)!.length, CHAT_KEEP);
  clearChat(r);
  assert.deepEqual(chatFor(r, true), []);
});
