import assert from "node:assert/strict";
import { test } from "node:test";
import { access, alone, awayGain, build, buyUp, cleanSave, crowd, DECOR, desks, floors, fromSave, has, hasLift, hint, lift, liftFloors, missing, myCap, myPlaces, mySlots, newGame, nextPrice, openPads, padCost, PADS, penBox, placeAt, PLACES, priceOf, progress, roomFor, route, sacksFor, shelfBox, SITES, SLOT, SLOTS, spotOf, stairs, stars, step, tableBox, takeLift, toSave, UP_MAX, upCost, UPS, type Game, type Place, type Up } from "../lib/animalerie/game.ts";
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
  assert.deepEqual([of("lapin"), of("cochon"), of("oiseau"), of("poisson")], [3, 3, 3, 4]);
  assert.deepEqual(shop.filter((s) => s.kind === "goods").map((s) => s.id), ["nourriture", "accessoire"]);
  assert.equal(SLOTS.filter((s) => s.family === "chien").length, 7); assert.deepEqual(shop.filter((s) => s.kind === "cafe").map((s) => [s.id, s.f]), [["cafe", 2], ["gateau", 2]]);
});

test("chemins : toutes les places utiles et toutes les zones sont accessibles depuis la rue, à pied", () => {
  const g = all("animalerie");
  for (const goal of [...SLOTS.flatMap((s) => (s.kind === "care" ? ["pen:", "care:"] : s.kind === "yard" ? ["pen:", "sell:"] : ["shelf:", "pen:", "pick:"]).map((k) => k + s.id)), ...PLACES.flatMap((p) => Array.from({ length: floors(g, p) }, (_, f) => `depot:${p}:${f}`))]) {
    const [x, z, f] = spotOf(goal), p = placeAt(g, x, z)!, from = f ? { x: lift(p).spot[0], z: lift(p).spot[1], f } : { x: 7, z: 14, f };
    const path = route(g, from, x, z), end = path[path.length - 1]; let len = 0, a = [from.x, from.z];
    for (const q of path) { len += Math.hypot(q[0] - a[0], q[1] - a[1]); a = q; }
    assert.ok(path.length > 1 || len < 15, goal); assert.ok(Math.hypot(end[0] - x, end[1] - z) < 0.01 && len < 100, `${goal} ${len}`);
  }
  // chaque zone peut être payée : un joueur y tient debout quand elle s'ouvre, et l'atteint
  for (const p of PADS.filter((x) => x.kind !== "place")) { const h = own(newGame(1, p.place), ...p.after), start = p.f ? lift(p.place).spot : (SITES[p.place].ends[0] as readonly [number, number]); if (p.f && !hasLift(h, p.place)) continue; const path = route(h, { x: start[0], z: start[1], f: p.f }, p.x, p.z); assert.ok(path.length > 1 || Math.hypot(p.x - start[0], p.z - start[1]) < 25, p.id); }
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
  const run = (start: Place, ids: string[], s = 240) => { const g = own(newGame(5, start), ...ids); g.me.x = 29; g.me.z = 14; until(g, s); return g; };
  assert.equal(run("animalerie", ["nourriture"]).served, 0);
  for (const [p, ids] of [["animalerie", ["a.soigneur", "a.menage", "rouge"]], ["salon", ["s.soigneur", "s.menage", "coupe"]], ["elevage", ["e.soigneur", "e.menage", "husky"]]] as const) { const g = run(p, [...ids]); assert.ok(g.served > (p === "elevage" ? 9 : 18), `${p} ${g.served}`); assert.ok(g.shops[p]!.mess.length <= 3); assert.ok(g.shops[p]!.coins > 150); }
  // des clients montent, achètent et redescendent payer
  const g = own(newGame(5), "a.1soigneur", "a.ascenseur"), seen = new Set<number>(); g.me.x = 29; g.me.z = 14;
  for (let t = 0; t < 200; t += DT) { step(g, DT, STILL); g.events.length = 0; for (const c of g.shops.animalerie!.clients) if (c.f === 1 && c.carry.includes("canari")) seen.add(c.id); else if (c.state === "out" && c.f === 0) seen.delete(-c.id); }
  assert.ok(seen.size > 3, String(seen.size)); assert.ok(g.served > 25);
});

