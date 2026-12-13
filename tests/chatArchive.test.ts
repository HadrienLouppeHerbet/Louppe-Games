import assert from "node:assert/strict";
import { test } from "node:test";
import { archiveChat, chatDay, chatIndex } from "../lib/chatArchive.ts";
import { addChat } from "../lib/chat.ts";

test("archive des tchats : rangée par jeu, par jour (heure de Paris) puis par salle", async () => {
  const lundi = Date.UTC(2026, 11, 14, 9, 0); // 10 h à Paris
  const mardiMinuit = Date.UTC(2026, 11, 14, 23, 30); // 0 h 30 à Paris : déjà mardi
  const table1 = { id: "t1", name: "Table 1" };
  const table2 = { id: "t2", name: "Table 2" };
  await archiveChat("rummy", table1, { pid: "a", name: "Ana", text: "salut", at: lundi });
  await archiveChat("rummy", table1, { pid: "b", name: "Bob", text: "à toi", at: lundi + 60_000 });
  await archiveChat("rummy", table2, { pid: "c", name: "Cléa", text: "bonne nuit", at: mardiMinuit });
  await archiveChat("imposter", { id: "s1", name: "Salle 1" }, { pid: "a", name: "Ana", text: "c'est lui", at: lundi });
  await archiveChat("rummy", table1, null); // rien à archiver

  assert.deepEqual(await chatIndex(), { rummy: { "2026-12-14": 1, "2026-12-15": 1 }, imposter: { "2026-12-14": 1 } });
  const day = await chatDay("rummy", "2026-12-14");
  assert.equal(day.length, 1);
  assert.equal(day[0].room, "Table 1");
  assert.deepEqual(day[0].messages.map((m) => `${m.name}: ${m.text}`), ["Ana: salut", "Bob: à toi"]);
  assert.equal((await chatDay("rummy", "2026-12-15"))[0].messages[0].text, "bonne nuit");
});

test("addChat renvoie le message accepté (c'est lui qui est archivé)", () => {
  const room = { chat: [] };
  const m = addChat(room, { id: "p1", name: "Ana" }, "  bonjour   tout le monde ", 1000);
  assert.deepEqual(m, { pid: "p1", name: "Ana", text: "bonjour tout le monde", at: 1000 });
});
