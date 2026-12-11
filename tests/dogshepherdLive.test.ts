import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveHub, MAX_STUDENT_ROOMS, type LiveResult } from "../lib/dogshepherd/live/hub.ts";
import { applySnapshot, type ServerMsg } from "../lib/dogshepherd/live/protocol.ts";
import { makeTicket, readTicket, type TicketUser } from "../lib/dogshepherd/live/ticket.ts";
import { createGame } from "../lib/dogshepherd/sim.ts";

test("ds-live : ticket signé, refusé s'il est modifié ou expiré", () => {
  const t = makeTicket({ id: "e1", name: "Léa MARTIN", staff: false }, 1000);
  assert.deepEqual(readTicket(t, 2000), { id: "e1", name: "Léa MARTIN", staff: false });
  assert.equal(readTicket(t, 1000 + 61_000), null);
  const [data, sig] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ id: "e2", name: "Tom", staff: true, exp: 1e15 })).toString("base64url");
  assert.equal(readTicket(`${forged}.${sig}`, 2000), null);
  assert.equal(readTicket(`${data}.x${sig}`, 2000), null);
  assert.equal(readTicket(42), null);
});

/** Un hub avec une horloge à la main, et des joueurs qui notent les messages reçus. */
function setup(opts: { onOver?: (r: LiveResult) => void } = {}) {
  let now = 0;
  const hub = new LiveHub({ now: () => now, seed: () => 7, onOver: opts.onOver });
  const player = (id: string, staff = false) => {
    const got: ServerMsg[] = [];
    const c = hub.connect((m) => got.push(m));
    const u: TicketUser = { id, name: `${id} TEST`, staff };
    hub.handle(c, { t: "hello", ticket: "" }, u);
    const send = (m: unknown) => hub.handle(c, m);
    const last = <T extends ServerMsg["t"]>(t: T) => [...got].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;
    return { c, got, send, last };
  };
  // comme la boucle du serveur : un tour toutes les 10 ms
  const wait = (ms: number) => {
    for (let t = 0; t < ms; t += 10) {
      now += Math.min(10, ms - t);
      hub.tick();
    }
  };
  return { hub, player, wait };
}

test("ds-live : salle coop, l'hôte lance, le serveur fait avancer la partie", () => {
  const { hub, player, wait } = setup();
  const a = player("a"), b = player("b");
  a.send({ t: "create", kind: "coop", size: 2 });
  const id = a.last("room")!.room!.id;
  assert.match(id, /^[A-Z]{4}$/);
  // seul : pas assez de joueurs
  a.send({ t: "start" });
  assert.match(a.last("error")!.message, /au moins 2/);
  b.send({ t: "join", room: id.toLowerCase() });
  assert.equal(a.last("room")!.room!.players.length, 2);
  assert.notEqual(a.last("room")!.room!.players[0].dog, a.last("room")!.room!.players[1].dog, "chiens différents par défaut");
  // seul l'hôte règle et lance
  b.send({ t: "setup", level: "difficile" });
  assert.match(b.last("error")!.message, /hôte/);
  a.send({ t: "setup", level: "facile", map: "03-berge" });
  b.send({ t: "start" });
  assert.match(b.last("error")!.message, /hôte/);
  a.send({ t: "start" });
  const start = b.last("start")!.start;
  assert.deepEqual([start.map, start.mode, start.seed, start.order], ["03-berge", "facile", 7, ["a", "b"]]);
  // le navigateur recrée la même partie : mêmes brebis au départ
  const local = createGame({ mapId: start.map, mode: start.mode, seed: start.seed, dogs: start.dogs, teams: start.teams });
  assert.equal(local.sheep.length, 9);
  const g = hub.rooms.get(id)!.game!;
  assert.deepEqual(local.sheep.map((s) => [s.x, s.y]), g.sheep.map((s) => [s.x, s.y]));
  // 1 s de jeu : 30 pas, un état tous les 2 pas ; le chien de b part à droite
  const [x0, y0, a0] = [g.dogs[1].x, g.dogs[1].y, g.dogs[0].x];
  b.send({ t: "in", x: 8, y: 0 });
  const before = b.got.filter((m) => m.t === "snap").length;
  wait(1000);
  assert.equal(g.tick, 30);
  assert.equal(b.got.filter((m) => m.t === "snap").length - before, 15);
  assert.ok(Math.hypot(g.dogs[1].x - x0, g.dogs[1].y - y0) > 20, "le chien de b a bougé");
  assert.equal(g.dogs[0].x, a0, "celui de a non");
  // l'état reçu, appliqué à la partie du navigateur, donne les mêmes positions (au dixième de pixel)
  applySnapshot(local, b.last("snap")!.snap);
  assert.ok(Math.abs(local.dogs[1].x - g.dogs[1].x) < 0.06);
  assert.equal(local.tick, 30);
  // les commandes hors bornes sont ramenées entre -8 et 8
  b.send({ t: "in", x: 900, y: -900 });
  assert.deepEqual(hub.rooms.get(id)!.seats[1].input, { x: 8, y: -8, bark: false });
});