test("salon : on remplit la table, on reste à côté, l'animal est soigné et le client paie", () => {
  const g = newGame(2, "salon"); g.pens.bain.food = 0; g.me.x = 12; g.me.z = 45; until(g, 14);
  const c = g.shops.salon!.clients[0]; assert.equal(c.at, "bain"); assert.ok(c.pet); put(g, "care:bain"); until(g, 4); assert.equal(c.clean, 0, "sans shampoing, rien n'avance");
  g.me.carry = ["savon"]; until(g, 4); assert.equal(c.clean, 1); assert.equal(c.bill, priceOf(g, "bain")); assert.deepEqual(g.me.carry, []);
  [g.me.x, g.me.z] = desks(g, "salon")[0].serve; until(g, 10); assert.ok(g.served >= 1); assert.ok(g.shops.salon!.coins >= c.bill);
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
    assert.ok(g.me.x > -12 && g.me.x < 43 && g.me.z > -9 && g.me.z < 38);
  }
});

test("reposer : 2 s immobile là où on l'a pris, sans rien perdre ni reprendre aussitôt", () => {
  let g = newGame(1); g.pens.nain = { food: 0, ready: 0, t: 0, who: [] }; put(g, "depot:animalerie:0"); until(g, 1.5); assert.deepEqual(g.me.carry, ["food", "food", "food"]);
  until(g, 3); assert.deepEqual(g.me.carry, []); until(g, 5); assert.deepEqual(g.me.carry, []);
  g.me.x = 0; until(g, 0.2); put(g, "depot:animalerie:0"); until(g, 1.5); assert.equal(g.me.carry.length, 3, "on peut en reprendre après être parti");
  g.me.x = 5; g.me.z = 5; until(g, 6); assert.equal(g.me.carry.length, 3, "s'arrêter ailleurs ne repose rien");
  g = newGame(1); g.me.carry = ["nain", "nain", "nain"]; g.pens.nain = { food: 0, ready: 6, t: 0, who: [] }; put(g, "pick:nain"); until(g, 1.8); assert.equal(g.me.carry.length, 3); until(g, 1);
  assert.deepEqual([g.me.carry.length, g.pens.nain.ready], [0, 9]);
  g = own(newGame(1), "rouge"); g.me.carry = ["rouge", "nain"]; g.pens.nain = { food: 0, ready: 0, t: 0, who: [] }; put(g, "pick:nain"); until(g, 3); assert.deepEqual([g.me.carry, g.pens.nain.ready], [["rouge"], 1]);
  g = newGame(1); g.pens.nain = { food: 4, ready: 1, t: 0, who: [] }; put(g, "pick:nain"); until(g, 5); assert.equal(g.me.carry.length, 2, "attendre le prochain petit ne repose pas");
  // le shampoing du salon se repose à la réserve de l'animalerie
  g = newGame(1); g.me.carry = ["savon", "savon"]; put(g, "depot:animalerie:0"); until(g, 3); assert.deepEqual(g.me.carry, []);
});

