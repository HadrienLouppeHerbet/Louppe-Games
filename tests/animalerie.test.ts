import assert from "node:assert/strict";
import { test } from "node:test";
import { access, awayGain, build, buyUp, cleanSave, floors, fromSave, has, hasLift, hint, lift, liftFloors, myCap, myPlaces, mySlots, newGame, nextPrice, openPads, padCost, PADS, placeAt, PLACES, priceOf, progress, route, SITES, SLOT, SLOTS, spotOf, stairs, step, takeLift, toSave, UP_MAX, upCost, UPS, type Game, type Place, type Up } from "../lib/animalerie/game.ts";
import { player } from "./animalerie-joueur.ts";

const DT = 0.05, STILL = { x: 0, z: 0 };
const until = (g: Game, s: number, move = STILL) => { for (let t = 0; t < s - 1e-6; t += DT) { step(g, DT, move); g.events.length = 0; } };
const put = (g: Game, goal: string) => { [g.me.x, g.me.z, g.me.f] = spotOf(goal); };
/** Ouvre des zones, avec tout ce qu'elles demandent. */
function own(g: Game, ...ids: string[]) { for (const id of ids) { const p = PADS.find((x) => x.id === id)!; if (has(g, id)) continue; if (p.kind !== "place") own(g, ...(has(g, p.place) ? [] : [p.place]), ...p.after); build(g, id); } g.events.length = 0; return g; }
const all = (start: Place) => own(newGame(3, start), ...PADS.map((p) => p.id));

test("les données se tiennent : zones atteignables, chiens et chats seulement à l'élevage, quatre familles et des articles à l'animalerie", () => {
  for (const p of PLACES) { const g = all(p); assert.equal(openPads(g).length, 0); assert.equal(progress(g.built), 100); assert.equal(myPlaces(g)[0], p); }
  assert.deepEqual([...new Set(SLOTS.filter((s) => s.family === "chien" || s.family === "chat").map((s) => s.place))], ["elevage"]);
  const shop = SLOTS.filter((s) => s.place === "animalerie"), of = (f: string) => shop.filter((s) => s.family === f).length;
  assert.deepEqual([of("lapin"), of("cochon"), of("oiseau"), of("poisson")], [3, 2, 3, 4]);
  assert.deepEqual(shop.filter((s) => s.kind === "goods").map((s) => s.id), ["nourriture", "accessoire"]);
});

test("chemins : toutes les places utiles et toutes les zones sont accessibles depuis la rue, à pied", () => {
  const g = all("animalerie");
  for (const goal of [...SLOTS.flatMap((s) => (s.kind === "care" ? ["pen:", "care:"] : ["shelf:", "pen:", "pick:"]).map((k) => k + s.id)), ...PLACES.flatMap((p) => Array.from({ length: floors(g, p) }, (_, f) => `depot:${p}:${f}`))]) {
    const [x, z, f] = spotOf(goal), p = placeAt(g, x, z)!, from = f ? { x: lift(p).spot[0], z: lift(p).spot[1], f } : { x: 7, z: 14, f };
    const path = route(g, from, x, z), end = path[path.length - 1]; let len = 0, a = [from.x, from.z];
    for (const q of path) { len += Math.hypot(q[0] - a[0], q[1] - a[1]); a = q; }
    assert.ok(path.length > 1 || len < 15, goal); assert.ok(Math.hypot(end[0] - x, end[1] - z) < 0.01 && len < 100, `${goal} ${len}`);
  }
  // chaque zone peut être payée : un joueur y tient debout quand elle s'ouvre, et l'atteint
  for (const p of PADS.filter((x) => x.kind !== "place")) { const h = own(newGame(1, p.place), ...p.after), start = p.f ? lift(p.place).spot : ([SITES[p.place].door.x - 12, SITES[p.place].out] as const); if (p.f && !hasLift(h, p.place)) continue; const path = route(h, { x: start[0], z: start[1], f: p.f }, p.x, p.z); assert.ok(path.length > 1 || Math.hypot(p.x - start[0], p.z - start[1]) < 25, p.id); }
});

test("la rue : on traverse au passage piéton, nulle part ailleurs ; on n'entre pas dans un lieu fermé", () => {
  const walkTo = (x: number, z: number, move: { x: number; z: number }) => { const g = newGame(1); g.me.x = x; g.me.z = z; until(g, 8, move); return g.me; };
  assert.ok(walkTo(7, 14, { x: 0, z: 1 }).z > 27); assert.ok(walkTo(20, 14, { x: 0, z: 1 }).z < 17.6); assert.ok(walkTo(7, 14, { x: 0, z: 1 }).z < 31, "salon fermé");
  const g = own(newGame(1), "salon"); g.me.x = 7; g.me.z = 14; until(g, 8, { x: 0, z: 1 }); assert.equal(placeAt(g, g.me.x, g.me.z), "salon");
});