test("ds-live : un joueur qui se déconnecte en partie garde sa place et revient", () => {
  const { hub, player, wait } = setup();
  const a = player("a"), b = player("b");
  a.send({ t: "create", kind: "coop", size: 2 });
  const id = a.last("room")!.room!.id;
  b.send({ t: "join", room: id });
  a.send({ t: "start" });
  b.send({ t: "in", x: 8, y: 0 });
  hub.disconnect(b.c);
  assert.equal(a.last("room")!.room!.players[1].online, false);
  assert.deepEqual(hub.rooms.get(id)!.seats[1].input, { x: 0, y: 0, bark: false }, "son chien s'arrête");
  wait(5000);
  // il revient (nouvelle connexion) : il retrouve la partie en cours
  const b2 = player("b");
  assert.equal(b2.last("room")!.room!.id, id);
  assert.ok(b2.last("start"));
  assert.ok(b2.last("snap"));
  assert.equal(a.last("room")!.room!.players[1].online, true);
  // un inconnu ne peut pas entrer en cours de partie
  const c = player("c");
  c.send({ t: "join", room: id });
  assert.match(c.last("error")!.message, /déjà commencé/);
});

test("ds-live : duel, une équipe chacun, fin de partie et résultat", () => {
  const results: LiveResult[] = [];
  const { hub, player, wait } = setup({ onOver: (r) => results.push(r) });
  const a = player("a"), b = player("b"), c = player("c");
  a.send({ t: "create", kind: "duel", size: 3, name: "  La   finale " });
  const room = a.last("room")!.room!;
  assert.equal(room.name, "La finale");
  b.send({ t: "join", room: room.id });
  c.send({ t: "join", room: room.id });
  // équipes équilibrées à l'arrivée
  assert.deepEqual(a.last("room")!.room!.players.map((p) => p.team), [0, 1, 0]);
  b.send({ t: "me", team: 0 });
  a.send({ t: "start" });
  assert.match(a.last("error")!.message, /chaque équipe/);
  b.send({ t: "me", team: 1, dog: "golden_border" });
  a.send({ t: "start" });
  const g = hub.rooms.get(room.id)!.game!;
  assert.equal(g.mode, "duel");
  assert.deepEqual(g.dogs.map((d) => d.team), [0, 1, 0]);
  assert.equal(g.dogs[1].kind, "golden_border");
  // l'équipe 1 rentre 6 brebis : victoire
  for (const s of g.sheep.slice(0, 6)) {
    const p = g.world.pens[1].slots[g.sheep.indexOf(s)];
    Object.assign(s, { x: p.x, px: p.x, y: p.y, py: p.y });
    wait(34);
  }
  assert.equal(a.last("over")!.over.winner, 1);
  assert.equal(a.last("room")!.room!.status, "over");
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].players.map((p) => [p.id, p.team]), [["a", 0], ["b", 1], ["c", 0]]);
  // l'hôte remet la salle en attente pour rejouer
  a.send({ t: "again" });
  assert.equal(a.last("room")!.room!.status, "lobby");
});

test("ds-live : départs, salles vides fermées, limite des salles d'élèves", () => {
  const { hub, player, wait } = setup();
  const a = player("a"), b = player("b");
  a.send({ t: "create", kind: "coop", size: 2 });
  const id = a.last("room")!.room!.id;
  b.send({ t: "join", room: id });
  // l'hôte s'en va : b devient l'hôte
  a.send({ t: "leave" });
  assert.equal(a.last("room")!.room, null);
  assert.deepEqual(b.last("room")!.room!.players.map((p) => [p.id, p.host]), [["b", true]]);
  // déconnecté dans la salle d'attente : retiré au bout de 30 s, puis la salle vide est fermée
  hub.disconnect(b.c);
  wait(31_000);
  assert.equal(hub.rooms.has(id), false);
  // au plus MAX_STUDENT_ROOMS salles d'élèves ; les formateurs ne sont pas limités
  for (let i = 0; i < MAX_STUDENT_ROOMS; i++) player(`e${i}`).send({ t: "create", kind: "coop", size: 2 });
  const late = player("late");
  late.send({ t: "create", kind: "duel", size: 2 });
  assert.match(late.last("error")!.message, /déjà 5 salles/);
  const prof = player("prof", true);
  prof.send({ t: "create", kind: "duel", size: 4 });
  assert.equal(prof.last("room")!.room!.kind, "duel");
  // la liste des salles est envoyée à ceux qui n'en ont pas
  wait(10);
  assert.equal(late.last("rooms")!.rooms.length, MAX_STUDENT_ROOMS + 1);
});

test("ds-live : nombre de joueurs choisi à la création, lancement quand la salle est complète", () => {
  const { player } = setup();
  const a = player("a"), b = player("b"), c = player("c"), d = player("d");
  a.send({ t: "create", kind: "coop", size: 5 });
  assert.match(a.last("error")!.message, /de 2 à 4/);
  a.send({ t: "create", kind: "coop", size: 3 });
  const id = a.last("room")!.room!.id;
  assert.equal(a.last("room")!.room!.size, 3);
  b.send({ t: "join", room: id });
  // pas encore complète
  a.send({ t: "start" });
  assert.match(a.last("error")!.message, /pas complète \(2\/3\)/);
  // l'hôte ne peut pas descendre sous le nombre de joueurs présents, mais peut changer
  a.send({ t: "setup", size: 1 });
  assert.match(a.last("error")!.message, /de 2 à 4/);
  c.send({ t: "join", room: id });
  d.send({ t: "join", room: id });
  assert.match(d.last("error")!.message, /complète/);
  a.send({ t: "setup", size: 2 });
  assert.match(a.last("error")!.message, /plus de joueurs/);
  a.send({ t: "setup", size: 4 });
  d.send({ t: "join", room: id });
  assert.equal(a.last("room")!.room!.players.length, 4);
  a.send({ t: "start" });
  assert.equal(d.last("start")!.start.dogs.length, 4);
  // la liste des salles donne le nombre de places
  const e = player("e");
  assert.equal(e.last("rooms")!.rooms.find((r) => r.id === id)?.size, 4);
});