test("sauvegarde : on retrouve ses lieux ; une sauvegarde abîmée ou trafiquée est remise d'aplomb", () => {
  const g = newGame(4, "salon"), go = player(g); for (let t = 0; t < 700; t += DT) { go(DT); g.events.length = 0; }
  const s = toSave(g, 1000), back = fromSave(cleanSave(JSON.parse(JSON.stringify(s)))!);
  assert.deepEqual([back.built, back.up, back.money, back.served, back.shops.salon!.staff.length], [g.built, g.up, Math.floor(g.money + g.shops.salon!.coins), g.served, g.shops.salon!.staff.length]);
  assert.equal(placeAt(back, back.me.x, back.me.z), "salon");
  const full = all("elevage"), fs = toSave(full, 1); assert.ok(JSON.stringify(fs).length < 3500); assert.deepEqual([...cleanSave(fs)!.built].sort(), [...full.built].sort()); assert.equal(fromSave(fs).shops.animalerie!.staff.length, 14);
  for (const bad of [null, 3, "x", {}, { v: 4, built: ["salon"] }, { v: 2, built: [] }, { v: 2, built: ["rouge"] }, { v: 1 }]) assert.equal(cleanSave(bad), null);
  const c = cleanSave({ v: 2, built: ["animalerie", "persan", "elevage", "fusée", "toString", "nourriture"], money: -5, up: { speed: 99, cap: "a" }, pens: { nain: [NaN, 50] }, paid: { persan: 1e9, rouge: 1e9 } })!;
  assert.deepEqual([c.built, c.money, c.up.speed, c.up.cap, c.pens.nain, c.paid.rouge], [["animalerie", "nain", "nourriture"], 0, UP_MAX, 0, [0, 15], 219]);
});

test("anciennes parties : rien n'est perdu, chats et chiens passent à l'élevage, ouvert d'office", () => {
  const old = (built: string[], more = {}) => cleanSave({ v: 1, at: 5, money: 700, built: ["lapin", ...built], up: { speed: 2 }, paid: {}, pens: { lapin: [3, 2] }, shelf: {}, served: 40, time: 60, earned: 900, rate: 30, ...more })!;
  assert.deepEqual(old([]).built, ["animalerie", "nain"]); assert.deepEqual([old([], { paid: { hamster: 25 } }).money, old([]).up.speed, old([]).served], [725, 2, 40]);
  const full = ["hamster", "caissier", "poisson", "soigneur", "agrandir", "menage", "perroquet", "soigneur2", "chat", "fontaine", "chien", "soigneur3"], g = fromSave(old(full));
  for (const id of ["nourriture", "rouge", "cochon", "accessoire", "belier", "a.etage1", "a.1soigneur", "elevage", "golden", "tigre", "husky", "e.soigneur"]) assert.ok(has(g, id), id);
  assert.ok(old(full.slice(0, 9)).built.includes("elevage")); assert.ok(!old(full.slice(0, 8)).built.includes("elevage"));
  assert.deepEqual(cleanSave(old(full)), old(full));
});

test("absence : jamais plus que le prix complet du prochain achat, même après deux jours", () => {
  const s = { ...toSave(own(newGame(1), "a.caissier", "a.soigneur"), 0), rate: 4000 }, two = 2 * 24 * 3600_000;
  assert.equal(nextPrice(s), 220); assert.equal(awayGain(s, two), 220); assert.equal(awayGain(s, 60_000), 0); assert.equal(awayGain({ ...s, rate: 10 }, 10 * 60_000), 50);
  assert.equal(awayGain({ ...s, built: ["animalerie", "nain", "nourriture", "a.caissier"] }, two), 0, "sans soigneur, rien");
  const g = own(newGame(1), "a.soigneur", "a.menage", "cochon"), s2 = { ...toSave(g, 0), rate: 1e5 }; assert.equal(awayGain(s2, two), Math.min(...openPads(g).map((p) => padCost(g, p))));
  // tout est débloqué : le prix de la prochaine amélioration, puis plus rien
  const done = { ...toSave(all("salon"), 0), rate: 1e5 }; assert.equal(awayGain(done, two), upCost("speed", 0)); for (const u of Object.keys(UPS) as Up[]) done.up[u] = UP_MAX; assert.equal(awayGain(done, two), 0);
});