test("étages : l'escalier d'abord, puis l'ascenseur, qui mène seul au 2e", () => {
  const g = own(newGame(1), "a.etage1"), [x, z] = stairs("animalerie").low;
  assert.equal(floors(g, "animalerie"), 2); assert.ok(!openPads(g).some((p) => p.id === "a.etage2"));
  // passer devant ne fait pas monter ; marcher dedans, si
  [g.me.x, g.me.z] = [x + 1.5, z]; until(g, 1, { x: -1, z: 0 }); assert.equal(g.me.f, 0);
  [g.me.x, g.me.z] = [x, z]; until(g, 0.1, { x: 0, z: -1 }); assert.ok(g.me.ride); until(g, 2.5, { x: 0, z: -1 }); assert.equal(g.me.f, 1, "on reste en haut en continuant tout droit");
  until(g, 0.2, { x: 0, z: 1 }); until(g, 2); assert.equal(g.me.f, 0);
  assert.deepEqual(liftFloors(g), []);
  own(g, "a.ascenseur", "a.etage2"); [g.me.x, g.me.z] = lift("animalerie").spot;
  assert.deepEqual(liftFloors(g), [0, 1, 2]); assert.ok(takeLift(g, 2)); until(g, 2); assert.equal(g.me.f, 2); assert.equal(access(g, g.me, 0)!.k, "lift");
  assert.equal(takeLift(g, 5), false);
});

test("un lieu tourne tout seul avec caissier et soigneurs, étages compris ; pas sans", () => {
  const run = (start: Place, ids: string[], s = 240) => { const g = own(newGame(5, start), ...ids); g.me.x = 30; g.me.z = 14; until(g, s); return g; };
  assert.equal(run("animalerie", ["nourriture"]).served, 0);
  for (const [p, ids] of [["animalerie", ["a.soigneur", "a.menage", "rouge"]], ["salon", ["s.soigneur", "s.menage", "coupe"]], ["elevage", ["e.soigneur", "e.menage", "husky"]]] as const) { const g = run(p, [...ids]); assert.ok(g.served > 18, `${p} ${g.served}`); assert.ok(g.shops[p]!.mess.length <= 3); assert.ok(g.shops[p]!.coins > 150); }
  // des clients montent, achètent et redescendent payer
  const g = own(newGame(5), "a.soigneur2", "a.ascenseur"), seen = new Set<number>(); g.me.x = 30; g.me.z = 14;
  for (let t = 0; t < 200; t += DT) { step(g, DT, STILL); g.events.length = 0; for (const c of g.shops.animalerie!.clients) if (c.f === 1 && c.carry.includes("canari")) seen.add(c.id); else if (c.state === "out" && c.f === 0) seen.delete(-c.id); }
  assert.ok(seen.size > 3, String(seen.size)); assert.ok(g.served > 25);
});

test("salon : on remplit la table, on reste à côté, l'animal est soigné et le client paie", () => {
  const g = newGame(2, "salon"); g.pens.bain.food = 0; g.me.x = 12; g.me.z = 45; until(g, 14);
  const c = g.shops.salon!.clients[0]; assert.equal(c.at, "bain"); assert.ok(c.pet); put(g, "care:bain"); until(g, 4); assert.equal(c.clean, 0, "sans shampoing, rien n'avance");
  g.me.carry = ["savon"]; until(g, 4); assert.equal(c.clean, 1); assert.equal(c.bill, priceOf(g, "bain")); assert.deepEqual(g.me.carry, []);
  g.me.x = SITES.salon.serve.x; g.me.z = SITES.salon.serve.z; until(g, 10); assert.ok(g.served >= 1); assert.ok(g.shops.salon!.coins >= c.bill);
});

test("rayons : les cartons arrivent tout seuls, sans nourriture", () => {
  const g = own(newGame(1), "nourriture"); g.pens.nourriture.ready = 0; g.me.x = 7; g.me.z = 14; until(g, 14); assert.equal(g.pens.nourriture.ready, 6);
  put(g, "pick:nourriture"); until(g, 1); assert.deepEqual(g.me.carry.slice(0, 3), ["nourriture", "nourriture", "nourriture"]); put(g, "shelf:nourriture"); until(g, 1); assert.equal(g.shelf.nourriture, 3);
});