test("premiers pas guidés dans chaque lieu ; la flèche passe par l'escalier et montre un lieu demandé", () => {
  assert.match(hint(newGame(1))!.text[0], /Va chercher : lapins nains/); const e = newGame(1, "elevage"); assert.match(hint(e)!.text[0], /croquettes/); e.pens.golden = { food: 4, ready: 4, t: 0, who: [] }; until(e, 25); assert.match(hint(e)!.text[0], /Un client attend.*golden/);
  const s = newGame(1, "salon"); s.pens.bain.food = 0; assert.match(hint(s)!.text[0], /shampoing/);
  const g = own(newGame(1), "a.etage1", "a.menage", "belier", "a.soigneur2", "a.caissier2"); g.money = 3900; const h = hint(g)!; assert.match(h.text[0], /Canaris/); assert.deepEqual([h.x, h.z], [...stairs("animalerie").low]);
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
  // classement : aux pièces gagnées ; la meilleure partie reste, même effacée ; même total, même place
  await putSave("e1", 1, { ...s, at: 9400, earned: 900 }, 9500); await putSave("e2", 0, { ...s, at: 9500, earned: 400 }, 9600); await putSave("e3", 0, { ...s, earned: 400 }, 9600);
  const table = async () => (await boards()).map((r) => [r.id, r.coins, r.rank]); assert.deepEqual((await table())[0], ["e1", 900, 1]); assert.deepEqual((await table()).slice(1).map((r) => r[2]), [2, 2]);
  await putSave("e2", 0, { ...s, at: 9600, earned: 1500 }, 9700); await putSave("e2", 0, null); await putSave("e2", 0, { ...s, at: 9800, earned: 10 }, 9900); assert.deepEqual((await table())[0], ["e2", 1500, 1]);
  await putSave("e1", 1, null); assert.equal((await getSaves("e1"))[1], null); assert.deepEqual(await getSaves("inconnu"), [null, null, null]);
});

test("équipe : par étage, 2 caisses, 2 caissiers et 2 soigneurs (3 à l'élevage) ; un seul agent d'entretien par lieu", () => {
  const g = all("animalerie");
  for (const p of PLACES) {
    const staff = g.shops[p]!.staff, n = floors(g, p), k = p === "elevage" ? 3 : 2; assert.equal(desks(g, p).length, n * k); assert.equal(staff.filter((s) => s.kind === "menage").length, 1); assert.deepEqual(missing(g, p), []);
    for (let f = 0; f < n; f++) { assert.equal(staff.filter((s) => s.kind === "soigneur" && s.home === f).length, k); assert.deepEqual(staff.filter((s) => s.kind === "caissier" && s.home === f).map((s) => s.desk), [0, 1, 2].slice(0, k)); }
  }
  // les caisses servent toutes, étages compris, et l'argent arrive au rez-de-chaussée
  const used = new Set<string>(); g.me.x = 29; g.me.z = 14; for (let t = 0; t < 150; t += DT) { step(g, DT, STILL); for (const e of g.events) if (e.k === "sale") used.add(`${e.x}/${e.f}`); g.events.length = 0; }
  assert.ok(used.size >= 9, [...used].join(" ")); assert.ok(g.shops.animalerie!.coins > 1000);
});

test("notoriété : seul et sans personnel elle baisse, mais jamais à zéro ; avec une équipe elle remonte vite, et les clients aussi", () => {
  const g = own(newGame(7), "rouge", "salon", "brossage"); g.served = 10; g.me.x = 29; g.me.z = 14; const start = crowd(g.shops.salon!); until(g, 900);
  const low = stars(g.shops.salon!), few = crowd(g.shops.salon!); assert.ok(low >= 1.5 && low <= 2.5, String(low)); assert.ok(few < start && few > 0.5); assert.ok(g.shops.salon!.clients.length > 0, "il vient toujours du monde");
  own(g, "s.soigneur", "s.menage"); until(g, 420); assert.ok(stars(g.shops.salon!) >= 4, String(stars(g.shops.salon!))); assert.ok(crowd(g.shops.salon!) > start);
  // saletés : la propreté baisse, puis remonte
  g.shops.salon!.staff = g.shops.salon!.staff.filter((s) => s.kind !== "menage"); g.shops.salon!.mess = Array.from({ length: 6 }, (_, i) => ({ id: 1e6 + i, x: i * 2, z: 39.5, t: 0 })); const before = g.shops.salon!.clean; until(g, 60); assert.ok(g.shops.salon!.clean < before);
});

test("s'éparpiller rapporte beaucoup moins que des lieux qui tournent tout seuls", () => {
  const earn = (...ids: string[]) => { const g = own(newGame(7), "nourriture", "a.caissier", "rouge", ...ids), go = player(g); for (let t = 0; t < 900; t += DT) { g.money = 0; go(DT); g.events.length = 0; } return g.earned; };
  const spread = earn("salon", "brossage", "elevage", "tigre"), solo = earn("a.soigneur", "a.menage"), two = earn("a.soigneur", "a.menage", "salon", "coupe", "s.soigneur", "s.menage");
  assert.ok(spread < solo * 0.8, `${spread} ${solo}`); assert.ok(spread < two * 0.4, `${spread} ${two}`);
  // les prix ne montent qu'avec des lieux autonomes ; le jeu prévient avant d'ouvrir trop tôt
  const g = own(newGame(1), "a.caissier", "rouge"), price = priceOf(g, "nain"); assert.ok(openPads(g).some((p) => p.id === "salon")); own(g, "salon"); assert.equal(priceOf(g, "nain"), price); own(g, "a.menage", "s.menage"); assert.ok(alone(g, "salon")); assert.ok(priceOf(g, "nain") > price);
});

test("parties d'avant les équipes (v2) : chaque employé garde son étage, l'argent engagé est rendu", () => {
  const ids = ["animalerie", "nain", "nourriture", "a.caissier", "rouge", "a.soigneur", "a.agrandir", "cochon", "accessoire", "a.etage1", "canari", "a.soigneur2", "elevage", "golden", "tigre", "e.caissier", "husky", "e.soigneur", "e.agrandir", "siamois", "e.soigneur2"];
  const s = cleanSave({ v: 2, at: 5, money: 100, built: ids, up: {}, paid: { "s.soigneur2": 40, persan: 30 }, pens: {}, shelf: {}, served: 9, time: 1, earned: 1, rate: 1, here: "elevage" })!;
  for (const id of [...ids.filter((x) => x !== "a.soigneur2"), "a.1soigneur"]) assert.ok(s.built.includes(id), id);
  assert.deepEqual([s.v, s.money, s.paid.persan, s.here, s.notes.elevage], [3, 140, 30, "elevage", [0.6, 0.6]]); assert.deepEqual(cleanSave(s), s);
});

test("on ne prend que ce qu'on peut reposer : animaux, articles et sacs, joueur et employés", () => {
  const g = newGame(1); g.up.cap = 6; g.shelf.nain = 6; g.pens.nain = { food: 0, ready: 6, t: 0, who: [] };
  put(g, "pick:nain"); until(g, 1.5); assert.equal(g.me.carry.length, 2, "2 places, 2 lapins"); assert.equal(roomFor(g, "nain"), 0);
  put(g, "shelf:nain"); until(g, 1); assert.equal(g.shelf.nain, 8); put(g, "pick:nain"); until(g, 1.5); assert.deepEqual(g.me.carry, []); assert.match(hint(g)!.text[0], /Plus de place/);
  // sacs : 12 de place par gamelle, 4 par sac ; ici 1 sac pour les lapins et 3 pour les poissons
  own(g, "rouge"); g.pens.nain.food = 7; g.pens.rouge = { food: 0, ready: 0, t: 0, who: [] }; put(g, "depot:animalerie:0"); until(g, 1.8); assert.equal(g.me.carry.length, 4); assert.equal(sacksFor(g, "animalerie", 0), 0);
  g.me.carry = []; g.pens.nain.food = g.pens.rouge.food = 12; g.me.x = 5; g.me.z = 5; until(g, 0.2); g.pens.nain.food = g.pens.rouge.food = 12; put(g, "depot:animalerie:0"); until(g, 0.5); assert.deepEqual(g.me.carry, []); assert.match(hint(g)!.text[0], /gamelles/);
  // employés : à tout moment, ce qu'ils portent (et le joueur) tient dans les vitrines
  const h = all("elevage"); h.up.staff = 6; h.me.x = 29; h.me.z = 14;
  for (let t = 0; t < 240; t += DT) { step(h, DT, STILL); h.events.length = 0; for (const s of mySlots(h)) if (s.kind === "pen" || s.kind === "goods") { const held = h.shops[s.place]!.staff.flatMap((a) => a.carry).filter((c) => c === s.id).length; assert.ok(held + h.shelf[s.id] <= 8, `${s.id} ${held} + ${h.shelf[s.id]}`); } }
  assert.ok(h.served > 60, String(h.served));
});