test("le joueur ne traverse ni meubles ni murs, et ne porte pas plus que sa limite", () => {
  const g = newGame(2); let s = 9;
  for (let i = 0; i < 20000; i++) {
    if (i % 25 === 0) s = (s * 16807) % 2147483647;
    const a = (s % 628) / 100; step(g, DT, { x: Math.cos(a), z: Math.sin(a) }); g.events.length = 0;
    assert.ok(g.me.carry.length <= myCap(g));
    assert.ok(Math.abs(g.me.x - SLOT.nain.x) > 2.3 || Math.abs(g.me.z + 6.4) > 1.8, "dans l'enclos");
    assert.ok(g.me.x > -12 && g.me.x < 73 && g.me.z > -9 && g.me.z < 31);
  }
});

test("reposer : 2 s immobile là où on l'a pris, sans rien perdre ni reprendre aussitôt", () => {
  let g = newGame(1); put(g, "depot:animalerie:0"); until(g, 1.5); assert.deepEqual(g.me.carry, ["food", "food", "food"]);
  until(g, 3); assert.deepEqual(g.me.carry, []); until(g, 5); assert.deepEqual(g.me.carry, []);
  g.me.x = 0; until(g, 0.2); put(g, "depot:animalerie:0"); until(g, 1.5); assert.equal(g.me.carry.length, 3, "on peut en reprendre après être parti");
  g.me.x = 5; g.me.z = 5; until(g, 6); assert.equal(g.me.carry.length, 3, "s'arrêter ailleurs ne repose rien");
  g = newGame(1); g.me.carry = ["nain", "nain", "nain"]; g.pens.nain = { food: 0, ready: 6, t: 0, who: 0 }; put(g, "pick:nain"); until(g, 1.8); assert.equal(g.me.carry.length, 3); until(g, 1);
  assert.deepEqual([g.me.carry.length, g.pens.nain.ready], [0, 9]);
  g = own(newGame(1), "rouge"); g.me.carry = ["rouge", "nain"]; g.pens.nain = { food: 0, ready: 0, t: 0, who: 0 }; put(g, "pick:nain"); until(g, 3); assert.deepEqual([g.me.carry, g.pens.nain.ready], [["rouge"], 1]);
  g = newGame(1); g.pens.nain = { food: 4, ready: 1, t: 0, who: 0 }; put(g, "pick:nain"); until(g, 5); assert.equal(g.me.carry.length, 2, "attendre le prochain petit ne repose pas");
  // le shampoing du salon se repose à la réserve de l'animalerie
  g = newGame(1); g.me.carry = ["savon", "savon"]; put(g, "depot:animalerie:0"); until(g, 3); assert.deepEqual(g.me.carry, []);
});

test("sauvegarde : on retrouve ses lieux ; une sauvegarde abîmée ou trafiquée est remise d'aplomb", () => {
  const g = newGame(4, "salon"), go = player(g); for (let t = 0; t < 700; t += DT) { go(DT); g.events.length = 0; }
  const s = toSave(g, 1000), back = fromSave(cleanSave(JSON.parse(JSON.stringify(s)))!);
  assert.deepEqual([back.built, back.up, back.money, back.served, back.shops.salon!.staff.length], [g.built, g.up, Math.floor(g.money + g.shops.salon!.coins), g.served, g.shops.salon!.staff.length]);
  assert.equal(placeAt(back, back.me.x, back.me.z), "salon");
  const full = all("elevage"), fs = toSave(full, 1); assert.ok(JSON.stringify(fs).length < 3500); assert.deepEqual([...cleanSave(fs)!.built].sort(), [...full.built].sort()); assert.equal(fromSave(fs).shops.animalerie!.staff.length, 5);
  for (const bad of [null, 3, "x", {}, { v: 3, built: ["salon"] }, { v: 2, built: [] }, { v: 2, built: ["rouge"] }, { v: 1 }]) assert.equal(cleanSave(bad), null);
  const c = cleanSave({ v: 2, built: ["animalerie", "persan", "elevage", "fusée", "toString", "nourriture"], money: -5, up: { speed: 99, cap: "a" }, pens: { nain: [NaN, 50] }, paid: { persan: 1e9, rouge: 1e9 } })!;
  assert.deepEqual([c.built, c.money, c.up.speed, c.up.cap, c.pens.nain, c.paid.rouge], [["animalerie", "nain", "nourriture"], 0, UP_MAX, 0, [0, 15], 259]);
});

test("anciennes parties : rien n'est perdu, chats et chiens passent à l'élevage, ouvert d'office", () => {
  const old = (built: string[], more = {}) => cleanSave({ v: 1, at: 5, money: 700, built: ["lapin", ...built], up: { speed: 2 }, paid: {}, pens: { lapin: [3, 2] }, shelf: {}, served: 40, time: 60, earned: 900, rate: 30, ...more })!;
  assert.deepEqual(old([]).built, ["animalerie", "nain"]); assert.deepEqual([old([], { paid: { hamster: 25 } }).money, old([]).up.speed, old([]).served], [725, 2, 40]);
  const full = ["hamster", "caissier", "poisson", "soigneur", "agrandir", "menage", "perroquet", "soigneur2", "chat", "fontaine", "chien", "soigneur3"], g = fromSave(old(full));
  for (const id of ["nourriture", "rouge", "cochon", "accessoire", "belier", "a.etage1", "a.soigneur2", "elevage", "golden", "tigre", "husky", "e.soigneur"]) assert.ok(has(g, id), id);
  assert.ok(old(full.slice(0, 9)).built.includes("elevage")); assert.ok(!old(full.slice(0, 8)).built.includes("elevage"));
  assert.deepEqual(cleanSave(old(full)), old(full));
});

test("absence : jamais plus que le prix complet du prochain achat, même après deux jours", () => {
  const s = { ...toSave(own(newGame(1), "a.caissier", "a.soigneur"), 0), rate: 4000 }, two = 2 * 24 * 3600_000;
  assert.equal(nextPrice(s), 260); assert.equal(awayGain(s, two), 260); assert.equal(awayGain(s, 60_000), 0); assert.equal(awayGain({ ...s, rate: 10 }, 10 * 60_000), 50);
  assert.equal(awayGain({ ...s, built: ["animalerie", "nain", "nourriture", "a.caissier"] }, two), 0, "sans soigneur, rien");
  const g = own(newGame(1), "a.soigneur", "a.menage", "cochon"), s2 = { ...toSave(g, 0), rate: 1e5 }; assert.equal(awayGain(s2, two), Math.min(...openPads(g).map((p) => padCost(g, p))));
  // tout est débloqué : le prix de la prochaine amélioration, puis plus rien
  const done = { ...toSave(all("salon"), 0), rate: 1e5 }; assert.equal(awayGain(done, two), upCost("speed", 0)); for (const u of Object.keys(UPS) as Up[]) done.up[u] = UP_MAX; assert.equal(awayGain(done, two), 0);
});

test("premiers pas guidés dans chaque lieu ; la flèche passe par l'escalier et montre un lieu demandé", () => {
  assert.match(hint(newGame(1))!.text[0], /Va chercher : lapins nains/); assert.match(hint(newGame(1, "elevage"))!.text[0], /golden/);
  const s = newGame(1, "salon"); s.pens.bain.food = 0; assert.match(hint(s)!.text[0], /shampoing/);
  const g = own(newGame(1), "a.etage1", "a.menage", "belier"); g.money = 3900; const h = hint(g)!; assert.match(h.text[0], /Canaris/); assert.deepEqual([h.x, h.z], [...stairs("animalerie").low]);
  own(g, "salon"); g.money = 0; g.goto = "salon"; assert.match(hint(g)!.text[0], /Salon/); g.me.x = 7; g.me.z = 33; until(g, 0.1); assert.equal(g.goto, null);
});

test("améliorations : payées une fois, jusqu'au maximum", () => {
  const g = newGame(1); g.money = upCost("speed", 0); assert.ok(buyUp(g, "speed")); assert.equal(g.money, 0); assert.ok(!buyUp(g, "speed")); g.up.speed = UP_MAX; g.money = 1e9; assert.ok(!buyUp(g, "speed")); assert.ok(mySlots(g).length === 1);
});

test("parties sur le serveur : 3 emplacements, la plus récente gagne, effacer, avancement", async () => {
  const { getSaves, putSave, boards } = await import("../lib/animalerie/saves.ts");
  const s = toSave(newGame(1), 5000);
  await putSave("e1", 1, { ...s, money: 7 }, 9000); await putSave("e1", 1, { ...s, money: 3, at: 4000 }, 9000);
  assert.deepEqual((await getSaves("e1")).map((x) => x?.money ?? null), [null, 7, null]);
  assert.equal((await putSave("e1", 0, { ...s, at: 1e13 }, 9000))[0]!.at, 9000, "une date dans le futur est ramenée à maintenant");
  for (const [slot, raw] of [[3, s], [-1, s], [0.5, s], [0, { v: 9 }]] as const) await assert.rejects(putSave("e1", slot, raw), /invalide/);
  await putSave("e2", 0, { ...s, built: ["animalerie", "nourriture"] }, 9000);
  assert.deepEqual((await boards()).map((r) => r!.id), ["e2", "e1"]);
  await putSave("e1", 1, null); assert.equal((await getSaves("e1"))[1], null); assert.deepEqual(await getSaves("inconnu"), [null, null, null]);
});