test("élevage : le client attend devant le box, on amène son animal dans la maison, il paie à la caisse", () => {
  const g = newGame(2, "elevage"), shop = g.shops.elevage!; g.pens.golden = { food: 0, ready: 4, t: 0, who: [] }; g.up.cap = 6;
  put(g, "sell:golden"); until(g, 2); assert.deepEqual(g.me.carry, [], "sans client, on ne prend pas d'animal"); until(g, 30);
  assert.ok(g.me.carry.length >= 1 && g.me.carry.length <= shop.clients.filter((c) => c.state === "follow").length, "un animal par client"); const c = shop.clients.find((x) => x.state === "follow")!, n = g.me.carry.length;
  [g.me.x, g.me.z] = [55, 16]; until(g, 5); assert.ok(Math.hypot(c.x - g.me.x, c.z - g.me.z) < 3, "il nous suit"); assert.equal(c.bill, 0);
  put(g, "till:elevage"); until(g, 0.1); assert.deepEqual([g.me.carry.length, c.carry, c.bill], [0, ["golden"], priceOf(g, "golden")]); assert.equal(g.pens.golden.ready, 4 - n);
  [g.me.x, g.me.z] = desks(g, "elevage")[0].serve; until(g, 12); assert.ok(shop.coins >= priceOf(g, "golden"));
  // abandonné trop longtemps, le client s'en va et l'animal retourne au box
  const h = newGame(2, "elevage"); h.pens.golden = { food: 0, ready: 1, t: 0, who: [] }; put(h, "sell:golden"); until(h, 20); assert.equal(h.me.carry.length, 1); [h.me.x, h.me.z] = [29, 14]; until(h, 95); assert.deepEqual([h.me.carry.length, h.pens.golden.ready], [0, 1]);
});

test("élevage : bien plus cher à l'unité que l'animalerie, mais bien moins de ventes", () => {
  const run = (p: Place) => { const g = all(p); g.me.x = 29; g.me.z = 14; g.shops = { [p]: g.shops[p] }; g.built = [p, ...g.built.filter((id) => !(PLACES as readonly string[]).includes(id))]; const s = g.served, e = g.earned; until(g, 300); return { sold: g.served - s, each: (g.earned - e) / (g.served - s) }; };
  const farm = run("elevage"), shop = run("animalerie"); assert.ok(farm.sold > 15 && farm.sold < shop.sold * 0.5, `${farm.sold} ${shop.sold}`); assert.ok(farm.each > shop.each * 1.4, `${farm.each} ${shop.each}`);
});

test("chaque employé reste à son étage, et les deux soigneurs d'un étage ne font pas le même trajet", () => {
  for (const p of ["animalerie", "salon"] as const) {
    const g = all(p), shop = g.shops[p]!; g.me.x = 29; g.me.z = 14; let same = 0, busy = 0, close = 0, walks = 0;
    for (let t = 0; t < 240; t += DT) {
      step(g, DT, STILL); g.events.length = 0;
      for (const s of shop.staff) assert.ok(s.f === s.home && !s.ride, `${s.kind} ${s.home}`);
      for (const f of [0, 1, 2]) { const [a, b] = shop.staff.filter((s) => s.kind === "soigneur" && s.home === f); if (t > 5 && !a.moving && !b.moving) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.2, `même poste : ${a.goal || "attend"} / ${b.goal || "attend"}`); if (a.goal && b.goal) { busy++; if (a.goal === b.goal) same++; } if (a.moving && b.moving) { walks++; if (Math.hypot(a.x - b.x, a.z - b.z) < 0.8 && Math.cos(a.h - b.h) > 0.7) close++; } }
    }
    assert.ok(same < busy * 0.15, `${p} : ${same} sur ${busy}`); assert.ok(close < walks * 0.1, `${p} collés : ${close} sur ${walks}`); assert.ok(g.served > 60, String(g.served));
  }
  // pas de soigneur à l'étage : personne n'y monte à sa place
  const g = own(newGame(5), "a.soigneur2", "canari"); g.pens.canari = { food: 0, ready: 0, t: 0, who: [] }; g.me.x = 29; g.me.z = 14; until(g, 60); assert.equal(g.pens.canari.food, 0);
});

test("café à chats : on pose les tasses sur les tables, chacun s'assoit à sa place, savoure puis va payer", () => {
  const g = own(newGame(3), "cafe"), shop = g.shops.animalerie!; shop.staff = []; shop.clients = []; g.me.x = 29; g.me.z = 14; g.shelf.cafe = 0; g.pens.cafe.ready = 0; until(g, 20); assert.ok(g.pens.cafe.ready >= 5, "le comptoir prépare tout seul");
  own(g, "a.2serveur"); until(g, 40); assert.deepEqual([shop.staff.length, shop.staff[0].kind], [1, "serveur"]); assert.ok(g.shelf.cafe > 0 || shop.clients.some((c) => c.at === "cafe")); const drunk = new Set<number>();
  for (let t = 0; t < 240; t += DT) { step(g, DT, STILL); g.events.length = 0; const on = shop.clients.filter((c) => c.at === "cafe"); assert.equal(new Set(on.map((c) => c.seat)).size, on.length); assert.ok(on.length <= 4 && g.shelf.cafe <= 4); for (const c of on) if (c.busy) drunk.add(c.id); assert.ok(!shop.clients.some((c) => c.carry.includes("cafe"))); assert.ok(shop.staff[0].carry.every((c) => c === "cafe")); }
  assert.ok(drunk.size >= 3, String(drunk.size));
  put(g, "pick:cafe"); g.shelf.cafe = 0; g.pens.cafe.ready = 6; until(g, 1.2); assert.ok(g.me.carry.length >= 2); put(g, "shelf:cafe"); until(g, 1); assert.deepEqual(g.me.carry, []);
});

test("grand spa : trois clients soignés en même temps, chacun à sa place", () => {
  const g = own(newGame(3, "salon"), "spa"), shop = g.shops.salon!; g.me.x = 29; g.me.z = 14; let most = 0;
  for (let t = 0; t < 400; t += DT) { step(g, DT, STILL); g.events.length = 0; g.pens.spa.food = 12; const on = shop.clients.filter((c) => c.at === "spa"); assert.deepEqual(on.map((c) => c.id).sort(), g.pens.spa.who.filter(Boolean).sort()); assert.equal(new Set(on.map((c) => c.seat)).size, on.length); most = Math.max(most, on.length); if (most === 3 && on.every((c) => !c.moving && c.f === 1)) break; }
  assert.equal(most, 3); const on = shop.clients.filter((c) => c.at === "spa"), n = on.map((c) => c.clean); put(g, "care:spa"); until(g, 4); on.forEach((c, i) => assert.equal(c.clean, n[i] + 1)); assert.equal(g.pens.spa.food, 9);
});

test("à 100 %, peu de place vide : meubles et espaces de service couvrent chaque étage", () => {
  const g = all("animalerie");
  for (const p of PLACES) for (let f = 0; f < floors(g, p); f++) {
    // part des points de la salle à plus de 3 m de tout ce qui sert (meuble, place de client, caisse, décoration)
    const s = SITES[p], spots = mySlots(g, p, f).flatMap((x) => [penBox(x.id), x.kind === "care" ? tableBox(x.id) : x.kind === "yard" ? penBox(x.id) : shelfBox(x.id)]), things = [...(p !== "animalerie" ? mySlots(g, p, f).map((x) => (x.kind === "care" ? tableBox(x.id) : penBox(x.id))) : spots), s.depot, ...desks(g, p).filter((d) => d.f === f).map((d) => ({ x: d.x, z: d.z, w: 2.6, d: 1.1 })), ...Object.values(DECOR).filter((_, i) => PADS.find((q) => q.id === Object.keys(DECOR)[i])!.place === p).filter((d) => d.f.includes(f)).map((d) => d.box), ...(f || !s.fountain.x ? [] : [{ ...s.fountain, w: 2, d: 2 }]), ...(s.stairs ? [stairs(p).box, lift(p).box] : [])];
    let empty = 0, n = 0; for (let x = s.x0 + 0.5; x < s.edge[1]; x += 0.5) for (let z = s.n + 0.5; z < s.s; z += 0.5) { n++; if (!things.some((b) => Math.abs(x - b.x) < b.w / 2 + 3 && Math.abs(z - b.z) < b.d / 2 + 3)) empty++; }
    assert.ok(empty / n < (p === "elevage" ? 0.18 : 0.12), `${p} ${f} : ${Math.round((empty / n) * 100)} % vide`);
  }
});

test("améliorations : trois pour toutes les boutiques, trois propres à chacune, achetées et utiles seulement là", () => {
  const keys = Object.keys(UPS) as Up[]; assert.equal(keys.filter((u) => !UPS[u].place).length, 3); for (const p of PLACES) assert.equal(keys.filter((u) => UPS[u].place === p).length, 3);
  const g = own(newGame(1), "salon"); g.money = 1e6; assert.ok(!buyUp(g, "s.prix"), "pas dans le salon"); assert.equal(g.money, 1e6); assert.ok(buyUp(g, "a.prix")); assert.ok(buyUp(g, "speed"));
  assert.deepEqual([priceOf(g, "nain"), priceOf(g, "bain")], [Math.round(SLOT.nain.price * 1.25), SLOT.bain.price]); g.me.x = 7; g.me.z = 14; assert.ok(!buyUp(g, "a.prix"), "pas dans la rue"); g.me.z = 39; assert.ok(buyUp(g, "s.prix")); assert.ok(!buyUp(g, "a.prix"));
  // parties d'avant : les niveaux de soins et de prix valaient partout, chaque boutique les garde
  const s = cleanSave({ ...toSave(newGame(1), 5), up: { speed: 1, cap: 2, staff: 3, pen: 4, price: 5 } })!; assert.deepEqual([s.up["a.soin"], s.up["s.soin"], s.up["e.prix"], s.up["a.plus"], s.up.staff], [4, 4, 5, 0, 3]); assert.deepEqual(cleanSave(s), s);
  // « plus » : paniers mieux remplis à l'animalerie, pourboires au salon, plus de monde à l'élevage
  for (const p of PLACES) { const run = (n: number) => { const h = own(newGame(9, p), ...PADS.filter((x) => x.place === p).map((x) => x.id)); h.up.staff = 4; h.up[`${SITES[p].key}.plus` as Up] = n; h.me.x = 29; h.me.z = 14; until(h, 400); return h.earned; }, a = run(0), b = run(UP_MAX); console.log(p, "gain de « plus » :", (b / a).toFixed(2)); assert.ok(b > a * 1.05, `${p} ${a} ${b}`); }
});
